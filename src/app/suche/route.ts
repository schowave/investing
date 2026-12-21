// Vorschläge für die Suche in der Kopfleiste: Titel nach Name, Symbol oder ISIN, Watchlist zuerst. Ohne JavaScript schickt
// das Suchfeld an den Datenvorrat; dieser Endpunkt liefert nur die Liste unter dem Feld.

import { database } from "../server.ts";
import { userId } from "../session.ts";

/** Höchstens so viele Vorschläge. */
const SUGGESTIONS = 8;

export interface Suggestion {
  id: string;
  name: string;
  isin: string | null;
  watched: boolean;
}

export async function GET(request: Request): Promise<Response> {
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  if (query.length < 2) return Response.json([]);
  const db = database();
  const user = await userId();
  // „Watchlist“ heißt hier: auf irgendeiner des Nutzers; welche Strategie gerade gilt, weiß die Kopfleiste nicht.
  const watched = db.watchlistIds(undefined, user);
  const hits: Suggestion[] = db
    .searchStocks(query, SUGGESTIONS, user)
    .map(({ stock }) => ({ id: stock.id, name: stock.name, isin: stock.isin ?? null, watched: watched.has(stock.id) }));
  return Response.json(hits, { headers: { "cache-control": "no-store" } });
}
