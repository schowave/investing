// Kurs und Abschlüsse auf eine Basis bringen: Kurs in Berichtswährung, Abschlüsse vor oder nach einem Split. Gilt für jede
// Strategie und den Rückblick.

/**
 * Ob die Abschlüsse um einen Split bereinigt sind: Springt die Aktienzahl im Jahr des Splits oder im Jahr danach um sein
 * Verhältnis, nicht; bleibt sie gleich, ja. Ohne Jahr nach dem Split (Split nach dem letzten Abschluss) ist es offen.
 */
export function splitBasis(
  years: readonly { fiscalYear: number; shares: number | null }[],
  split: { date: string; ratio: number },
): "adjusted" | "unadjusted" | "unknown" {
  const year = Number(split.date.slice(0, 4));
  for (const candidate of [year, year + 1]) {
    const now = years.find((y) => y.fiscalYear === candidate)?.shares;
    const before = years.find((y) => y.fiscalYear === candidate - 1)?.shares;
    if (!now || !before || now <= 0 || before <= 0) continue;
    if (Math.abs(now / before / split.ratio - 1) < 0.25) return "unadjusted";
    if (Math.abs(now / before - 1) < 0.25) return "adjusted";
  }
  return "unknown";
}

/** Kurs in Berichtswährung umrechnen; Wechselkurse als Einheiten je Euro. */
export function priceInReportingCurrency(price: number, pricePerEur: number | null, reportingPerEur: number | null): number | null {
  if (pricePerEur === null || reportingPerEur === null) return null;
  return (price / pricePerEur) * reportingPerEur;
}
