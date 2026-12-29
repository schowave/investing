// Dividenden der gehaltenen Titel (Spezifikation 6.5): Hinweis auf eine Kürzung oder eine ausgebliebene Zahlung und der Ausblick
// auf zwölf Monate. Nur Anzeige: Keine Strategie entscheidet danach, und ein Hinweis macht keinen Titel zweifelhaft.

import { inMajorUnit } from "../data/currency.ts";
import type { Database } from "../data/db.ts";
import { isSpecial, median, ownPayments, type Payment, type SpecialRule } from "../data/payments.ts";

const DAY = 86_400_000;
const SPECIAL: SpecialRule = { specialFactor: 3, specialLookbackYears: 3, specialMinPayments: 3 };
/** Eine Zahlung, die um mehr als diesen Anteil unter der des Vorjahrs liegt, gilt als Kürzung; darunter ist es meist Rundung. */
const CUT = 0.05;
/** Eine Kürzung steht so viele Tage nach dem Ex-Tag da. */
const CUT_VISIBLE_DAYS = 120;
/** Erst so viele Tage nach dem erwarteten Ex-Tag gilt eine Zahlung als ausgeblieben: Hauptversammlungen verschieben sich. */
const MISSING_AFTER_DAYS = 45;
/** Eine ausgebliebene Zahlung steht so lange da; danach ist sie eine bekannte Lage. */
const MISSING_VISIBLE_DAYS = 180;

const plusDays = (date: string, days: number) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

interface Regular {
  currency: string;
  /** Regelmäßige Zahlungen in der Währung der jüngsten, älteste zuerst. */
  own: Payment[];
  /** So weit darf eine Zahlung vom Tag ihres Gegenstücks im Vorjahr abweichen; bei monatlichen Zahlern weniger. */
  tolerance: number;
}

function regular(payments: readonly Payment[], priceCurrency: string): Regular | null {
  const latest = payments.filter((p) => p.value > 0).reduce<Payment | null>((a, b) => (a && a.date >= b.date ? a : b), null);
  if (!latest) return null;
  // Eine Bank meldet Pence, ein Konzern zahlt in Dollar: verglichen wird in der Währung der Zahlung, nicht des Kurses.
  const currency = inMajorUnit(latest, priceCurrency).currency;
  const all = ownPayments(payments, currency);
  const own = all.filter((p) => !isSpecial(p, all, SPECIAL));
  const recent = own.slice(-9);
  const gaps = recent.slice(1).map((p, i) => daysBetween(recent[i]!.date, p.date));
  const tolerance = gaps.length === 0 ? MISSING_AFTER_DAYS : Math.min(MISSING_AFTER_DAYS, Math.max(10, Math.floor(median(gaps) / 2)));
  return { currency, own, tolerance };
}

/** Die Zahlung, die `date` am nächsten liegt, höchstens `tolerance` Tage entfernt. */
function near(own: readonly Payment[], date: string, tolerance: number): Payment | null {
  let best: Payment | null = null;
  for (const p of own) {
    const distance = Math.abs(daysBetween(date, p.date));
    if (distance <= tolerance && (best === null || distance < Math.abs(daysBetween(date, best.date)))) best = p;
  }
  return best;
}

/** Im Jahr bis `latest` kamen mehr Zahlungen als im Jahr bis `before`: Dann ist die einzelne kleiner, ohne gekürzt zu sein. */
function paysMoreOften({ own, tolerance }: Regular, latest: Payment, before: Payment): boolean {
  const within = (end: string) => own.filter((p) => p.date > plusDays(end, -365 + tolerance) && p.date <= end).length;
  return within(latest.date) > within(before.date);
}

export type DividendHint =
  | { kind: "gekürzt"; date: string; before: number; after: number; currency: string }
  /** `noticed`: Tag, ab dem die Zahlung als ausgeblieben gilt. */
  | { kind: "ausgeblieben"; date: string; noticed: string; before: number; currency: string };

/**
 * Kürzung oder ausgebliebene Zahlung gegenüber dem Vorjahr; `null`, wenn nichts auffällt oder die Daten es nicht hergeben.
 * @param loadedOn Tag, an dem die Zahlungen zuletzt geladen wurden: Was danach kam, kann noch nicht fehlen.
 */
export function dividendHint(
  payments: readonly Payment[],
  options: { priceCurrency: string; loadedOn: string; today: string },
): DividendHint | null {
  const found = regular(payments, options.priceCurrency);
  if (!found) return null;
  const { currency, own, tolerance } = found;
  const known = [options.loadedOn, options.today].sort()[0]!;

  // Ausgeblieben: jede Zahlung des Vorjahrs braucht ein Gegenstück; die jüngste Lücke zählt.
  for (const payment of own.toReversed()) {
    const expected = plusDays(payment.date, 365);
    if (plusDays(expected, MISSING_AFTER_DAYS) > known) continue;
    if (plusDays(expected, MISSING_VISIBLE_DAYS) < options.today) break;
    // Jede Zahlung zählt, auch eine als Sonderdividende erkannte oder in anderer Währung: Dann ist nichts ausgeblieben.
    if (near(payments, expected, MISSING_AFTER_DAYS) === null)
      return { kind: "ausgeblieben", date: expected, noticed: plusDays(expected, MISSING_AFTER_DAYS), before: payment.value, currency };
  }

  const latest = own.at(-1);
  if (!latest || plusDays(latest.date, CUT_VISIBLE_DAYS) < options.today) return null;
  const before = near(own, plusDays(latest.date, -365), tolerance);
  if (!before || before === latest || latest.value >= before.value * (1 - CUT)) return null;
  // Öfter und dafür kleiner ist keine Kürzung (Wechsel von halbjährlich auf vierteljährlich).
  if (paysMoreOften(found, latest, before)) return null;
  return { kind: "gekürzt", date: latest.date, before: before.value, after: latest.value, currency };
}

