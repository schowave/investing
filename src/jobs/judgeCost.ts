// Kostenschätzung vor dem Lauf „Einstufen“ (Szenarien V6, R6): gemessener Verbrauch der letzten Einstufungen (Spalte
// `judgements.usage`) mal Listenpreis, und was die Modelle diesen Monat gekostet haben (`model_calls`). Die Preise stehen hier
// mit Gültigkeit, nach https://aistudio.google.com/docs/pricing und https://platform.claude.com/docs/en/about-claude/pricing (Stand
// 31.12.2026); bei Abweichung hier zu ändern.

import type { Database } from "../data/db.ts";
import type { JudgementUsage, ModelCall } from "../data/schema.ts";
import { germanNumber } from "../numbers.ts";

/** Listenpreis in US-Dollar: je Million Tokens Eingabe und Ausgabe (Denken zählt zur Ausgabe), je Suche. */
interface Price {
  prefix: string;
  /** Erster Tag, ab dem der Preis gilt (YYYY-MM-DD); der jüngste gültige gewinnt. */
  from: string;
  input: number;
  output: number;
  search: number;
  /** Teurer, sobald die Eingabe über dieser Zahl an Tokens liegt. */
  long?: { above: number; input: number; output: number };
}

const PRICES: readonly Price[] = [
  // Einführungspreis bis 31.12.2026, danach doppelt; Suchen mit Google 14 $ je 1.000 über der Freimenge (`FREE_SEARCHES`).
  { prefix: "gemini-3.8-flash", from: "2026-01-01", input: 0.75, output: 3.75, search: 0.014 },
  { prefix: "gemini-3.8-flash", from: "2027-01-01", input: 1.5, output: 7.5, search: 0.014 },
  { prefix: "gemini-helium", from: "2026-01-01", input: 1.5, output: 7.5, search: 0.014 },
  { prefix: "gemini-3.5-flash-lite", from: "2026-01-01", input: 0.3, output: 2.5, search: 0.014 },
  { prefix: "claude-opus-5-6", from: "2026-01-01", input: 4, output: 20, search: 0.01 },
  { prefix: "claude-opus-5-5", from: "2026-01-01", input: 4, output: 20, search: 0.01 },
  { prefix: "claude-sonnet-5-6", from: "2026-01-01", input: 2, output: 10, search: 0.01 },
  {
    prefix: "claude-haiku-5-5",
    from: "2026-01-01",
    input: 0.1,
    output: 0.5,
    search: 0.01,
    long: { above: 100_000, input: 0.5, output: 2.5 },
  },
];

const isGemini = (model: string) => model.startsWith("gemini-");
/** Suchen, die Google im Monat nicht berechnet, für alle Modelle ab Gemini 3 zusammen. */
export const FREE_SEARCHES = 5000;
/** So viele müssen übrig sein, damit eine Schätzung sie als frei zählt: Ein Lauf braucht bis zu 50-mal rund 14. */
const SEARCH_MARGIN = 1000;

/**
 * Preis eines Modells an einem Tag; `null`, wenn das Modell nicht in der Tabelle steht.
 * @param searchesFree Die Freimenge an Suchen reicht noch (`searchesFree`).
 */
export function priceOf(model: string, today: string, searchesFree = false): Price | null {
  const valid = PRICES.filter((p) => model.startsWith(p.prefix) && p.from <= today).sort((a, b) => b.from.localeCompare(a.from));
  const price = valid[0] ?? null;
  return price && searchesFree && isGemini(model) ? { ...price, search: 0 } : price;
}

function usd(tokens: { inputTokens: number; outputTokens: number; searches?: number }, price: Price): number {
  const rate = price.long && tokens.inputTokens > price.long.above ? price.long : price;
  return (tokens.inputTokens * rate.input + tokens.outputTokens * rate.output) / 1e6 + (tokens.searches ?? 0) * price.search;
}

export interface MonthCost {
  usd: number;
  /** Kosten je Zweck, höchste zuerst; bezahlte Suchen von Google stehen nur in der Summe. */
  purposes: { purpose: ModelCall["purpose"]; usd: number }[];
  /** Gemeldete Suchen mit Google; „Daten nachprüfen“ meldet seine nicht. */
  searches: number;
  /** Tag des ersten Aufrufs im Monat, `null` ohne einen. */
  since: string | null;
}

/** Was die Modelle in dem Monat von `today` nach Listenpreis gekostet haben, die freien Suchen bei Google abgezogen. */
export function monthCost(db: Database, today: string): MonthCost {
  const calls = db.modelCalls(today.slice(0, 7));
  const perPurpose = new Map<ModelCall["purpose"], number>();
  let searches = 0;
  for (const call of calls) {
    if (!call.model.startsWith("claude")) searches += call.searches;
    const price = priceOf(call.model, call.at.slice(0, 10), true);
    if (price) perPurpose.set(call.purpose, (perPurpose.get(call.purpose) ?? 0) + usd(call, price));
  }
  const purposes = [...perPurpose].map(([purpose, cost]) => ({ purpose, usd: cost })).sort((a, b) => b.usd - a.usd);
  const paid = Math.max(0, searches - FREE_SEARCHES) * (priceOf("gemini-3.8-flash", today)?.search ?? 0);
  return { usd: purposes.reduce((sum, p) => sum + p.usd, paid), purposes, searches, since: calls[0]?.at.slice(0, 10) ?? null };
}

/** Ob die Freimenge an Suchen für die nächsten Läufe noch reicht. */
export const searchesFree = (db: Database, today: string): boolean => monthCost(db, today).searches + SEARCH_MARGIN <= FREE_SEARCHES;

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
  free = false,
): JudgeCost {
  const judgePrice = priceOf(models.judge, today);
  const researchPrice = priceOf(models.research, today, free);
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
  if (cents < 10) return `${germanNumber(cents, 1, 0)} Cent`;
  if (Math.round(cents) < 100) return `${germanNumber(Math.round(cents), 3, 0)} Cent`;
  return `${germanNumber(usdValue, 2)} $`;
}

/** Gemessene Kosten einer Einstufung in US-Dollar; `null` ohne Messung oder Preis. */
export function usageCost(
  usage: JudgementUsage | null | undefined,
  models: { judge: string; research: string | null },
  today: string,
  free = false,
): number | null {
  if (!usage) return null;
  const judgePrice = priceOf(models.judge, today);
  const researchPrice = models.research ? priceOf(models.research, today, free) : null;
  if ((usage.judge && !judgePrice) || (usage.research && !researchPrice)) return null;
  return (usage.judge ? usd(usage.judge, judgePrice!) : 0) + (usage.research ? usd(usage.research, researchPrice!) : 0);
}
