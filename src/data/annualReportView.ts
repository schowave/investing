// Prüfhilfen für einen Vorschlag aus dem Geschäftsbericht (Seite /aktie/[id]/abschluesse): welche Jahre neu sind, wo er von den
// gespeicherten Abschlüssen abweicht und was er ungefähr gekostet hat.

import { priceOf } from "../jobs/judgeCost.ts";
import type { ReportProposal } from "./annualReport.ts";
import { FUNDAMENTAL_FIELDS, type FundamentalsYear, toColumn } from "./db.ts";
import { parseFundamentalsCsv } from "./fundamentalsCsv.ts";

/** Ab dieser relativen Abweichung gilt ein Wert als anders als der gespeicherte. */
const TOLERANCE = 0.01;

export interface YearComparison {
  fiscalYear: number;
  /** Das Jahr ist noch nicht gespeichert. */
  isNew: boolean;
  deviations: { column: string; stored: number | null; proposed: number | null }[];
}

/** Vergleicht die Zeilen des Vorschlags (CSV) mit den gespeicherten Jahren; `error`, wenn das CSV nicht lesbar ist. */
export function compareYears(csv: string, stored: readonly FundamentalsYear[]): { years: YearComparison[]; error: string | null } {
  let proposed: FundamentalsYear[];
  try {
    proposed = parseFundamentalsCsv(csv);
  } catch (error) {
    return { years: [], error: error instanceof Error ? error.message : String(error) };
  }
  const byYear = new Map(stored.map((year) => [year.fiscalYear, year]));
  const years = proposed.map((year) => {
    const before = byYear.get(year.fiscalYear);
    if (!before) return { fiscalYear: year.fiscalYear, isNew: true, deviations: [] };
    const deviations = FUNDAMENTAL_FIELDS.flatMap((field) => {
      const [a, b] = [before[field], year[field]];
      if (a === null && b === null) return [];
      const differs = a === null || b === null || Math.abs(a - b) > TOLERANCE * Math.max(Math.abs(a), Math.abs(b));
      return differs ? [{ column: toColumn(field), stored: a, proposed: b }] : [];
    });
    return { fiscalYear: year.fiscalYear, isNew: false, deviations };
  });
  return { years, error: null };
}

/** Ungefähre Kosten eines Vorschlags in Dollar, zum Listenpreis seines Modells am Tag des Vorschlags; `null` ohne bekannten Preis. */
export function costEstimate(proposal: Pick<ReportProposal, "model" | "createdAt" | "usage">): number | null {
  const price = priceOf(proposal.model, proposal.createdAt.slice(0, 10));
  if (!price) return null;
  return (proposal.usage.inputTokens * price.input + proposal.usage.outputTokens * price.output) / 1_000_000;
}
