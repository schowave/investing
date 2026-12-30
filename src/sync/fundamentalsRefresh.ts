// Jahresabschlüsse nachts auffrischen (Spezifikation 4.2). Ohne das blieben sie auf dem Stand des letzten Laufs „Auffrischen“:
// Ein neues Geschäftsjahr käme erst in die Bewertung, wenn jemand daran denkt.

import type { Database, Stock } from "../data/db.ts";
import { FUNDAMENTALS_TRIED_KIND } from "../data/db.ts";
import { EodhdError } from "../data/eodhd.ts";
import { fetchEodhdFundamentalsRaw } from "../data/eodhdFundamentals.ts";
import { FUNDAMENTALS_KIND } from "../data/eodhdSnapshot.ts";
import { reason } from "../jobs/context.ts";
import { ingestFundamentals, NoAnnualReportsError } from "../jobs/fundamentals.ts";
import { FUNDAMENTALS_CALLS } from "../jobs/stockpile.ts";

/** So alt dürfen die Abschlüsse gehaltener und beobachteter Titel werden. */
const TRACKED_MAX_AGE_DAYS = 7;
/** Mindestens so viele gehaltene und beobachtete Titel je Lauf, wenn sie fällig sind. */
const TRACKED_MIN_PER_RUN = 10;
/** Im Datenvorrat kommt jeder Titel etwa einmal in so vielen Tagen an die Reihe. */
const STOCKPILE_MAX_AGE_DAYS = 30;
/** Höchstens dieser Teil des Restbudgets geht in den Datenvorrat; der Tag braucht noch Abrufe für Handarbeit und Importe. */
const STOCKPILE_SHARE = 0.25;
const PARALLEL = 4;
/** Nach so vielen Störungen in Folge gilt der Anbieter als ausgefallen; der nächste Lauf macht weiter. */
const MAX_FAILURES_IN_A_ROW = 10;

export interface FundamentalsRefresh {
  /** Aufgefrischte Titel aus Bestand und Watchlist. */
  tracked: number;
  /** Aufgefrischte Titel aus dem Datenvorrat. */
  stockpile: number;
  /** Davon mit einem Geschäftsjahr, das vorher fehlte. */
  newYears: number;
  /** Fehler bei gehaltenen und beobachteten Titeln. */
  errors: { id: string; error: string }[];
  /** Titel im Datenvorrat ohne brauchbare Antwort; dort erwartbar, deshalb nur gezählt. */
  stockpileFailed: number;
  /** Warum das Auffrischen vorzeitig endete (Tarif, Tageslimit, Störung), sonst `null`. */
  stopped: string | null;
}

/** Eine klare Antwort zu diesem Titel, keine Störung beim Anbieter. */
const isAnswer = (error: unknown) => error instanceof NoAnnualReportsError || (error instanceof EodhdError && error.status === 404);
/** Schlüssel, Tageslimit oder Tarif: Dann scheitert auch jeder weitere Abruf. */
const isRefused = (error: unknown) => error instanceof EodhdError && [401, 402, 403].includes(error.status);

interface QueueOptions {
  /** Abrufe, die nach Kursen und Dividenden übrig sind. */
  spare: number;
  /** Gehalten oder auf einer Watchlist. */
  isTracked: (stock: Stock) => boolean;
  /** `false` in einem kleinen Tarif, der auch keine Kurse für den Datenvorrat holt. */
  withStockpile: boolean;
  now: Date;
}

/**
 * Titel, deren Abschlüsse der nächste Lauf auffrischt; kostet je Titel `FUNDAMENTALS_CALLS` Abrufe.
 * @param stocks alle Titel samt Datenvorrat, ohne eingestellte
 */
