// Dividenden und Splits der gehaltenen und beobachteten Titel nachziehen (Spezifikation 4.2). Ohne das bliebe die Historie auf
// dem Stand des letzten Laufs „Dividenden und Splits laden“: Neue Zahlungen fehlten in der Dividendenrendite und im Verlauf.

import type { Database, Stock } from "../data/db.ts";
import { EodhdError } from "../data/eodhd.ts";
import { fetchDividends, fetchSplits } from "../data/eodhdHistory.ts";
import { loadYahooHistory } from "../data/yahoo.ts";

/** So alt darf die Dividendenhistorie eines beobachteten Titels werden. */
const MAX_AGE_DAYS = 7;
/** Mindestens so viele Titel je Lauf; bei langen Listen so viele, dass jeder einmal in `MAX_AGE_DAYS` Tagen an die Reihe kommt. */
const MIN_PER_RUN = 10;

export interface DividendRefresh {
  loaded: number;
  /** Verbrauchte Abrufe bei EODHD. */
  calls: number;
  /** Das Tageslimit ist erreicht; heute kommt bei EODHD nichts mehr. */
  limitReached: boolean;
  errors: { id: string; error: string }[];
}

/** Titel mit fälliger Historie: nie geladene zuerst, dann gehaltene, je Gruppe die älteste zuerst. */
function dividendQueue(db: Database, tracked: readonly Stock[], now: Date): Stock[] {
  const loadedAt = db.historyLoadedAt("dividends");
  const held = db.heldStockIds();
  const due = new Date(now.getTime() - MAX_AGE_DAYS * 86_400_000).toISOString().slice(0, 10);
  const day = (stock: Stock) => (loadedAt.get(stock.id) ?? "").slice(0, 10);
  const group = (stock: Stock) => (day(stock) === "" ? 0 : held.has(stock.id) ? 1 : 2);
  return tracked
    .filter((stock) => day(stock) <= due)
    .sort((a, b) => group(a) - group(b) || day(a).localeCompare(day(b)) || a.id.localeCompare(b.id));
}

/**
 * @param tracked gehaltene und beobachtete Titel
 * @param spare Abrufe bei EODHD, die nach den Kursen übrig sind; Titel von Yahoo kosten keine
 * @param splitsDone Titel, deren Splits dieser Lauf schon geholt hat
 */
export async function refreshDividends(
  db: Database,
  tracked: readonly Stock[],
  options: { token: string | null; spare: number; splitsDone: ReadonlySet<string>; now: Date; fetchFn: typeof fetch },
): Promise<DividendRefresh> {
  const { token, splitsDone, now, fetchFn } = options;
  const result: DividendRefresh = { loaded: 0, calls: 0, limitReached: false, errors: [] };
  const quota = Math.max(MIN_PER_RUN, Math.ceil(tracked.length / MAX_AGE_DAYS));
  let spare = token === null ? 0 : options.spare;

  for (const stock of dividendQueue(db, tracked, now)) {
    // Nur Erfolge zählen, sonst hielten Titel, die nie etwas liefern, die übrigen auf.
    if (result.loaded >= quota) break;
    const yahoo = stock.source === "yahoo";
    const cost = yahoo ? 0 : splitsDone.has(stock.id) ? 1 : 2;
    if (!yahoo && (token === null || cost > spare)) continue;
    spare -= cost;
    result.calls += cost;
    const before = { dividends: db.dividends(stock.id) ?? [], splits: db.splits(stock.id) };
    try {
      if (yahoo) await loadYahooHistory(db, stock, now.toISOString().slice(0, 10), fetchFn);
      else {
        // Erst beide holen, dann speichern: Dividenden ohne den Split desselben Tages passten nicht zum Kurs.
        const dividends = await fetchDividends(stock.id, token!, fetchFn);
        const splits = splitsDone.has(stock.id) ? null : await fetchSplits(stock.id, token!, fetchFn);
        db.saveDividends(stock.id, dividends);
        if (splits) db.saveSplits(stock.id, splits);
      }
      // Eine leere Antwort löscht keine bekannten Zahlungen: Vergangenes verschwindet nicht, die Quelle hat eine Lücke.
      if (before.dividends.length > 0 && db.dividends(stock.id)?.length === 0) db.saveDividends(stock.id, before.dividends);
      if (before.splits.length > 0 && db.splits(stock.id).length === 0) db.saveSplits(stock.id, before.splits);
      result.loaded++;
    } catch (error) {
      result.errors.push({ id: stock.id, error: error instanceof EodhdError ? `HTTP ${error.status}` : (error as Error).message });
      // Nicht im Tarif oder Tageslimit erreicht: Bei EODHD kommt heute nichts mehr, Yahoo läuft weiter.
      if (error instanceof EodhdError && (error.status === 403 || error.status === 402)) spare = 0;
      if (error instanceof EodhdError && error.status === 402) result.limitReached = true;
    }
  }
  return result;
}
