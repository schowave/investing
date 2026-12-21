// Daten für den Verlauf der Portfolios (Spezifikation 6, Verlauf eines Portfolios): Wechselkurse der Vergangenheit, damit
// Kurse früherer Jahre in Euro stimmen, und die Kurse eines Vergleichsindex. Beides aus denselben Quellen wie der Rückblick
// (EZB, Yahoo). Die Historie der EZB kommt einmal, danach genügen die Tageskurse des Abgleichs.

import { DEFAULT_BENCHMARK, fetchChart, parseChart } from "../backtest/benchmark.ts";
import { fetchEcbHistory, parseEcbHistory } from "../backtest/fx.ts";
import type { Database } from "../data/db.ts";

/** So weit reicht der Verlauf zurück (Zeitraum „Max.“ höchstens); ältere Wechselkurse werden nicht gespeichert. */
const HISTORY_FROM = "2006-01-01";

/** Vergleichsindex des Verlaufs: derselbe Fonds wie im Rückblick. */
export const BENCHMARK = DEFAULT_BENCHMARK;

/** Lädt, was fehlt; gibt die Fehler zurück, ohne zu werfen (ohne die Daten fehlt nur ein Teil des Verlaufs). */
export async function loadHistoryData(db: Database, today: string, fetchFn: typeof fetch = fetch): Promise<string[]> {
  const errors: string[] = [];
  const oldest = db.oldestFxDate();
  if (oldest === null || oldest > HISTORY_FROM) {
    try {
      const history = parseEcbHistory(await fetchEcbHistory(fetchFn));
      const recent = new Map([...history].map(([currency, series]) => [currency, series.filter((p) => p.date >= HISTORY_FROM)]));
      db.saveFxHistory(recent);
    } catch (error) {
      errors.push((error as Error).message);
    }
  }
  const latest = db.benchmarkPrices(BENCHMARK).at(-1)?.date ?? null;
  if (latest === null || latest < today) {
    try {
      const from = (latest ?? HISTORY_FROM).slice(0, 7);
      db.saveBenchmarkPrices(BENCHMARK, parseChart(BENCHMARK, await fetchChart(BENCHMARK, from, fetchFn)).points);
    } catch (error) {
      errors.push((error as Error).message);
    }
  }
  return errors;
}
