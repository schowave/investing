// Die Strategie „Höchste Dividendenrendite“ (docs/STRATEGIE-DIVIDENDENRENDITE.md): die zehn Titel der Watchlist mit der
// höchsten Dividendenrendite der letzten zwölf Monate, gleich gewichtet. Kein Urteil, keine Eingabe von Hand.

import type { Profile } from "../calc/index.ts";
import type { Strategy } from "./strategy.ts";

interface Payment {
  date: string;
  value: number;
  currency: string;
}

/** Summe der Dividenden der letzten zwölf Monate bis `today` in einer Währung. */
export function trailingDividends(payments: readonly Payment[], currency: string, today: string): number {
  const [y, m, d] = today.split("-");
  const start = `${Number(y) - 1}-${m}-${d}`;
  return payments.filter((p) => p.currency === currency && p.date > start && p.date <= today).reduce((s, p) => s + p.value, 0);
}

/**
 * Dividenden der letzten zwölf Monate geteilt durch den Kurs. Gezählt werden nur Zahlungen in der Kurswährung, denn andere
 * lassen sich nicht ohne Wechselkurs zum Zahltag vergleichen. `null` ohne Kurs oder ohne eine einzige Zahlung in Kurswährung.
 */
export function dividendYield(payments: readonly Payment[], priceCurrency: string, price: number | null, today: string): number | null {
  if (price === null || !(price > 0) || !payments.some((p) => p.currency === priceCurrency)) return null;
  return trailingDividends(payments, priceCurrency, today) / price;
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
  version: "1.0",
  document: "STRATEGIE-DIVIDENDENRENDITE.md",
  metricLabel: "Dividendenrendite",
  belowMinimum: "zahlt keine Dividende",
  profiles: [{ key: "top10", label: "Top 10" }],
  profile: () => PROFILE_TOP10,
  score(db, stock, date) {
    const price = db.latestPrice(stock.id)?.close ?? null;
    return {
      metric: dividendYield(db.dividends(stock.id) ?? [], stock.priceCurrency, price, date),
      riskScore: 0,
      complete: true,
      doubtful: null,
    };
  },
};
