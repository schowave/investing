// Warnsignale für den Faktor "Aktuelle Situation": Zahlen, nach denen es sich lohnt, selbst nach Nachrichten zu sehen.
// Sie setzen keinen Abzug und gehen nicht in die Bewertung ein; sie sagen nur, wann ein Blick nötig ist.

import type { EodhdSnapshot } from "../../../data/eodhdSnapshot.ts";

/** Kurs mindestens so weit unter dem 52-Wochen-Hoch. */
const DRAWDOWN = 0.4;
/** So viele der letzten vier gemeldeten Quartale lagen deutlich unter der Schätzung … */
const MISSES = 2;
/** … und zwar um mindestens so viel. */
const MISS = 0.15;
/** Umsatz des letzten Quartals mindestens so weit unter dem Vorjahresquartal. */
const REVENUE_DROP = 0.15;

export interface SituationSignal {
  kind: "drawdown" | "misses" | "revenue";
  /** Satz für die Aktienseite. */
  text: string;
}

const pct = (value: number) => `${Math.round(value * 100)} %`;
const pctEn = (value: number) => `${Math.round(value * 100)}%`;

/** Ein Kurs, der so viele Tage älter ist als der Stichtag, sagt nichts mehr über den Abstand zum 52-Wochen-Hoch. */
const MAX_PRICE_AGE_DAYS = 7;

/**
 * Lage am Markt für die Einstufung und die Recherche, als Zahlen statt Sätzen. Ohne Gewinnüberraschungen: Außerhalb der
 * USA mischen sie Einheiten (siehe evidence.ts).
 */
export interface MarketFacts {
  /** Tag des Kurses, auf den sich der Abstand bezieht. */
  priceDate: string | null;
  /** Abstand des Kurses zum 52-Wochen-Hoch, z. B. 0.64 = 64 % darunter. */
  drawdownFrom52WeekHigh: number | null;
  /** Umsatz des letzten Quartals gegen das Vorjahresquartal; bei Finanzwerten nicht angegeben. */
  lastQuarterRevenueGrowthYoY: number | null;
}

/** Abstand zum 52-Wochen-Hoch, beides in der Börseneinheit; `null`, wenn eine Angabe fehlt. */
function drawdown(snapshot: EodhdSnapshot, price: number | null): number | null {
  const high = snapshot.week52High;
  return price !== null && price > 0 && high !== null && high > 0 ? 1 - price / high : null;
}

/**
 * @param price Letzter Schlusskurs mit Tag, in der Einheit von EODHD (z. B. Pence bei der LSE), wie das 52-Wochen-Hoch.
 * @param asOf Stichtag; ein älterer Kurs als `MAX_PRICE_AGE_DAYS` davor ergibt keinen Abstand.
 */
export function marketFacts(args: {
  snapshot: EodhdSnapshot | null;
  price: { date: string; close: number } | null;
  isFinancial: boolean;
  asOf: string;
}): MarketFacts | null {
  if (!args.snapshot) return null;
  const fresh = args.price !== null && Date.parse(args.asOf) - Date.parse(args.price.date) <= MAX_PRICE_AGE_DAYS * 86_400_000;
  const gap = fresh ? drawdown(args.snapshot, args.price!.close) : null;
  return {
    priceDate: gap === null ? null : args.price!.date,
    drawdownFrom52WeekHigh: gap === null ? null : Math.round(gap * 1000) / 1000,
    lastQuarterRevenueGrowthYoY: args.isFinancial ? null : args.snapshot.quarterlyRevenueGrowth,
  };
}

/** Warnsignale aus den Marktzahlen als englische Sätze für die Recherche: wonach sie gezielt suchen soll. */
export function marketWarnings(facts: MarketFacts | null): string[] {
  if (!facts) return [];
  const warnings: string[] = [];
  if (facts.drawdownFrom52WeekHigh !== null && facts.drawdownFrom52WeekHigh >= DRAWDOWN) {
    warnings.push(`The share price is ${pctEn(facts.drawdownFrom52WeekHigh)} below its 52-week high (as of ${facts.priceDate}).`);
  }
  if (facts.lastQuarterRevenueGrowthYoY !== null && facts.lastQuarterRevenueGrowthYoY <= -REVENUE_DROP) {
    warnings.push(
      `Revenue in the latest reported quarter was ${pctEn(-facts.lastQuarterRevenueGrowthYoY)} below the same quarter a year earlier.`,
    );
  }
  return warnings;
}

/**
 * @param snapshot Momentaufnahme aus der Rohantwort von EODHD, sofern gespeichert.
 * @param price Letzter Schlusskurs in der Einheit von EODHD (z. B. Pence bei der LSE), wie das 52-Wochen-Hoch.
 * @param isFinancial Bei Finanzwerten sagt der Umsatz wenig (Bewertungsgewinne, Zinsergebnis); er wird nicht geprüft.
 */
export function situationSignals(args: { snapshot: EodhdSnapshot | null; price: number | null; isFinancial: boolean }): SituationSignal[] {
  if (!args.snapshot) return [];
  const signals: SituationSignal[] = [];

  const gap = drawdown(args.snapshot, args.price);
  if (gap !== null && gap >= DRAWDOWN) signals.push({ kind: "drawdown", text: `Der Kurs liegt ${pct(gap)} unter dem 52-Wochen-Hoch.` });

  const quarters = args.snapshot.earnings
    .filter((q) => q.epsActual !== null && q.epsEstimate !== null)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 4);
  const misses = quarters.filter((q) => q.surprisePercent !== null && q.surprisePercent <= -MISS * 100);
  if (misses.length >= MISSES) {
    const worst = Math.min(...misses.map((q) => q.surprisePercent!));
    signals.push({
      kind: "misses",
      text: `${misses.length} der letzten ${quarters.length} Quartale lagen mehr als ${pct(MISS)} unter der Gewinnschätzung, zuletzt bis zu ${pct(-worst / 100)}.`,
    });
  }

  const revenue = args.snapshot.quarterlyRevenueGrowth;
  if (!args.isFinancial && revenue !== null && revenue <= -REVENUE_DROP) {
    signals.push({ kind: "revenue", text: `Der Umsatz des letzten Quartals lag ${pct(-revenue)} unter dem Vorjahresquartal.` });
  }
  return signals;
}
