// Verzeichnis der Strategien. Die erste ist der Standard.

import type { StrategyId } from "../data/db.ts";
import { DIVIDENDENRENDITE } from "./dividendenrendite.ts";
import { RUECKFLUSSRENDITE } from "./rueckflussrendite.ts";
import type { Strategy } from "./strategy.ts";

export type { Strategy } from "./strategy.ts";

export const STRATEGIES: readonly Strategy[] = [RUECKFLUSSRENDITE, DIVIDENDENRENDITE];

/** Strategie zur Kennung; unbekannte Kennungen (etwa aus einer Adresse) ergeben die Standardstrategie. */
export function strategyById(id: string | null | undefined): Strategy {
  return STRATEGIES.find((s) => s.id === id) ?? RUECKFLUSSRENDITE;
}

/** Strategie und Profil eines Portfolios; ein Profil, das nicht zur Strategie passt, wird ihr erstes. */
export function strategyOf(portfolio: { strategy: StrategyId; profile: string }) {
  const strategy = strategyById(portfolio.strategy);
  const profile = strategy.profiles.find((p) => p.key === portfolio.profile) ?? strategy.profiles[0]!;
  return { strategy, profile };
}
