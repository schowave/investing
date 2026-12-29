// Welche Notiz der Datenbank gehört zu einer ISIN, die sie selbst noch nicht trägt? Für den Abgleich mit comdirect und
// wikifolio (src/jobs/isinLookup.ts) und für „Titel aufnehmen“ (src/jobs/stockpile.ts).

import type { Database } from "./db.ts";
import type { SearchHit } from "./eodhdFundamentals.ts";
import { eodhdIdOf, pickYahooQuote, searchYahoo } from "./yahoo.ts";

/**
 * Notizen der Datenbank ohne ISIN, die zu den Treffern der Suche nach `isin` gehören. Eine Notiz, die schon eine ISIN hat,
 * behält sie: Sonst fände ein späterer Abruf sie unter der alten nicht mehr.
 *
 * Bei US-Titeln trifft die Suche zwar genau, die Antwort nennt aber keine ISIN. Dann zählt nur die US-Notiz oder eine, die
 * allein in der Datenbank steht: Unter den übrigen sind CEDEAR und CDR mit eigenem Bezugsverhältnis, nicht als solche erkennbar.
 */
export function matchingListings(db: Database, isin: string, hits: readonly SearchHit[]): string[] {
  const exact = db.stockIdsWithoutIsin(hits.filter((hit) => hit.isin === isin).map((hit) => hit.symbol));
  if (exact.length > 0) return exact;
  const unnamed = db.stockIdsWithoutIsin(hits.filter((hit) => hit.isin === null).map((hit) => hit.symbol));
  const home = unnamed.filter((id) => id.endsWith(".US"));
  if (home.length > 0) return home;
  return unnamed.length === 1 ? unnamed : [];
}

/** Notiz ohne ISIN, die Yahoo an der Heimatbörse zu `isin` nennt. Steht genau sie nicht in der Datenbank, zählt keine andere. */
export async function yahooListing(db: Database, isin: string, fetchFn: typeof fetch): Promise<string[]> {
  const quote = pickYahooQuote(isin, await searchYahoo(isin, fetchFn));
  return quote ? db.stockIdsWithoutIsin([eodhdIdOf(quote.symbol)]) : [];
}
