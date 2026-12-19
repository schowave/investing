// Kurse und Zahlungen in einer Unterwährung (Pence, Agorot, Cent): Hauptwährung und Teiler. Gilt für jede Strategie.

/** Notiz in einer Unterwährung: Hauptwährung und Teiler. */
export const MINOR_UNIT: Record<string, { currency: string; divisor: number }> = {
  GBX: { currency: "GBP", divisor: 100 },
  ILA: { currency: "ILS", divisor: 100 },
  ZAC: { currency: "ZAR", divisor: 100 },
};
