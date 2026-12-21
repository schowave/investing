// Kurssprünge ohne Split (Spezifikation 4.1): Ein Schlusskurs beim mehr als 2,5-Fachen oder unter dem 0,4-Fachen des vorigen
// ist meist ein Fehler des Anbieters (999999.9999, Kurs in falscher Einheit) oder ein Split, den die gespeicherte Historie noch
// nicht kennt. Liegt ein Split höchstens sieben Tage daneben, zählt der Sprung nicht.

import type { Database } from "./db.ts";

const JUMP_FACTOR = 2.5;
const SPLIT_WINDOW_DAYS = 7;
const DAY = 86_400_000;

export interface PriceJump {
  date: string;
  before: number;
  after: number;
  /** Neuer Kurs geteilt durch den vorigen. */
  factor: number;
}

/** Sprünge in aufsteigenden Schlusskursen ab `since`, jüngster zuerst. */
export function priceJumps(
  closes: readonly { date: string; close: number }[],
  splits: readonly { date: string }[],
  since: string,
): PriceJump[] {
  const nearSplit = (date: string) => splits.some((s) => Math.abs(Date.parse(s.date) - Date.parse(date)) <= SPLIT_WINDOW_DAYS * DAY);
  const jumps: PriceJump[] = [];
  for (let i = 1; i < closes.length; i++) {
    const before = closes[i - 1]!.close;
    const { date, close: after } = closes[i]!;
    if (date < since || before <= 0 || after <= 0) continue;
    const factor = after / before;
    if ((factor > JUMP_FACTOR || factor < 1 / JUMP_FACTOR) && !nearSplit(date)) jumps.push({ date, before, after, factor });
  }
  return jumps.reverse();
}

/** Sprünge der letzten 30 Tage eines Titels. */
export function recentPriceJumps(db: Database, stockId: string, today: string): PriceJump[] {
  const since = new Date(Date.parse(today) - 30 * DAY).toISOString().slice(0, 10);
  const from = new Date(Date.parse(since) - 10 * DAY).toISOString().slice(0, 10);
  return priceJumps(db.closesSince(stockId, from), db.splits(stockId), since);
}
