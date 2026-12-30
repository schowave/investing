// Gegenproben der Anbieterdaten, die jede Strategie braucht (Spezifikation 4.3): Passt die Aktienzahl zur Notiz, passt die Dividende
// zu den Zahlungen, sind die Abschlüsse um einen Split bereinigt? Reine Rechnung; die Schwellen stehen in Rückflussrendite 10.3.

import { splitBasis } from "./basis.ts";
import type { FundamentalsYear, Stock } from "./db.ts";

/** Ab diesem Faktor passt die Aktienzahl im Abschluss nicht zur Notiz (`plausibilitaet.stueckzahl`). */
export const MIN_SHARE_MISMATCH = 2;
/** Ab diesem Vielfachen der gezahlten Dividende passt die Dividende im Abschluss nicht zum Titel (`plausibilitaet.dividende`). */
export const MIN_DIVIDEND_MISMATCH = 3;
/** Ein Split unter diesem Verhältnis (Gratisaktien) fällt in die Schwankung der Aktienzahl. */
const MIN_SPLIT = 0.2;

/** Verhältnis zweier positiver Zahlen, immer mindestens 1; `null`, wenn eine fehlt. */
export function apart(a: number | null | undefined, b: number | null | undefined): number | null {
  return a && b && a > 0 && b > 0 ? Math.max(a / b, b / a) : null;
}

/** Ob zwei Werte um höchstens den Faktor `tolerance` auseinanderliegen, auch bei Verlusten. */
export const fits = (value: number, other: number, tolerance: number): boolean =>
  Math.abs(value - other) <= (1 - 1 / tolerance) * Math.max(Math.abs(value), Math.abs(other)) + 1e-9;

/** Der Kandidat, der dem Wert am nächsten liegt; mindestens einer muss da sein. */
export const closest = (value: number, candidates: readonly number[]): number =>
  candidates.reduce((best, c) => (Math.abs(c - value) < Math.abs(best - value) ? c : best));

/**
 * Aktienzahl des letzten Abschlusses gegen die der Notiz (Börsenwert durch Kurs). Liegen sie um `MIN_SHARE_MISMATCH` auseinander,
 * verbrieft der Titel eine andere Einheit als die Aktie aus den Abschlüssen (Hinterlegungsschein), die Aktienzahl hat sich seither
 * durch eine Übernahme vervielfacht, oder eine der Zahlen ist falsch. Dann stimmt kein Wert je Aktie. Umsatz durch Umsatz je Aktie
 * taugt dafür nicht: Bei ausländischen Titeln in den USA (ASML, SAP, TSMC) mischt der Anbieter dort Währungen.
 */
export function shareMismatch(
  years: readonly { fiscalYear: number; shares: number | null }[],
  providerShares: number | null | undefined,
): { fiscalYear: number; factor: number } | null {
  const last = years.at(-1);
  const factor = apart(last?.shares, providerShares);
  return last && factor !== null && factor >= MIN_SHARE_MISMATCH ? { fiscalYear: last.fiscalYear, factor } : null;
}

/**
 * Dividende je Aktie im letzten Abschluss gegen die Dividendenhistorie des Titels (Jahr des Abschlusses oder davor, das
 * höhere): Ist sie mindestens `MIN_DIVIDEND_MISMATCH`-mal so hoch, beziehen sich die Abschlüsse auf eine größere Einheit als
 * der Titel (Lindt: Partizipationsschein zu einem Zehntel der Namenaktie, auf die die Aktienzahl lautet). Ohne Zahlungen in
 * beiden Jahren gibt es nichts zu vergleichen. Nur diese Richtung: Sie überzeichnet die Rendite.
 */
export function dividendMismatch(
  years: readonly { fiscalYear: number; dividendPerShare: number | null }[],
  dividendsByYear: ReadonlyMap<number, number> | null,
): { fiscalYear: number; factor: number } | null {
  const last = years.at(-1);
  if (!last || !dividendsByYear || !(last.dividendPerShare! > 0)) return null;
  const paid = Math.max(dividendsByYear.get(last.fiscalYear) ?? 0, dividendsByYear.get(last.fiscalYear - 1) ?? 0);
  if (!(paid > 0)) return null;
  const factor = last.dividendPerShare! / paid;
  return factor >= MIN_DIVIDEND_MISMATCH ? { fiscalYear: last.fiscalYear, factor } : null;
}

/**
 * Split, von dem nicht belegt ist, dass die Abschlüsse um ihn bereinigt sind: Der Kurs gilt schon nach dem Split, die Werte je
 * Aktie vielleicht noch nicht (Sandisk 2026: Faktor 8). Liegt der Split nach dem Ende des letzten Geschäftsjahrs, sagt die
 * Aktienzahl der Jahre nichts, auch wenn beide im selben Kalenderjahr liegen; belegt ist er dann erst, wenn der Anbieter ein
 * Quartal danach führt und die Aktienzahl der Notiz zum Abschluss passt. Sonst entscheidet `splitBasis`.
 */
export function openSplit(
  stock: Pick<Stock, "lastReport" | "providerShares" | "providerQuarter">,
  years: readonly Pick<FundamentalsYear, "fiscalYear" | "shares">[],
  splits: readonly { date: string; ratio: number }[],
  date: string,
): { date: string; ratio: number } | null {
  const last = years.at(-1);
  if (!last) return null;
  // Ein Jahr aus Bericht oder CSV kann jünger sein als der letzte Abschluss des Anbieters; dann gilt dessen Stichtag nicht.
  const report = stock.lastReport?.startsWith(String(last.fiscalYear)) ? stock.lastReport : null;
  const settled = (split: { date: string; ratio: number }) => {
    if (report === null || split.date <= report) return splitBasis(years, split) === "adjusted";
    const factor = apart(last.shares, stock.providerShares);
    // Bereinigt läge der Faktor bei 1, unbereinigt beim Verhältnis des Splits; es zählt, was näher liegt.
    const halfway = Math.sqrt(Math.max(split.ratio, 1 / split.ratio));
    return (stock.providerQuarter ?? "") >= split.date && factor !== null && factor < halfway;
  };
  return (
    splits.find((s) => Math.abs(s.ratio - 1) >= MIN_SPLIT && s.date >= `${last.fiscalYear}-01-01` && s.date <= date && !settled(s)) ?? null
  );
}
