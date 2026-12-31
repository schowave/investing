// Offene Aufträge eines Nutzers über alle seine Portfolios, für den Zähler der Navigation und die Benachrichtigung.

import type { Database } from "../data/db.ts";
import { type ScoreCache, strategyOf } from "../strategies/index.ts";
import { orderSheet } from "./orders.ts";
import { loadPortfolio } from "./portfolioRun.ts";

export interface OpenOrder {
  portfolioId: number;
  stockId: string;
  action: "kaufen" | "verkaufen";
}

/** Aufträge, die „Zu tun“ offen zeigt: ab dem Mindestbetrag und nicht übergangen; Musterportfolios handeln selbst. */
export function openOrders(db: Database, user: number, date: string, cache: ScoreCache = new Map()): OpenOrder[] {
  return db
    .portfolios(user)
    .filter((portfolio) => portfolio.source !== "muster")
    .flatMap((portfolio) => {
      const { view } = loadPortfolio(db, portfolio, date, cache);
      const sheet = orderSheet(view.rows, {
        source: portfolio.source,
        totalEur: view.totalEur,
        strategy: strategyOf(portfolio).strategy.id,
        entries: db.orders(portfolio.id),
      });
      return sheet.now.flatMap(({ id, action }) =>
        action === "kaufen" || action === "verkaufen" ? [{ portfolioId: portfolio.id, stockId: id, action }] : [],
      );
    });
}