export interface ExpectedPayment {
  /** Ex-Tag: laut Datenquelle oder ein Jahr nach der letzten Zahlung. */
  date: string;
  /** Betrag je Aktie in `currency`. */
  value: number;
  currency: string;
  announced: boolean;
}

/**
 * Regelmäßige Zahlungen der nächsten zwölf Monate: angekündigte, wie sie sind; sonst die des letzten Jahres noch einmal. Nach einer
 * Kürzung zählt für die Schätzung nur der gekürzte Anteil, eine Erhöhung wird nicht fortgeschrieben.
 */
export function expectedPayments(payments: readonly Payment[], priceCurrency: string, today: string): ExpectedPayment[] {
  const found = regular(payments, priceCurrency);
  if (!found) return [];
  const { currency, own, tolerance } = found;
  const end = plusDays(today, 365);
  const announced = own.filter((p) => p.date > today && p.date <= end);
  // Nur Zahlungen, die als Sonderdividende gelten: Es gibt keine regelmäßige, die sich wiederholen könnte.
  const latest = own.at(-1);
  if (!latest) return [];
  const yearBefore = (p: Payment) => {
    const found = near(own, plusDays(p.date, -365), tolerance);
    return found === p ? null : found;
  };
  const before = yearBefore(latest);
  const cut = before !== null && latest.value < before.value && !paysMoreOften(found, latest, before);
  const factor = cut ? latest.value / before.value : 1;
  // Was selbst schon gekürzt kam, wird nicht noch einmal gekürzt.
  const alreadyCut = (p: Payment) => p === latest || p.value < (yearBefore(p)?.value ?? 0) * (1 - CUT);
  const estimated = own
    .filter((p) => p.date > plusDays(today, -365) && p.date <= today)
    .map((p) => ({ date: plusDays(p.date, 365), value: alreadyCut(p) ? p.value : p.value * factor }))
    .filter((p) => near(announced, p.date, tolerance) === null);
  return [
    ...announced.map((p) => ({ date: p.date, value: p.value, currency, announced: true })),
    ...estimated.map((p) => ({ ...p, currency, announced: false })),
  ].sort((a, b) => a.date.localeCompare(b.date));
}

export interface DividendOutlook {
  totalEur: number;
  /** Je Monat des Ex-Tags (`JJJJ-MM`) die Zahlungen, älteste zuerst. */
  payments: (ExpectedPayment & { stockId: string; shares: number; eur: number })[];
  /** Gehaltene Titel, deren Dividenden nie geladen wurden oder deren Währung keinen Kurs hat; sie fehlen in der Summe. */
  missing: string[];
}

/** Erwartete Dividenden eines Bestands in den nächsten zwölf Monaten, brutto, zu heutigen Wechselkursen. */
export function dividendOutlook(db: Database, holdings: ReadonlyMap<string, number>, today: string): DividendOutlook {
  const result: DividendOutlook = { totalEur: 0, payments: [], missing: [] };
  for (const [stockId, shares] of holdings) {
    const payments = db.dividends(stockId);
    const stock = db.stock(stockId);
    if (!payments || !stock) {
      result.missing.push(stockId);
      continue;
    }
    for (const payment of expectedPayments(payments, stock.priceCurrency, today)) {
      const perEur = db.latestFxRate(payment.currency);
      if (!perEur) {
        if (!result.missing.includes(stockId)) result.missing.push(stockId);
        continue;
      }
      const eur = (payment.value * shares) / perEur;
      result.totalEur += eur;
      result.payments.push({ ...payment, stockId, shares, eur });
    }
  }
  result.payments.sort((a, b) => a.date.localeCompare(b.date) || b.eur - a.eur);
  return result;
}

/** Hinweise je Titel für eine Liste von Titeln; ohne geladene Dividenden keiner. */
export function dividendHints(db: Database, stockIds: Iterable<string>, today: string): Map<string, DividendHint> {
  const loadedAt = db.historyLoadedAt("dividends");
  const result = new Map<string, DividendHint>();
  for (const id of stockIds) {
    const payments = db.dividends(id);
    const stock = db.stock(id);
    const loaded = loadedAt.get(id);
    if (!payments || !stock || !loaded) continue;
    const hint = dividendHint(payments, { priceCurrency: stock.priceCurrency, loadedOn: loaded.slice(0, 10), today });
    if (hint) result.set(id, hint);
  }
  return result;
}
