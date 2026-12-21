// Die Strategie „Höchste Dividendenrendite“ (docs/strategien/dividendenrendite/STRATEGIE.md): die zehn Titel der Watchlist mit
// der höchsten Dividendenrendite der letzten zwölf Monate, gleich gewichtet. Kein Urteil, keine Eingabe von Hand.

import { amount, isoDate, percent } from "../../app/format.ts";
import { MINOR_UNIT } from "../../data/currency.ts";
import { germanNumber } from "../../numbers.ts";
import type { Profile } from "../../portfolio/target.ts";
import type { StockExplanation, StockScore, Strategy } from "../strategy.ts";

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

/** Eine Zahlung der letzten zwölf Monate in der Herleitung: Betrag in der Hauptwährung, `reason` sagt, warum sie nicht zählt. */
export interface DerivedPayment {
  date: string;
  value: number;
  currency: string;
  period: string;
  counted: boolean;
  reason: string | null;
}

/**
 * Herleitung der Dividenden der letzten zwölf Monate (Dokument 2.1, 2.3): jede Zahlung im Zeitraum mit dem Grund, warum sie nicht
 * zählt, neueste zuerst. Die Summe der gezählten ist `trailingDividends`.
 */
export function dividendDerivation(payments: readonly Payment[], priceCurrency: string, today: string): DerivedPayment[] {
  const currency = priceCurrency.toUpperCase();
  const start = minusYears(today, 1);
  const own = ownPayments(payments, currency);
  return payments
    .map(inMajorUnit)
    .filter((p) => p.date > start && p.date <= today && p.value > 0)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((p) => {
      const period = p.period ?? "";
      let reason: string | null = null;
      if (p.currency !== currency) reason = `in ${p.currency}, der Kurs in ${currency}; ohne Wechselkurs zum Ex-Tag nicht vergleichbar`;
      else if (SPECIAL_PERIOD.test(period)) reason = `Sonderzahlung laut Datenquelle („${period}“)`;
      else if (isSpecial(p, own)) {
        const from = minusYears(p.date, RULES.specialLookbackYears);
        const before = own.filter((q) => q.date < p.date && q.date >= from).map((q) => q.value);
        reason = `mehr als das ${RULES.specialFactor}-Fache des Medians der ${RULES.specialLookbackYears} Jahre davor (${germanNumber(median(before), 4, 0)} ${currency})`;
      }
      return { date: p.date, value: p.value, currency: p.currency, period, counted: reason === null, reason };
    });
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

/** Aktienseite (Szenarien D): Rendite, Summe und Kurs, dazu jede Zahlung der letzten zwölf Monate mit Grund. */
export function explainYield(
  payments: readonly Payment[] | null,
  priceCurrency: string,
  price: number | null,
  priceDate: string | null,
  today: string,
): StockExplanation {
  const currency = priceCurrency.toUpperCase();
  const derived = payments === null ? [] : dividendDerivation(payments, currency, today);
  const total = payments === null ? 0 : trailingDividends(payments, currency, today);
  const result = payments === null ? null : dividendYield(payments, currency, price, today);
  const excluded = derived.filter((p) => !p.counted).length;
  let finding: string;
  if (payments === null) finding = "Die Dividenden wurden noch nicht geladen; ohne sie gibt es keine Rendite.";
  else if (price === null || !(price > 0)) finding = "Ohne Kurs gibt es keine Dividendenrendite.";
  else if (result?.doubtful) finding = `${result.doubtful}; der Titel wird kein Kandidat.`;
  else if (result?.yield === null)
    finding = `Die Dividenden sind nicht in ${currency}, der Kurswährung; ohne Wechselkurs zum Ex-Tag gibt es keine Rendite.`;
  else if (!(total > 0)) finding = "Keine regelmäßige Dividende in den letzten zwölf Monaten; der Titel wird kein Kandidat.";
  else
    finding = `Dividendenrendite ${percent(result?.yield ?? null)}: ${amount(total)} ${currency} regelmäßige Dividende in zwölf Monaten zum Kurs von ${amount(price)} ${currency}${excluded > 0 ? `; ${excluded === 1 ? "eine Zahlung zählt" : `${excluded} Zahlungen zählen`} nicht` : ""}.`;
  return {
    finding,
    figures: [
      {
        label: "Dividendenrendite",
        value: percent(result?.yield ?? null),
        sub: result?.doubtful
          ? "zweifelhaft, kein Kandidat"
          : (() => {
              const n = derived.filter((p) => p.counted).length;
              return `regelmäßige Dividenden, ${n === 1 ? "eine Zahlung" : `${n} Zahlungen`}`;
            })(),
      },
      {
        label: "Dividenden, 12 Monate",
        value: amount(payments === null ? null : total),
        sub: `${currency}${excluded > 0 ? `, ohne ${excluded === 1 ? "eine Zahlung" : `${excluded} Zahlungen`}` : ""}`,
      },
      { label: "Kurs", value: amount(price), sub: price === null ? "kein Kurs" : `${currency}, ${isoDate(priceDate)}` },
    ],
    derivation: {
      title: "Welche Dividenden zählen",
      note: `Zahlungen mit Ex-Tag in den zwölf Monaten bis ${isoDate(today)}. Es zählen regelmäßige Zahlungen in ${currency}; eine Sonderdividende wiederholt sich nicht.`,
      columns: ["Ex-Tag", "Betrag", "Zählt"],
      rows: derived.map((p) => ({
        key: `${p.date}-${p.value}-${p.currency}`,
        cells: [isoDate(p.date), `${amount(p.value, p.value < 1 ? 3 : 2)} ${p.currency}`, p.counted ? "ja" : "nein"],
        excluded: p.reason,
      })),
      total: `${amount(total)} ${currency}`,
    },
    priceFor: (metric) => (total > 0 && metric > 0 ? total / metric : null),
  };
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
  explain(db, stock, date) {
    const price = db.latestPrice(stock.id)?.close ?? null;
    const payments = db.dividends(stock.id);
    return explainYield(payments, stock.priceCurrency, price, db.latestPrice(stock.id)?.date ?? null, date);
  },
  scoreAt(input) {
    // Ohne geladene Dividenden ist nichts bekannt, nicht „zahlt keine“.
    if (input.dividends === null) return { skipped: "unplausibel" };
    const result = dividendYield(input.dividends, input.stock.priceCurrency, input.price, input.date);
    // Kandidat nur mit Rendite über null (Dokument 2.2); sonst verdrängte eine Zweitnotiz ohne Dividende die zahlende.
    return result.yield === null || !(result.yield > 0) ? { skipped: "unplausibel" } : { metric: result.yield, riskScore: 0 };
  },
};
