// Dividendenzahlungen lesen, für jede Strategie gleich: Einheit der Währung und was eine regelmäßige Zahlung ist. Die Werte nennt
// der Aufrufer; maßgeblich für die Kennzahl ist das Dokument der Strategie, für Hinweise und Ausblick Spezifikation 6.5.

import { inMajorUnit } from "./currency.ts";

/** Eine Dividendenzahlung am Ex-Tag; `period` ist die Art laut Datenquelle („Quarterly“, „Special“ …), oft leer. */
export interface Payment {
  date: string;
  value: number;
  currency: string;
  period?: string;
}

/** Woran eine Sonderdividende ohne Kennzeichen der Datenquelle zu erkennen ist. */
export interface SpecialRule {
  /** Eine Zahlung über so viel mal dem Median der Zahlungen davor gilt als Sonderdividende. */
  specialFactor: number;
  /** Zeitraum vor der Zahlung, aus dem der Median stammt. */
  specialLookbackYears: number;
  /** So viele Zahlungen braucht der Median mindestens; mit weniger zählt jede Zahlung. */
  specialMinPayments: number;
}

/** Spielraum für Vergleiche an einer Schwelle: `3 * 0.7` ist in Gleitkomma kleiner als 2,1. */
export const TOLERANCE = 1e-9;

/** Art der Zahlung laut Datenquelle, die eine einmalige Zahlung kennzeichnet. */
export const SPECIAL_PERIOD = /special|extra|supplement/i;

const DAY = 86_400_000;

export const plusDays = (date: string, days: number) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);

export const minusYears = (date: string, years: number) => `${Number(date.slice(0, 4)) - years}${date.slice(4)}`;

export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Zahlungen in einer Währung, ohne die, die die Datenquelle als Sonderzahlung führt, nach Datum. */
export function ownPayments(payments: readonly Payment[], currency: string): Payment[] {
  return payments
    .map((p) => inMajorUnit(p, currency))
    .filter((p) => p.currency === currency.toUpperCase() && p.value > 0 && !SPECIAL_PERIOD.test(p.period ?? ""))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Sonderdividende: mehr als das `specialFactor`-fache des Medians der Zahlungen aus den `specialLookbackYears` Jahren davor; mit
 * weniger als `specialMinPayments` Zahlungen davor zählt jede Zahlung.
 */
export function isSpecial(payment: Payment, own: readonly Payment[], rule: SpecialRule): boolean {
  const from = minusYears(payment.date, rule.specialLookbackYears);
  const before = own.filter((p) => p.date < payment.date && p.date >= from).map((p) => p.value);
  return before.length >= rule.specialMinPayments && payment.value > rule.specialFactor * median(before) * (1 + TOLERANCE);
}
