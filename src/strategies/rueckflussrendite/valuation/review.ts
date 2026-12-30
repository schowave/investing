// Wann eine Bewertung wieder angesehen werden muss (Strategie 7.5). Reine Rechnung.
//
// Der Autor versieht jede Bewertung mit einem Datum und gleicht monatlich ab, ob sich die Zahlen seither verschoben
// haben: Bei wenigen Prozent bleibt die Bewertung stehen, bei mehr sieht er sich das Unternehmen im Ganzen wieder an
// (Interview, `docs/Interview.md`). Hier ist die Schwelle die Bandbreite aus Strategie 5.2: Was über sie hinausgeht,
// deckt die Bewertung nicht mehr ab. Dazu kommt der Kurs: Fällt er stark, hinterfragt der Autor seine Fundamentaldaten
// (Webinar, `docs/webinar.md`); verkauft wird deshalb nicht. Ebenso die Gewinnschätzungen der Analysten: Der Autor
// sieht monatlich nach, ob sie sich stark verschoben haben, und bewertet dann neu. In die Rendite gehen sie nicht ein.

import { germanNumber } from "../../../numbers.ts";
import { DEFAULT_SCENARIO_SPREAD, RISK_FACTOR_IDS, RISK_FACTORS, toEuroTerms } from "../calc/index.ts";

/** Nach so vielen Monaten ist eine Bewertung überfällig (Buch: jährliche Prüfung). */
export const REVIEW_MONTHS = 12;
/** Der Risikowert aus Zahlen hat sich um mindestens so viele Punkte verschoben. */
const RISK_SHIFT = 0.05;
/** Der Kurs ist seit der Bewertung um mehr als diesen Anteil gefallen (Strategie 7.5, `pruefung.kursrueckgang`). */
export const PRICE_DROP = 0.25;
/** Die Gewinnschätzung hat sich seit der Bewertung um mehr als diesen Anteil verschoben (`pruefung.schaetzung`). */
export const ESTIMATE_SHIFT = 0.2;
/** So viele Analysten müssen hinter einer Schätzung stehen, damit sie zählt (`pruefung.schaetzung_analysten`). */
export const ESTIMATE_MIN_ANALYSTS = 3;
/** Der Gewinn der letzten vier Quartale weicht um mehr als diesen Anteil vom letzten Geschäftsjahr ab (`pruefung.quartalsgewinn`). */
export const PROFIT_SHIFT = 0.2;
/** So lange nach dem Quartalsende gilt es als gemeldet, wenn der Anbieter den Tag nicht nennt. */
const REPORTED_AFTER_DAYS = 60;
/** Rückblicke, die der Anbieter zum Stand der Schätzung liefert, in Tagen. */
const ESTIMATE_LOOKBACKS = [90, 60, 30, 7] as const;

/** Verlauf einer Gewinnschätzung, wie ihn der Anbieter liefert (`EstimateTrend` in `data/eodhdSnapshot.ts`). */
export interface EstimateRow {
  period: string | null;
  analysts: number | null;
  current: number | null;
  daysAgo: Readonly<Record<(typeof ESTIMATE_LOOKBACKS)[number], number | null>>;
}

export interface EstimateShift {
  /** Verschiebung als Anteil des früheren Stands, z. B. −0,15. */
  shift: number;
  /** Rückblick in Tagen, über den sie gemessen ist. */
  days: number;
}

const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/**
 * Größte Verschiebung der Gewinnschätzung für das laufende und das nächste Geschäftsjahr seit der Bewertung. Der Anbieter
 * kennt nur feste Rückblicke vom Tag des Abrufs aus; es gilt der längste, der nicht vor den Tag der Bewertung zurückreicht.
 * `null`, wenn die Bewertung jünger ist als der kürzeste Rückblick oder keine Schätzung mit genug Analysten vorliegt.
 */
export function estimateShiftOf(args: { assessedOn: string; fetchedOn: string; trend: readonly EstimateRow[] }): EstimateShift | null {
  const age = daysBetween(args.assessedOn, args.fetchedOn);
  const days = ESTIMATE_LOOKBACKS.find((lookback) => lookback <= age);
  if (days === undefined) return null;
  let shift: number | null = null;
  for (const row of args.trend) {
    if (row.period !== "0y" && row.period !== "+1y") continue;
    const before = row.daysAgo[days];
    // Um einen Gewinn nahe 0 oder im Minus sagt eine Verschiebung in Prozent nichts.
    if (row.current === null || before === null || before <= 0 || (row.analysts ?? 0) < ESTIMATE_MIN_ANALYSTS) continue;
    const change = row.current / before - 1;
    if (shift === null || Math.abs(change) > Math.abs(shift)) shift = change;
  }
  return shift === null ? null : { shift, days };
}

