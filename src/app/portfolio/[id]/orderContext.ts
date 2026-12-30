// Was die Auftragszeilen (orderList.tsx) über ein Portfolio wissen müssen; gleich auf der Portfolio-Seite und in der Übersicht.

import type { Database, OrderEntry, Portfolio } from "../../../data/db.ts";
import { waitingOrders } from "../../../portfolio/brokerOrders.ts";
import type { LoadedPortfolio } from "../../../portfolio/portfolioRun.ts";
import { stockPath } from "../../origin.ts";
import type { OrderContext } from "./orderList.tsx";

export function orderContext(
  db: Database,
  portfolio: Portfolio,
  { stocks, strategy }: Pick<LoadedPortfolio, "stocks" | "strategy">,
  options: { here: string; readOnly: boolean; synced: boolean; entries: readonly OrderEntry[]; today: string },
): OrderContext {
  const { entries, ...rest } = options;
  const known = new Map(stocks.map((stock) => [stock.id, stock]));
  return {
    ...rest,
    portfolio,
    strategy,
    stockHref: (stockId) => stockPath(stockId, options.here, { strategie: strategy.id }),
    name: (stockId) => (known.get(stockId) ?? db.stock(stockId))?.name ?? stockId,
    isin: (stockId) => known.get(stockId)?.isin ?? null,
    priceDate: (stockId) => db.latestPrice(stockId)?.date ?? null,
    costs: db.holdingCosts(portfolio.id),
    waiting: waitingOrders(entries),
  };
}
