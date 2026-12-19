// Die Strategie „Höchste Dividendenrendite“ (docs/strategien/dividendenrendite/STRATEGIE.md): die zehn Titel der Watchlist mit
// der höchsten Dividendenrendite der letzten zwölf Monate, gleich gewichtet. Kein Urteil, keine Eingabe von Hand.

import { percent } from "../../app/format.ts";
import { MINOR_UNIT } from "../../data/currency.ts";
import type { Profile } from "../../portfolio/target.ts";
import type { StockScore, Strategy } from "../strategy.ts";

/** Eine Dividendenzahlung; `period` ist die Art laut Datenquelle („Quarterly“, „Special“ …), oft leer. */
interface Payment {
  date: string;
  value: number;
  currency: string;
  period?: string;
}

/**
 * Version des Dokuments; der Hook `commit-msg` liest sie aus dieser Zeile (deshalb exportiert, auch ohne Import).
 * @public
 */
export const VERSION = "1.1";

/** Werte der Regeln (Dokument 2.3); `index.test.ts` vergleicht sie mit der Tabelle im Dokument. */
export const RULES = {
  /** Eine Zahlung über so viel mal dem Median der Zahlungen davor gilt als Sonderdividende. */
  specialFactor: 3,
  /** Zeitraum vor der Zahlung, aus dem der Median stammt. */
  specialLookbackYears: 3,
  /** So viele Zahlungen braucht der Median mindestens; mit weniger zählt jede Zahlung. */
  specialMinPayments: 3,
  /** Eine höhere Dividendenrendite gilt als Sonderfall oder Datenfehler; der Titel wird kein Kandidat. */
  maxYield: 0.15,
} as const;

/** Art der Zahlung laut Datenquelle, die eine einmalige Zahlung kennzeichnet. */
const SPECIAL_PERIOD = /special|extra|supplement/i;

const minusYears = (date: string, years: number) => `${Number(date.slice(0, 4)) - years}${date.slice(4)}`;

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Zahlung in der Hauptwährung (Pence in Pfund, Cent in Rand). */
function inMajorUnit(payment: Payment): Payment {
  const minor = MINOR_UNIT[payment.currency.toUpperCase()];
  return minor
    ? { ...payment, currency: minor.currency, value: payment.value / minor.divisor }
    : { ...payment, currency: payment.currency.toUpperCase() };
}

