// Rangliste jeder Strategie: die Watchlist nach der Kennzahl der Strategie und das Gewicht, das ein leeres Portfolio mit ihrem
// ersten Profil jedem Titel gäbe. Die Seite Watchlist zeigt sie für jede Strategie (src/app/watchlistView.tsx).

import type { Database, Stock } from "../data/db.ts";
import { targetPortfolio } from "../portfolio/target.ts";
import { dailyProfile } from "./index.ts";
import type { ScoreCache, StockScore, Strategy } from "./strategy.ts";

export interface StrategyRankingRow {
  stock: Stock;
  score: StockScore;
  /** Gewicht im Zielportfolio eines leeren Portfolios; 0, wenn der Titel nicht hineinkäme. */
  targetWeight: number;
}

/** Höchste Kennzahl zuerst, zweifelhafte und Titel ohne Kennzahl am Ende; die Watchlist von `user`, ohne Angabe die aller Nutzer. */
export function strategyRanking(db: Database, strategy: Strategy, date: string, cache?: ScoreCache, user?: number): StrategyRankingRow[] {
  const profile = dailyProfile(db, { strategy, profile: strategy.profiles[0]! });
  const scored = db
    .stocks({ watchlist: strategy.id, user })
    .map((stock) => ({ stock, score: strategy.score(db, stock, date, cache, user) }));
  const usable = (score: StockScore) => (score.doubtful ? null : score.metric);
  const target = targetPortfolio(
    scored.map(({ stock, score }) => ({
      id: stock.id,
      innerReturn: usable(score),
      riskScore: score.riskScore,
      complete: score.complete,
      sector: stock.sector,
      region: stock.region,
      heldWeight: 0,
    })),
    profile,
  );
  const weights = new Map(target.positions.map((p) => [p.id, p.weight]));
  return scored
    .map((row) => ({ ...row, targetWeight: weights.get(row.stock.id) ?? 0 }))
    .sort((a, b) => (usable(b.score) ?? -Infinity) - (usable(a.score) ?? -Infinity) || a.stock.name.localeCompare(b.stock.name));
}