export interface ProfitShift {
  /** Abweichung vom Gewinn des letzten Geschäftsjahrs, z. B. −0,4. */
  shift: number;
  /** Ende des jüngsten Quartals. */
  quarter: string;
}

/**
 * Gewinn der letzten vier Quartale gegen das letzte Geschäftsjahr, auf dem Rückflussniveau und Wachstum stehen. Er zählt nur, wenn
 * Quartalssumme und Umsatz mal Marge in dieselbe Richtung über `PROFIT_SHIFT` hinausgehen: Bei Halbjahresmeldern und lückenhaften
 * Daten widersprechen sie sich. `null` auch, wenn das letzte Jahr keinen Gewinn brachte oder jemand die Annahmen seit der Meldung
 * angepasst (`assumedOn`) oder für dieses Quartal bestätigt hat (`acknowledged`).
 */
export function profitShiftOf(args: {
  recent: { quarter: string; reportedOn: string | null; byQuarters: number; byMargin: number; lastYear: number } | null;
  /** Tag der jüngsten Änderung an Rückflussniveau oder Wachstum; `null`, wenn beides der Vorschlag ist. */
  assumedOn: string | null;
  acknowledged: string | null;
}): ProfitShift | null {
  const { recent, assumedOn, acknowledged } = args;
  if (recent === null || recent.lastYear <= 0 || acknowledged === recent.quarter) return null;
  const known = new Date(Date.parse(recent.quarter) + REPORTED_AFTER_DAYS * 86_400_000).toISOString().slice(0, 10);
  if (assumedOn !== null && assumedOn >= (recent.reportedOn ?? known)) return null;
  const shifts = [recent.byQuarters, recent.byMargin].map((profit) => profit / recent.lastYear - 1);
  const [a, b] = shifts as [number, number];
  if (Math.sign(a) !== Math.sign(b)) return null;
  const shift = Math.abs(a) < Math.abs(b) ? a : b;
  return Math.abs(shift) > PROFIT_SHIFT + 1e-9 ? { shift, quarter: recent.quarter } : null;
}

/** Die Zahlen, auf denen eine Bewertung steht: Vorschläge aus den Abschlüssen, ohne das Urteil des Nutzers. */
export interface Basis {
  payoutLevel: number | null;
  growth: number | null;
  earningsLevel: number | null;
  /** Summe der Vorschläge für die Risikofaktoren aus Zahlen. */
  numberRisk: number;
}

const NUMBER_FACTORS = RISK_FACTOR_IDS.filter((id) => !RISK_FACTORS[id].manual);

export function basisOf(proposals: {
  values: Readonly<Record<string, number | undefined>>;
  details: { earningsLevel?: number | null };
}): Basis {
  return {
    payoutLevel: proposals.values.payoutLevel ?? null,
    growth: proposals.values.growth ?? null,
    earningsLevel: proposals.details.earningsLevel ?? null,
    numberRisk: NUMBER_FACTORS.reduce((sum, id) => sum + (proposals.values[`risk.${id}`] ?? 0), 0),
  };
}

export interface Review {
  /** Tag, an dem zuletzt eine Eingabe von Hand gesetzt oder bestätigt wurde; `null` ohne Eingabe von Hand. */
  assessedOn: string | null;
  /** Die Bewertung ist älter als `REVIEW_MONTHS`. */
  overdue: boolean;
  /** Was sich an den Vorschlägen seit der Bewertung über die Bandbreite hinaus verschoben hat, als Sätze. */
  changes: string[];
  /** Die Rechnung hat sich seit der Bewertung geändert; die Verschiebungen können auch daher kommen. */
  calcChanged: boolean;
  /** Kursrückgang seit der Bewertung als Anteil (0,3 = 30 % gefallen), wenn er über `PRICE_DROP` liegt; sonst `null`. */
  priceDrop: number | null;
  /** Verschiebung der Gewinnschätzung seit der Bewertung, wenn sie über `ESTIMATE_SHIFT` liegt; sonst `null`. */
  estimateShift: EstimateShift | null;
  /** Der Gewinn der letzten vier Quartale passt nicht mehr zu den Annahmen (`profitShiftOf`); sonst `null`. */
  profitShift: ProfitShift | null;
}

