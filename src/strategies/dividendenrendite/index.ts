// Die Strategie „Höchste Dividendenrendite“ (docs/strategien/dividendenrendite/STRATEGIE.md): die zehn Titel der Watchlist mit
// der höchsten Dividendenrendite der letzten zwölf Monate, gleich gewichtet. Kein Urteil, keine Eingabe von Hand.

import { amount, isoDate, percent } from "../../app/format.ts";
import { inMajorUnit } from "../../data/currency.ts";
import { isSpecial, median, minusYears, ownPayments, type Payment, plusDays, SPECIAL_PERIOD, TOLERANCE } from "../../data/payments.ts";
import { germanNumber } from "../../numbers.ts";
import type { Profile } from "../../portfolio/target.ts";
import type { StockExplanation, StockScore, Strategy } from "../strategy.ts";

/**
 * Version des Dokuments; der Hook `commit-msg` liest sie aus dieser Zeile (deshalb exportiert, auch ohne Import).
 * @public
 */
export const VERSION = "1.3";

/** Werte der Regeln (Dokument 2.3); `index.test.ts` vergleicht sie mit der Tabelle im Dokument. */
export const RULES = {
  /** Eine Zahlung über so viel mal dem Median der Zahlungen davor gilt als Sonderdividende. */
  specialFactor: 3,
  /** Zeitraum vor der Zahlung, aus dem der Median stammt. */
  specialLookbackYears: 3,
  /** So viele Zahlungen braucht der Median mindestens; mit weniger zählt jede Zahlung. */
  specialMinPayments: 3,
  /** Um so viele Tage darf sich ein Ex-Tag von Jahr zu Jahr verschieben, ohne dass eine Zahlung fehlt oder doppelt zählt. */
  windowToleranceDays: 21,
  /** Eine höhere Dividendenrendite gilt als Sonderfall oder Datenfehler; der Titel wird kein Kandidat. */
  maxYield: 0.15,
} as const;

/**
 * Zeitraum, dessen Zahlungen zählen (Dokument 2.1): die zwölf Monate bis zur letzten regelmäßigen Zahlung, um die Toleranz
 * verkürzt. So zählt ein Jahreszahler genau einmal, auch wenn sein Ex-Tag um Tage wandert. Liegt die letzte Zahlung länger zurück
 * als zwölf Monate und die Toleranz, zahlt der Titel nicht mehr: Dann gelten die zwölf Monate bis `today`, in denen keine liegt.
 */
function window(own: readonly Payment[], today: string): { after: string; until: string } {
  const last = own.findLast((p) => p.date <= today && !isSpecial(p, own, RULES));
  if (!last || last.date <= plusDays(minusYears(today, 1), -RULES.windowToleranceDays))
    return { after: minusYears(today, 1), until: today };
  return { after: plusDays(minusYears(last.date, 1), RULES.windowToleranceDays), until: today };
}

/** Summe der regelmäßigen Dividenden des Zeitraums bis `today` in einer Währung (Hauptwährung). */
export function trailingDividends(payments: readonly Payment[], currency: string, today: string): number {
  const own = ownPayments(payments, currency);
  const { after, until } = window(own, today);
  return own.filter((p) => p.date > after && p.date <= until && !isSpecial(p, own, RULES)).reduce((s, p) => s + p.value, 0);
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
  const own = ownPayments(payments, currency);
  const { after, until } = window(own, today);
  return payments
    .map((p) => inMajorUnit(p, currency))
    .filter((p) => p.date > after && p.date <= until && p.value > 0)
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((p) => {
      const period = p.period ?? "";
      let reason: string | null = null;
      if (p.currency !== currency) reason = `in ${p.currency}, der Kurs in ${currency}; ohne Wechselkurs zum Ex-Tag nicht vergleichbar`;
      else if (SPECIAL_PERIOD.test(period)) reason = `Sonderzahlung laut Datenquelle („${period}“)`;
      else if (isSpecial(p, own, RULES)) {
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
 * Währungen gibt es keine Rendite, ohne Zahlung im Zeitraum ist sie 0; über `RULES.maxYield` gilt sie als zweifelhaft (Dokument 2.3).
 */
export function dividendYield(payments: readonly Payment[], priceCurrency: string, price: number | null, today: string): YieldResult {
  const currency = priceCurrency.toUpperCase();
  if (price === null || !(price > 0)) return { yield: null, doubtful: null };
  // Ohne Zahlung im Zeitraum zahlt der Titel keine Dividende (0); liegen dort nur Zahlungen in anderer Währung, ist die Rendite
  // nicht berechenbar. Frühere Zahlungen in der Kurswährung ändern daran nichts.
  const total = trailingDividends(payments, currency, today);
  const since = plusDays(minusYears(today, 1), -RULES.windowToleranceDays);
  const foreign = payments.some((p) => p.date > since && p.date <= today && p.value > 0 && inMajorUnit(p, currency).currency !== currency);
  if (total === 0 && foreign) return { yield: null, doubtful: null };
  const value = total / price;
  if (value > RULES.maxYield + TOLERANCE)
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
      note: `Zahlungen mit Ex-Tag nach dem ${isoDate(window(ownPayments(payments ?? [], currency), today).after)}: ein Jahr, gerechnet bis zur letzten regelmäßigen Zahlung. Es zählen regelmäßige Zahlungen in ${currency}; eine Sonderdividende wiederholt sich nicht.`,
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

/** Zehn Positionen zu je bis zu 10 %, ohne Grenzen je Branche oder Region; nur Titel mit Dividende kommen in Frage. */
export const PROFILE_TOP10: Profile = {
  baseLimit: 0.1,
  minPosition: 0,
  maxPerSectorAndRegion: null,
  maxSectorShare: null,
  maxRegionShare: null,
  maxPositions: 10,
  swapThreshold: 0,
  minReturn: Number.MIN_VALUE,
};

export const DIVIDENDENRENDITE: Strategy = {
  id: "dividendenrendite",
  name: "Höchste Dividendenrendite",
  summary: "die zehn Titel mit der höchsten Dividendenrendite der letzten zwölf Monate, gleich gewichtet",
  version: VERSION,
  // Ohne eigenes Rechenmodell neben den Regeln: steigt mit jeder Änderung der Rechnung, auch ohne neue Version.
  calcVersion: 3,
  document: "strategien/dividendenrendite/STRATEGIE.md",
  changelog: "strategien/dividendenrendite/AENDERUNGEN.md",
  metricLabel: "Dividendenrendite",
  metricNote: `Regelmäßige Dividenden der letzten zwölf Monate in Kurswährung geteilt durch den letzten Kurs; Sonderdividenden zählen nicht, über ${percent(RULES.maxYield, 0)} gilt ein Wert als zweifelhaft`,
  candidateRule: () =>
    "Kandidat wird jeder Titel mit regelmäßiger Dividende in den letzten zwölf Monaten; aufgenommen werden die mit der höchsten Dividendenrendite zuerst",
  belowMinimum: "zahlt keine Dividende",
  incomplete: { todo: "Dividenden laden", reason: "Dividenden nie geladen" },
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
    // Nie geladene Dividenden heißen „unbekannt“, nicht „zahlt keine“: Ein gehaltener Titel bleibt stehen, bis sie da sind (2.2).
    const result = payments === null ? null : dividendYield(payments, stock.priceCurrency, price, date);
    const score: StockScore = {
      metric: result?.yield ?? null,
      riskScore: 0,
      complete: payments !== null,
      doubtful: result?.doubtful ?? null,
    };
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