/** Zahlungen in einer Währung, ohne die, die die Datenquelle als Sonderzahlung führt, nach Datum. */
function ownPayments(payments: readonly Payment[], currency: string): Payment[] {
  return payments
    .map(inMajorUnit)
    .filter((p) => p.currency === currency.toUpperCase() && p.value > 0 && !SPECIAL_PERIOD.test(p.period ?? ""))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Sonderdividende nach Dokument 2.3: mehr als das `specialFactor`-fache des Medians der Zahlungen aus den
 * `specialLookbackYears` Jahren davor; mit weniger als `specialMinPayments` Zahlungen davor zählt jede Zahlung.
 */
function isSpecial(payment: Payment, own: readonly Payment[]): boolean {
  const from = minusYears(payment.date, RULES.specialLookbackYears);
  const before = own.filter((p) => p.date < payment.date && p.date >= from).map((p) => p.value);
  return before.length >= RULES.specialMinPayments && payment.value > RULES.specialFactor * median(before);
}

/** Summe der regelmäßigen Dividenden der letzten zwölf Monate bis `today` in einer Währung (Hauptwährung). */
export function trailingDividends(payments: readonly Payment[], currency: string, today: string): number {
  const start = minusYears(today, 1);
  const own = ownPayments(payments, currency);
  return own.filter((p) => p.date > start && p.date <= today && !isSpecial(p, own)).reduce((s, p) => s + p.value, 0);
}

export type YieldResult = { yield: number; doubtful: null } | { yield: null; doubtful: string | null };

/**
 * Dividenden der letzten zwölf Monate geteilt durch den Kurs (Dokument 2.1). Gezählt werden nur regelmäßige Zahlungen in der
 * Kurswährung, denn andere lassen sich nicht ohne Wechselkurs zum Ex-Tag vergleichen. Ohne Kurs oder mit Zahlungen nur in anderen
 * Währungen gibt es keine Rendite, ohne jede Zahlung ist sie 0; über `RULES.maxYield` gilt sie als zweifelhaft (Dokument 2.3).
 */
export function dividendYield(payments: readonly Payment[], priceCurrency: string, price: number | null, today: string): YieldResult {
  const currency = priceCurrency.toUpperCase();
  if (price === null || !(price > 0)) return { yield: null, doubtful: null };
  // Ohne jede Zahlung zahlt der Titel keine Dividende (0); mit Zahlungen nur in anderer Währung ist die Rendite nicht berechenbar.
  if (payments.length > 0 && !payments.some((p) => inMajorUnit(p).currency === currency)) return { yield: null, doubtful: null };
  const value = trailingDividends(payments, currency, today) / price;
  if (value > RULES.maxYield)
    return {
      yield: null,
      doubtful: `Dividendenrendite ${percent(value)} über der Obergrenze von ${percent(RULES.maxYield, 0)}: Sonderfall oder Datenfehler`,
    };
  return { yield: value, doubtful: null };
}

/** Zehn Positionen zu je 10 %, ohne Grenzen je Branche oder Region; nur Titel mit Dividende kommen in Frage. */
export const PROFILE_TOP10: Profile = {
  baseLimit: 0.1,
  minPosition: 0,
  maxPerSectorAndRegion: null,
  maxSectorShare: null,
  maxRegionShare: null,
  swapThreshold: 0,
  minReturn: Number.MIN_VALUE,
};

export const DIVIDENDENRENDITE: Strategy = {
  id: "dividendenrendite",
  name: "Höchste Dividendenrendite",
  summary: "die zehn Titel mit der höchsten Dividendenrendite der letzten zwölf Monate, gleich gewichtet",
  version: VERSION,
  // Ohne eigenes Rechenmodell neben den Regeln: steigt mit jeder Änderung der Rechnung, auch ohne neue Version.
  calcVersion: 1,
  document: "strategien/dividendenrendite/STRATEGIE.md",
  changelog: "strategien/dividendenrendite/AENDERUNGEN.md",
  metricLabel: "Dividendenrendite",
  metricNote: `Regelmäßige Dividenden der letzten zwölf Monate in Kurswährung geteilt durch den letzten Kurs; Sonderdividenden zählen nicht, über ${percent(RULES.maxYield, 0)} gilt ein Wert als zweifelhaft`,
  candidateRule: () =>
    "Kandidat wird jeder Titel mit regelmäßiger Dividende in den letzten zwölf Monaten; aufgenommen werden die mit der höchsten Dividendenrendite zuerst",
  belowMinimum: "zahlt keine Dividende",
  hurdle: false,
  judgementBonus: 0,
  profiles: [{ key: "top10", label: "Top 10", values: PROFILE_TOP10 }],
  // Mit Zwischenspeicher je Titel und Tag: Der Tagesstand eines Musterportfolios rechnet die Watchlist vor seiner Transaktion
  // und darin noch einmal; das zweite Mal soll die Schreibsperre nicht auf Kurse und Dividenden warten.
  score(db, stock, date, cache) {
    const key = `dividendenrendite:${stock.id}:${date}`;
    const known = cache?.get(key) as StockScore | undefined;
    if (known) return known;
    const price = db.latestPrice(stock.id)?.close ?? null;
    const payments = db.dividends(stock.id);
    // Nie geladene Dividenden heißen „unbekannt“, nicht „zahlt keine“.
    const result = payments === null ? null : dividendYield(payments, stock.priceCurrency, price, date);
    const score: StockScore = { metric: result?.yield ?? null, riskScore: 0, complete: true, doubtful: result?.doubtful ?? null };
    cache?.set(key, score);
    return score;
  },
  scoreAt(input) {
    // Ohne geladene Dividenden ist nichts bekannt, nicht „zahlt keine“.
    if (input.dividends === null) return { skipped: "unplausibel" };
    const result = dividendYield(input.dividends, input.stock.priceCurrency, input.price, input.date);
    // Kandidat nur mit Rendite über null (Dokument 2.2); sonst verdrängte eine Zweitnotiz ohne Dividende die zahlende.
    return result.yield === null || !(result.yield > 0) ? { skipped: "unplausibel" } : { metric: result.yield, riskScore: 0 };
  },
};