export function fundamentalsQueue(db: Database, stocks: readonly Stock[], options: QueueOptions): { tracked: Stock[]; stockpile: Stock[] } {
  const { spare, isTracked, withStockpile, now } = options;
  const loadedAt = db.rawDocumentDates(FUNDAMENTALS_KIND);
  const triedAt = db.historyLoadedAt(FUNDAMENTALS_TRIED_KIND);
  const held = db.heldStockIds();
  // Ein gescheiterter Versuch zählt wie ein Abruf: Titel, die nie etwas liefern, stünden sonst jede Nacht vorn.
  const last = (stock: Stock) => {
    const [loaded, tried] = [loadedAt.get(stock.id) ?? "", triedAt.get(stock.id) ?? ""];
    return loaded > tried ? loaded : tried;
  };
  const due = (list: readonly Stock[], days: number) => {
    const limit = new Date(now.getTime() - days * 86_400_000).toISOString().slice(0, 10);
    return list.filter((s) => last(s).slice(0, 10) <= limit).sort((a, b) => last(a).localeCompare(last(b)) || a.id.localeCompare(b.id));
  };

  // Titel von Yahoo haben beim Anbieter keine Abschlüsse.
  const eligible = stocks.filter((s) => s.source !== "yahoo");
  const tracked = eligible.filter(isTracked);
  // Nie geladene zuerst, dann gehaltene, dann die übrige Watchlist; je Gruppe die ältesten.
  const group = (s: Stock) => (last(s) === "" ? 0 : held.has(s.id) ? 1 : 2);
  const trackedDue = due(tracked, TRACKED_MAX_AGE_DAYS)
    .sort((a, b) => group(a) - group(b))
    .slice(0, Math.max(TRACKED_MIN_PER_RUN, Math.ceil(tracked.length / TRACKED_MAX_AGE_DAYS)))
    .slice(0, Math.max(0, Math.floor(spare / FUNDAMENTALS_CALLS)));
  const rest = Math.max(0, spare - trackedDue.length * FUNDAMENTALS_CALLS);
  // Im Vorrat nur, was schon einmal geladen wurde: Neue Titel kommen über den Import.
  const stockpile = withStockpile ? eligible.filter((s) => !isTracked(s) && loadedAt.has(s.id)) : [];
  const stockpileDue = due(stockpile, STOCKPILE_MAX_AGE_DAYS)
    .slice(0, Math.ceil(stockpile.length / STOCKPILE_MAX_AGE_DAYS))
    .slice(0, Math.floor((rest * STOCKPILE_SHARE) / FUNDAMENTALS_CALLS));
  return { tracked: trackedDue, stockpile: stockpileDue };
}

/** Frischt die fälligen Abschlüsse auf. Eine leere Antwort löscht nichts, Jahre von Hand bleiben stehen. */
export async function refreshStaleFundamentals(
  db: Database,
  stocks: readonly Stock[],
  options: QueueOptions & { token: string; fetchFn: typeof fetch },
): Promise<FundamentalsRefresh> {
  const { token, fetchFn } = options;
  const result: FundamentalsRefresh = { tracked: 0, stockpile: 0, newYears: 0, errors: [], stockpileFailed: 0, stopped: null };
  const due = fundamentalsQueue(db, stocks, options);
  const queue = [...due.tracked, ...due.stockpile];
  let next = 0;
  let failuresInARow = 0;
  async function worker(): Promise<void> {
    while (next < queue.length && result.stopped === null) {
      const position = next++;
      const stock = queue[position]!;
      const fromStockpile = position >= due.tracked.length;
      try {
        const raw = await fetchEodhdFundamentalsRaw(stock.id, token, fetchFn);
        const before = db.latestFiscalYear(stock.id);
        ingestFundamentals(db, stock.id, raw, { keepRaw: true, keepOwnYears: true });
        failuresInARow = 0;
        if ((db.latestFiscalYear(stock.id) ?? 0) > (before ?? 0)) result.newYears++;
        if (fromStockpile) result.stockpile++;
        else result.tracked++;
      } catch (error) {
        if (isRefused(error)) {
          result.stopped ??= reason(error);
          return;
        }
        db.markFundamentalsTried(stock.id);
        if (fromStockpile) result.stockpileFailed++;
        else result.errors.push({ id: stock.id, error: reason(error) });
        failuresInARow = isAnswer(error) ? 0 : failuresInARow + 1;
        if (failuresInARow >= MAX_FAILURES_IN_A_ROW) result.stopped ??= `${MAX_FAILURES_IN_A_ROW} Störungen in Folge`;
      }
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  result.errors.sort((a, b) => a.id.localeCompare(b.id));
  return result;
}
