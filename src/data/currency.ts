// Kurse und Zahlungen in einer Unterwährung (Pence, Agorot, Cent): Hauptwährung und Teiler. Gilt für jede Strategie.

/** Notiz in einer Unterwährung: Hauptwährung und Teiler. */
export const MINOR_UNIT: Record<string, { currency: string; divisor: number }> = {
  GBX: { currency: "GBP", divisor: 100 },
  ILA: { currency: "ILS", divisor: 100 },
  ZAC: { currency: "ZAR", divisor: 100 },
};

/**
 * Zahlung in der Hauptwährung (Pence in Pfund, Cent in Rand), Währung in Großbuchstaben. Nennt die Datenquelle keine Währung
 * (wenige Zahlungen aus Bangkok, São Paulo, London), gilt `fallback`, die Kurswährung der Aktie.
 */
export function inMajorUnit<T extends { value: number; currency: string }>(payment: T, fallback: string): T {
  const currency = (payment.currency || fallback).toUpperCase();
  const minor = MINOR_UNIT[currency];
  return minor ? { ...payment, currency: minor.currency, value: payment.value / minor.divisor } : { ...payment, currency };
}
