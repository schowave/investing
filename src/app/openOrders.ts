// Zähler an „Portfolios“ und je Portfolio im Menü: Aufträge ab dem Mindestbetrag, ohne Musterportfolios und Übergangenes.

import { cache } from "react";
import { openOrders } from "../portfolio/openOrders.ts";
import { chosenStrategy, database, today } from "./server.ts";
import { userId } from "./session.ts";
import { watchlistView } from "./watchlistView.tsx";

/** Einmal je Anfrage; die Bewertungen der Watchlist hat das Layout schon gerechnet, sie kosten kein zweites Mal. */
export const openOrderCounts = cache(async (): Promise<ReadonlyMap<number, number>> => {
  const scores = (await watchlistView((await chosenStrategy()).id)).extension.cache ?? new Map();
  const counts = new Map<number, number>();
  for (const order of openOrders(database(), await userId(), today(), scores))
    counts.set(order.portfolioId, (counts.get(order.portfolioId) ?? 0) + 1);
  return counts;
});
