// Kostenschätzung vor dem Lauf „Einstufen“ (Szenarien V6, R6): gemessener Verbrauch der letzten Einstufungen (Spalte
// `judgements.usage`) mal Listenpreis. Die Preise stehen hier mit Gültigkeit; Google hat sie für Gemini 3.8 Flash nicht
// verbindlich veröffentlicht, die Werte stammen aus Preisvergleichen (Stand 20.12.2026) und sind bei Abweichung hier zu ändern.

import type { JudgementUsage } from "../data/schema.ts";

/** Listenpreis in US-Dollar: je Million Tokens Eingabe und Ausgabe (Denken zählt zur Ausgabe), je Suche. */
interface Price {
  prefix: string;
  /** Erster Tag, ab dem der Preis gilt (YYYY-MM-DD); der jüngste gültige gewinnt. */
  from: string;
  input: number;
  output: number;
  search: number;
}

const PRICES: readonly Price[] = [
  // Einführungspreis bis 31.12.2026, danach doppelt; Suchen mit Google 14 $ je 1.000 (die ersten 5.000 im Monat frei, hier nicht abgezogen).
  { prefix: "gemini-3.8-flash", from: "2026-01-01", input: 0.75, output: 3.75, search: 0.014 },
  { prefix: "gemini-3.8-flash", from: "2027-01-01", input: 1.5, output: 7.5, search: 0.014 },
  { prefix: "gemini-3.5-flash-lite", from: "2026-01-01", input: 0.3, output: 2.5, search: 0.014 },
  { prefix: "claude-opus-5-5", from: "2026-01-01", input: 4, output: 20, search: 0.01 },
];

/** Preis eines Modells an einem Tag; `null`, wenn das Modell nicht in der Tabelle steht. */
export function priceOf(model: string, today: string): Price | null {
  const valid = PRICES.filter((p) => model.startsWith(p.prefix) && p.from <= today).sort((a, b) => b.from.localeCompare(a.from));
  return valid[0] ?? null;
}

const usd = (tokens: { inputTokens: number; outputTokens: number; searches?: number }, price: Price) =>
  (tokens.inputTokens * price.input + tokens.outputTokens * price.output) / 1e6 + (tokens.searches ?? 0) * price.search;

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

export interface JudgeCost {
  /** Kosten je Titel in US-Dollar für den Aufruf des Einstufers und eine neue Recherche; `null` ohne Messung oder Preis. */
  judge: number | null;
  research: number | null;
  /** Wie viele gemessene Einstufungen eingehen. */
  samples: number;
}

/**
 * Kosten je Titel aus dem Median der gemessenen Einstufungen, zum heutigen Preis des jeweils gemessenen Modells. Gezählt werden
 * nur Messungen des Modells, das heute einstuft bzw. recherchiert; nach einem Modellwechsel gibt es bis zur ersten Messung keine Zahl.
 */
export function judgeCost(
  samples: readonly { judgeModel: string; researchModel: string | null; usage: JudgementUsage }[],
  models: { judge: string; research: string },
  today: string,
): JudgeCost {
  const judgePrice = priceOf(models.judge, today);
  const researchPrice = priceOf(models.research, today);
  const judge = samples.flatMap((s) =>
    s.usage.judge && judgePrice && s.judgeModel.startsWith(judgePrice.prefix) ? [usd(s.usage.judge, judgePrice)] : [],
  );
  const research = samples.flatMap((s) =>
    s.usage.research && researchPrice && s.researchModel?.startsWith(researchPrice.prefix) ? [usd(s.usage.research, researchPrice)] : [],
  );
  return { judge: median(judge), research: median(research), samples: Math.max(judge.length, research.length) };
}

/** Geschätzte Kosten für `count` Titel, davon `researching` mit neuer Recherche; `null`, solange etwas nicht gemessen ist. */
export function totalCost(cost: JudgeCost, count: number, researching: number): number | null {
  if (count === 0) return 0;
  if (cost.judge === null || (researching > 0 && cost.research === null)) return null;
  return count * cost.judge + researching * (cost.research ?? 0);
}

/** Nächster Tag, an dem sich der Preis des Modells ändert, sonst `null`. */
export function nextPriceChange(model: string, today: string): string | null {
  const later = PRICES.filter((p) => model.startsWith(p.prefix) && p.from > today).map((p) => p.from);
  return later.sort()[0] ?? null;
}

/** Betrag für die Oberfläche: unter einem Dollar in Cent, sonst in Dollar. */
export function costLabel(usdValue: number): string {
  // Erst runden, dann die Einheit wählen: 0,996 $ ist „1,00 $“, nicht „100 Cent“, 0,0996 $ ist „10 Cent“, nicht „10,0 Cent“.
  const cents = Math.round(usdValue * 1000) / 10;
  if (cents < 10) return `${cents.toLocaleString("de-DE", { maximumFractionDigits: 1 })} Cent`;
  if (Math.round(cents) < 100) return `${Math.round(cents).toLocaleString("de-DE")} Cent`;
  return `${usdValue.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`;
}

/** Gemessene Kosten einer Einstufung in US-Dollar; `null` ohne Messung oder Preis. */
export function usageCost(
  usage: JudgementUsage | null | undefined,
  models: { judge: string; research: string | null },
  today: string,
): number | null {
  if (!usage) return null;
  const judgePrice = priceOf(models.judge, today);
  const researchPrice = models.research ? priceOf(models.research, today) : null;
  if ((usage.judge && !judgePrice) || (usage.research && !researchPrice)) return null;
  return (usage.judge ? usd(usage.judge, judgePrice!) : 0) + (usage.research ? usd(usage.research, researchPrice!) : 0);
}
