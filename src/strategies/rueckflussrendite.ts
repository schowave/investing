// Die Strategie „Rückflussrendite“ (docs/STRATEGIE.md) hinter der gemeinsamen Schnittstelle. Die Rechnung selbst steht in
// `src/calc` und `src/valuation`; hier wird sie nur angeschlossen.

import { PROFILE_FOCUSED, PROFILE_GLOBAL, withHurdle } from "../calc/index.ts";
import { BOND_KEY } from "../data/db.ts";
import { computeValuation, STRATEGY_VERSION } from "../valuation/run.ts";
import { doubtfulNumbers } from "../valuation/valuation.ts";
import type { Strategy } from "./strategy.ts";

export const RUECKFLUSSRENDITE: Strategy = {
  id: "rueckflussrendite",
  name: "Rückflussrendite",
  version: STRATEGY_VERSION,
  document: "STRATEGIE.md",
  metricLabel: "innere Rendite",
  belowMinimum: "bringt weniger als die Anleihe",
  profiles: [
    { key: "fokussiert", label: "fokussiert" },
    { key: "global", label: "global" },
  ],
  profile: (db, key) => withHurdle(key === "global" ? PROFILE_GLOBAL : PROFILE_FOCUSED, db.referenceRate(BOND_KEY)),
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
};
