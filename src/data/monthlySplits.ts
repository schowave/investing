// Monatskurse um Splits bereinigen (Kursverlauf der Aktie, Rückrechnung des Portfolios). Der Anbieter datiert den Monat auf den
// ersten Handelstag, der Kurs ist der Schluss am Monatsende: Ein Split im selben Monat steckt schon darin, Splits späterer Monate
// werden herausgerechnet. Ausnahme ist der jüngste, noch laufende Monat: Sein Kurs ist der vom Tag des Abrufs und kann vor
// einem Split desselben Monats liegen. Das zeigt der Vergleich mit dem Vormonat: Steigt der Rohkurs um das Verhältnis des
// Splits stärker als der bereinigte Kurs, ist der Split noch nicht darin.

interface Split {
  date: string;
  ratio: number;
}

interface Bar {
  date: string;
  close: number;
  adjustedClose: number;
}

const product = (splits: readonly Split[]) => splits.reduce((factor, s) => factor * s.ratio, 1);

/** Rohkurse in heutigen Aktien, je Monat der Reihe (aufsteigend, nur Kurse über 0). */
export function splitAdjustedCloses(bars: readonly Bar[], splits: readonly Split[]): number[] {
  const valid = splits.filter((s) => s.ratio > 0 && Number.isFinite(s.ratio));
  const closes = bars.map((bar) => bar.close / product(valid.filter((s) => s.date.slice(0, 7) > bar.date.slice(0, 7))));
  const last = bars.at(-1);
  const previous = bars.at(-2);
  if (!last || !previous) return closes;
  const same = product(valid.filter((s) => s.date.slice(0, 7) === last.date.slice(0, 7)));
  if (same === 1) return closes;
  const raw = closes.at(-1)! / closes.at(-2)!;
  const adjusted = last.adjustedClose / previous.adjustedClose;
  const excess = raw / adjusted;
  if (Math.abs(Math.log(excess / same)) < Math.abs(Math.log(excess))) closes[closes.length - 1] = closes.at(-1)! / same;
  return closes;
}
