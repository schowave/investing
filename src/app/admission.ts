// Empfehlung im Datenvorrat, einen Titel auf die Watchlist zu nehmen (Szenario V7): Er käme ins Zielportfolio, wenn er auf der
// Watchlist stünde. Gerechnet wird das Zielportfolio aus den Kandidaten der Watchlist und den besten Titeln des Datenvorrats mit
// ihrer vorläufigen inneren Rendite und ihrem bisherigen Risiko, mit dem ersten Profil der Strategie (fokussiert) und ohne
// Bestand, also für ein neues Portfolio. Eine fast leere Watchlist bekommt so die Titel vorgeschlagen, die sie füllen würden.

import { type Profile, type Stock, targetPortfolio } from "../portfolio/target.ts";
import type { Ranking } from "../strategies/rueckflussrendite/valuation/ranking.ts";

/** Ein Titel des Datenvorrats mit seiner vorläufigen Rechnung. */
export interface PoolRow {
  stock: { id: string; sector: string; region: string };
  row: { innerReturn: number | null; riskScore: number; implausible: boolean };
}

/** Titel außerhalb der Watchlist, die das Zielportfolio nähme, wenn sie darauf stünden. */
export function admissionPicks(
  ranking: Pick<Ranking, "candidates" | "hurdle">,
  pool: readonly PoolRow[],
  watched: ReadonlySet<string>,
  profile: Profile,
): Set<string> {
  const stocks: Stock[] = ranking.candidates.map(({ stock, valuation }) => ({
    id: stock.id,
    innerReturn: valuation.returns?.base ?? null,
    riskScore: valuation.riskFloor,
    complete: valuation.complete,
    sector: stock.sector,
    region: stock.region,
    heldWeight: 0,
  }));
  const known = new Set(stocks.map((s) => s.id));
  for (const { stock, row } of pool) {
    if (watched.has(stock.id) || known.has(stock.id) || row.implausible) continue;
    // Vorläufig gilt der Titel als vollständig: Gefragt ist, ob er es mit seinen heutigen Zahlen ins Ziel schaffte.
    stocks.push({
      id: stock.id,
      innerReturn: row.innerReturn,
      riskScore: row.riskScore,
      complete: true,
      sector: stock.sector,
      region: stock.region,
      heldWeight: 0,
    });
    known.add(stock.id);
  }
  const target = targetPortfolio(stocks, { ...profile, minReturn: ranking.hurdle });
  return new Set(target.positions.map((p) => p.id).filter((id) => !watched.has(id)));
}
