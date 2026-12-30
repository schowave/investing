// Euro-Referenzkurse der EZB als Tagesreihe, für Kurse und Renditen in früheren Jahren.

import { z } from "zod";

/** Einheiten je Euro, je Währung aufsteigend nach Datum. */
export type FxHistory = ReadonlyMap<string, readonly { date: string; rate: number }[]>;

const ECB_HISTORY_URL = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.xml";

const Day = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  rates: z.record(z.string().regex(/^[A-Z]{3}$/), z.number().positive().finite()),
});

/** Parst die Historie der EZB (`eurofxref-hist.xml`). Wirft, wenn nichts Brauchbares darin steht oder ein Datum nicht stimmt. */
export function parseEcbHistory(xml: string): FxHistory {
  const history = new Map<string, { date: string; rate: number }[]>();
  let days = 0;
  for (const match of xml.matchAll(/<Cube time=['"]([^'"]+)['"]>([\s\S]*?)<\/Cube>/g)) {
    const rates: Record<string, number> = {};
    for (const rate of match[2]!.matchAll(/currency=['"]([^'"]+)['"]\s+rate=['"]([^'"]+)['"]/g)) {
      // Einzelne Währungen ohne Kurs an einem Tag ("N/A") überspringen, statt die ganze Historie zu verwerfen.
      const value = Number(rate[2]);
      if (Number.isFinite(value) && value > 0) rates[rate[1]!] = value;
    }
    const day = Day.parse({ date: match[1], rates });
    days++;
    for (const [currency, rate] of Object.entries(day.rates)) {
      const series = history.get(currency) ?? [];
      series.push({ date: day.date, rate });
      history.set(currency, series);
    }
  }
  if (days === 0) throw new Error("EZB-Historie: keine Kurse gefunden");
  for (const series of history.values()) series.sort((a, b) => a.date.localeCompare(b.date));
  return history;
}

export async function fetchEcbHistory(fetchFn: typeof fetch = fetch): Promise<string> {
  const response = await fetchFn(ECB_HISTORY_URL);
  if (!response.ok) throw new Error(`EZB-Historie: HTTP ${response.status}`);
  return response.text();
}

const MAJOR_OF: Record<string, string> = { GBX: "GBP", ILA: "ILS", ZAC: "ZAR" };

/** Hauptwährung einer Unterwährung (Pence, Agorot, Cent), sonst die Währung selbst. */
export const majorCurrency = (currency: string) => MAJOR_OF[currency] ?? currency;

/** Kürzel der Tagesreihe „Einheiten je Euro“ bei Yahoo Finance, für Währungen, die die EZB nicht führt (Tenge, Lari, Taiwan-Dollar). */
export const yahooFxSymbol = (currency: string) => `EUR${currency}=X`;

const SPIKE = Math.log(1.5);

/**
 * Reihe aus einer zweiten Quelle ohne Ausreißer: Ein Tag, der um mehr als die Hälfte vom Vortag abweicht und am Folgetag
 * ebenso weit zurückspringt, ist ein Fehler der Quelle. Eine Abwertung, die bleibt, bleibt auch in der Reihe.
 */
export function withoutSpikes(points: readonly { date: string; close: number }[]): { date: string; rate: number }[] {
  const kept: { date: string; rate: number }[] = [];
  for (let i = 0; i < points.length; i++) {
    const rate = points[i]!.close;
    const before = kept.at(-1)?.rate;
    const after = points[i + 1]?.close;
    if (before !== undefined && after !== undefined) {
      const up = Math.log(rate / before);
      const back = Math.log(after / rate);
      if (Math.abs(up) > SPIKE && Math.abs(back) > SPIKE && Math.sign(up) !== Math.sign(back)) continue;
    }
    kept.push({ date: points[i]!.date, rate });
  }
  return kept;
}

/** Ergänzt Währungen, die in `history` fehlen; Reihen der EZB gehen vor. */
export function withExtraCurrencies(
  history: FxHistory,
  extra: Iterable<readonly [string, readonly { date: string; rate: number }[]]>,
): FxHistory {
  const merged = new Map(history);
  for (const [currency, series] of extra) if (!merged.has(currency) && series.length > 0) merged.set(currency, series);
  return merged;
}

/**
 * Einheiten der Währung je Euro am Tag oder zuletzt davor, höchstens `maxAgeDays` zurück (Wochenenden, Feiertage).
 * `null` für Währungen ohne Reihe und wenn der Kurs zu alt ist.
 */
export function fxPerEur(history: FxHistory, currency: string, date: string, maxAgeDays = 10): number | null {
  const code = majorCurrency(currency);
  if (code === "EUR") return 1;
  const series = history.get(code);
  if (!series) return null;
  let low = 0;
  let high = series.length - 1;
  let best = -1;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (series[mid]!.date <= date) {
      best = mid;
      low = mid + 1;
    } else high = mid - 1;
  }
  if (best < 0) return null;
  const oldest = new Date(Date.parse(date) - maxAgeDays * 864e5).toISOString().slice(0, 10);
  return series[best]!.date < oldest ? null : series[best]!.rate;
}
