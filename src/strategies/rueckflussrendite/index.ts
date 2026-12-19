// Die Strategie „Rückflussrendite“ (docs/STRATEGIE.md) hinter der gemeinsamen Schnittstelle. Die Rechnung selbst steht in
// `src/calc` und `src/valuation`; hier wird sie nur angeschlossen. Ihre Version führt `STRATEGY_VERSION` in valuation/run.ts,
// ihr Abdruck liegt in valuation/imprints (beides älter als das Verzeichnis der Strategien).

import { percent } from "../../app/format.ts";
import { EXCLUSION_SCORE, PROFILE_FOCUSED, PROFILE_GLOBAL } from "../../calc/index.ts";
import { computeValuation, STRATEGY_VERSION } from "../../valuation/run.ts";
import { dividendsByYear, doubtfulNumbers, evaluate, proposeInputs } from "../../valuation/valuation.ts";
import type { Strategy } from "../strategy.ts";

export const RUECKFLUSSRENDITE: Strategy = {
  id: "rueckflussrendite",
  name: "Rückflussrendite",
  summary: "Titel mit der höchsten inneren Rendite aus Dividende, Rückkauf und Wachstum, nach Risiko gewichtet",
  version: STRATEGY_VERSION,
  document: "STRATEGIE.md",
  changelog: "STRATEGIE-AENDERUNGEN.md",
  metricLabel: "innere Rendite",
  metricNote: "Rückfluss aus Dividende und Rückkauf plus Wachstum, bezogen auf den Kurs",
  candidateRule: (profile) =>
    `Kandidat wird ein Titel mit vollständiger Bewertung, Risikowert unter ${percent(EXCLUSION_SCORE, 0)} und mindestens ` +
    `${percent(profile.minReturn)} innerer Rendite (Hürde); aufgenommen werden die besten zuerst`,
  belowMinimum: "bringt weniger als die Anleihe",
  hurdle: true,
  profiles: [
    { key: "fokussiert", label: "fokussiert", values: PROFILE_FOCUSED },
    { key: "global", label: "global", values: PROFILE_GLOBAL },
  ],
  score(db, stock, date, valued) {
    const { valuation, proposals } = valued?.get(stock.id) ?? computeValuation(db, stock, date);
    return {
      metric: valuation.returns?.base ?? null,
      // Ohne Ersatzabzüge: Ein Urteil kann sie wieder senken. Bei vollständiger Bewertung (Zielportfolio) derselbe Wert.
      riskScore: valuation.riskFloor,
      complete: valuation.complete,
      doubtful: doubtfulNumbers(valuation, proposals),
    };
  },
  // Dieselbe Rechnung wie in der Anwendung (`proposeInputs`, `evaluate`), ohne Urteile: Der Risikowert kommt nur aus den
  // Zahlenfaktoren mit Ersatzabzügen.
  scoreAt(input) {
    const { stock, years, date, reportingFx, inflationGap: gap } = input;
    const paid = input.dividends === null ? null : dividendsByYear(input.dividends, stock.reportingCurrency, date);
    const proposals = proposeInputs(
      stock,
      years,
      reportingFx,
      Number(input.month.slice(0, 4)),
      { dividendsByYear: paid, splits: input.splits },
      gap,
    );
    const valuation = evaluate(
      proposals.values,
      {},
      input.reportingPrice,
      gap,
      proposals.details.earningsLevel,
      proposals.details.payoutEarningsLevel ?? null,
      proposals.standIns,
    );
    const base = valuation.returns?.base;
    if (base == null || doubtfulNumbers(valuation, proposals) !== null) return { skipped: "unplausibel" };
    return { metric: base, riskScore: valuation.riskScore };
  },
};