const number = (value: number, digits: number) => germanNumber(value, digits);
const signed = (value: number) => `${value > 0 ? "+" : "−"}${number(Math.abs(value) * 100, 0)} %`;

function levelChange(label: string, before: number | null, now: number | null, threshold: number): string | null {
  if (before === null && now === null) return null;
  if (before === null || now === null) return `${label}: ${before === null ? "neu" : "kein Vorschlag mehr"}`;
  if (before === 0 && now === 0) return null;
  // Am Betrag gemessen, damit das Vorzeichen auch bei negativem Niveau die Richtung zeigt.
  const shift = before === 0 ? Infinity : (now - before) / Math.abs(before);
  if (Math.abs(shift) <= threshold + 1e-9) return null;
  return `${label} ${number(before, 2)} → ${number(now, 2)}${Number.isFinite(shift) ? ` (${signed(shift)})` : ""}`;
}

/** @param inflationGap Verglichen wird in Euro-Kaufkraft (Strategie 4.6); angezeigt werden die nominalen Werte. */
function pointChange(
  label: string,
  before: number | null,
  now: number | null,
  threshold: number,
  digits: number,
  inflationGap = 0,
): string | null {
  if (before === null && now === null) return null;
  if (before === null || now === null) return `${label}: ${before === null ? "neu" : "kein Vorschlag mehr"}`;
  if (Math.abs(toEuroTerms(now, inflationGap) - toEuroTerms(before, inflationGap)) <= threshold + 1e-9) return null;
  return `${label} ${number(before * 100, digits)} % → ${number(now * 100, digits)} %`;
}

function monthsLater(date: string, months: number): string {
  const result = new Date(`${date}T00:00:00Z`);
  result.setUTCMonth(result.getUTCMonth() + months);
  return result.toISOString().slice(0, 10);
}

/**
 * @param before Grundlage am Tag der Bewertung; `null`, wenn kein Tagesstand aus dieser Zeit vorliegt.
 * @param now Grundlage heute.
 * @param inflationGap Inflationsabstand der Berichtswährung (heutiger Wert für beide Stände); das Wachstum wird in Euro-Kaufkraft verglichen.
 * @param calcChanged Der Tagesstand von damals ist mit einer anderen Version der Rechnung entstanden.
 */
export function reviewOf(args: {
  assessedOn: string | null;
  today: string;
  before: Basis | null;
  now: Basis;
  calcChanged?: boolean;
  inflationGap?: number;
  /** Kurs am Tag der Bewertung, um spätere Splits bereinigt, und Kurs heute; beide in derselben Währung. */
  priceBefore?: number | null;
  priceNow?: number | null;
  /** Verschiebung der Gewinnschätzung seit der Bewertung (`estimateShiftOf`). */
  estimateShift?: EstimateShift | null;
  profitShift?: ProfitShift | null;
}): Review {
  const { assessedOn, before, now } = args;
  if (assessedOn === null)
    return { assessedOn, overdue: false, changes: [], calcChanged: false, priceDrop: null, estimateShift: null, profitShift: null };
  const estimate = args.estimateShift ?? null;
  const { priceBefore, priceNow } = args;
  const drop = priceBefore && priceNow && priceBefore > 0 && priceNow > 0 ? 1 - priceNow / priceBefore : 0;
  const spread = DEFAULT_SCENARIO_SPREAD;
  const changes =
    before === null
      ? []
      : [
          levelChange("Rückflussniveau", before.payoutLevel, now.payoutLevel, spread.payoutFactor),
          levelChange("Gewinnniveau", before.earningsLevel, now.earningsLevel, spread.payoutFactor),
          pointChange("Wachstum", before.growth, now.growth, spread.growthPoints, 1, args.inflationGap),
          pointChange("Risiko aus Zahlen", before.numberRisk, now.numberRisk, RISK_SHIFT, 0),
        ].filter((change): change is string => change !== null);
  return {
    assessedOn,
    overdue: monthsLater(assessedOn, REVIEW_MONTHS) < args.today,
    changes,
    calcChanged: before !== null && (args.calcChanged ?? false),
    priceDrop: drop > PRICE_DROP + 1e-9 ? drop : null,
    estimateShift: estimate !== null && Math.abs(estimate.shift) > ESTIMATE_SHIFT + 1e-9 ? estimate : null,
    profitShift: args.profitShift ?? null,
  };
}

/** Die Bewertung sollte wieder angesehen werden. */
export function needsReview(review: Review): boolean {
  return (
    review.overdue || review.changes.length > 0 || review.priceDrop !== null || review.estimateShift !== null || review.profitShift !== null
  );
}
