// Zähler an „Portfolios“: Aufträge ab dem Mindestbetrag über alle Portfolios des Nutzers, ohne Musterportfolios und Übergangenes.

import { cache } from "react";
import { openOrders } from "../portfolio/openOrders.ts";
import { chosenStrategy, database, today } from "./server.ts";
import { userId } from "./session.ts";
import { watchlistView } from "./watchlistView.tsx";

/** Einmal je Anfrage; die Bewertungen der Watchlist hat das Layout schon gerechnet, sie kosten kein zweites Mal. */
export const openOrderCount = cache(async (): Promise<number> => {
  const scores = (await watchlistView((await chosenStrategy()).id)).extension.cache ?? new Map();
  return openOrders(database(), await userId(), today(), scores).length;
});
