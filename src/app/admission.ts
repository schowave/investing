// Empfehlung im Datenvorrat, einen Titel auf die Watchlist zu nehmen (Szenario V7): Er schlägt mit seiner vorläufigen inneren
// Rendite den schwächsten Titel, den das Zielportfolio heute aus der Watchlist nähme, und sein bisheriges Risiko ließe noch eine
// Position zu. Gerechnet mit dem ersten Profil der Strategie (fokussiert) und ohne Bestand, also für ein neues Portfolio.

import { type Profile, positionLimit, type Stock, targetPortfolio } from "../portfolio/target.ts";
import type { Ranking } from "../strategies/rueckflussrendite/valuation/ranking.ts";

/** Innere Rendite des schwächsten Titels im Zielportfolio aus der Watchlist; `null`, wenn es leer ist. */
export function admissionBar(ranking: Pick<Ranking, "candidates" | "hurdle">, profile: Profile): number | null {
  const stocks: Stock[] = ranking.candidates.map(({ stock, valuation }) => ({
    id: stock.id,
    innerReturn: valuation.returns?.base ?? null,
    riskScore: valuation.riskFloor,
    complete: valuation.complete,
    sector: stock.sector,
    region: stock.region,
    heldWeight: 0,
  }));
  const byId = new Map(stocks.map((s) => [s.id, s]));
  const returns = targetPortfolio(stocks, { ...profile, minReturn: ranking.hurdle }).positions.flatMap(
    (p) => byId.get(p.id)?.innerReturn ?? [],
  );
  return returns.length > 0 ? Math.min(...returns) : null;
}

/** Ob ein Titel des Datenvorrats auf die Watchlist gehört: Rendite über der Schwelle, Position nach Risiko groß genug. */
export function suggestsAdmission(
  row: { innerReturn: number | null; riskScore: number; implausible: boolean },
  bar: number | null,
  profile: Pick<Profile, "baseLimit" | "minPosition">,
): boolean {
  if (bar === null || row.implausible || row.innerReturn === null || row.innerReturn < bar) return false;
  return positionLimit(profile.baseLimit, row.riskScore) >= profile.minPosition;
}
