// Holt für den Verlauf eines Portfolios (history.ts) Tagesstände, Monatskurse, Wechselkurse, Dividenden und den
// Vergleichsindex aus der Datenbank.

import { z } from "zod";
import { DEFAULT_BENCHMARK } from "../backtest/benchmark.ts";
import type { Database, Portfolio } from "../data/db.ts";
import { HISTORY_FROM, type HistoryPoint, type HistoryState, type MonthlyPrice, portfolioHistory } from "./history.ts";

const Details = z.looseObject({
  rows: z.array(z.looseObject({ id: z.string(), shares: z.number(), valueEur: z.number().nullable() })).catch([]),
  sharesAfter: z.record(z.string(), z.number()).optional(),
});

/** Bestand und Kurse eines Tagesstands; ein Stand ohne lesbare Zeilen zählt nur mit seinem Gesamtwert. */
export function stateOf(date: string, totalEur: number, details: unknown): HistoryState {
  const parsed = Details.safeParse(details);
  const rows = parsed.success ? parsed.data.rows : [];
  const before = new Map(rows.filter((r) => r.shares > 0).map((r) => [r.id, r.shares]));
  const priceEur = new Map(rows.filter((r) => r.shares > 0 && r.valueEur !== null).map((r) => [r.id, r.valueEur! / r.shares]));
  const after = parsed.success && parsed.data.sharesAfter ? new Map(Object.entries(parsed.data.sharesAfter)) : before;
  return { date, totalEur, before, after, priceEur };
}

/** Monatskurse ohne Splits späterer Monate (wie der Kursverlauf der Aktie), damit ein Split keinen Sprung macht. */
function monthlyOf(db: Database, stockId: string): MonthlyPrice[] {
  const splits = db.splits(stockId).filter((s) => s.ratio > 0 && Number.isFinite(s.ratio));
  return db
    .monthlyPrices(stockId)
    .filter((m) => m.close > 0 && m.adjustedClose > 0)
    .map((m) => {
      const month = m.date.slice(0, 7);
      const factor = splits.filter((s) => s.date.slice(0, 7) > month).reduce((f, s) => f * s.ratio, 1);
      return { date: m.date, close: m.close / factor, adjusted: m.adjustedClose };
    });
}

export interface LoadedHistory {
  points: HistoryPoint[];
  benchmark: { symbol: string; points: { date: string; close: number }[] };
}

/**
 * @param today Heutiger Stand (Wert und Zeilen wie im Tagesstand), ersetzt einen gespeicherten Stand von heute; so endet der
 * Verlauf beim Wert, den die Seite oben zeigt.
 */
export function loadHistory(
  db: Database,
  portfolio: Portfolio,
  today: { date: string; totalEur: number; details: unknown },
): LoadedHistory {
  const saved = db
    .portfolioSnapshots(portfolio.id, 100_000)
    .filter((s) => s.date < today.date)
    .reverse()
    .map((s) => stateOf(s.date, s.totalEur, s.details));
  const states = [...saved, stateOf(today.date, today.totalEur, today.details)];
  const ids = new Set(states.flatMap((s) => [...s.before.keys(), ...s.after.keys()]));
  const currency = new Map([...ids].map((id) => [id, db.stock(id)?.priceCurrency ?? "EUR"]));
  // Wechselkurse je Währung und Tag nur einmal nachschlagen.
  const rates = new Map<string, number | null>();
  const rate = (code: string, date: string) => {
    const key = `${code}:${date}`;
    if (!rates.has(key)) rates.set(key, db.fxRateOn(code, date));
    return rates.get(key)!;
  };
  const dividends = new Map(
    [...ids].map((id) => [
      id,
      (db.dividends(id) ?? []).flatMap((d) => {
        const perEur = rate(d.currency, d.date);
        return perEur ? [{ date: d.date, eur: d.value / perEur }] : [];
      }),
    ]),
  );
  // Ein Musterportfolio gibt es erst seit seinem Start; davor war es Bargeld.
  const from = portfolio.source === "muster" && portfolio.startedOn ? portfolio.startedOn : HISTORY_FROM;
  const points = portfolioHistory({
    states,
    monthly: new Map([...states[0]!.before.keys()].map((id) => [id, monthlyOf(db, id)])),
    fx: (id, date) => rate(currency.get(id) ?? "EUR", date),
    dividends,
    from,
  });
  return { points, benchmark: { symbol: DEFAULT_BENCHMARK, points: db.benchmarkPrices(DEFAULT_BENCHMARK) } };
}
