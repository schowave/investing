// Vorschläge für die Suche in der Seitenleiste: Titel nach Name, Symbol oder ISIN, Watchlist zuerst. Ohne JavaScript schickt
// das Suchfeld an den Datenvorrat; dieser Endpunkt liefert nur die Liste unter dem Feld.

import { database } from "../server.ts";

/** Höchstens so viele Vorschläge. */
const SUGGESTIONS = 8;

export interface Suggestion {
  id: string;
  name: string;
  isin: string | null;
  watched: boolean;
}

export function GET(request: Request): Response {
  const query = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 80);
  if (query.length < 2) return Response.json([]);
  const hits: Suggestion[] = database()
    .searchStocks(query, SUGGESTIONS)
    .map(({ stock }) => ({ id: stock.id, name: stock.name, isin: stock.isin ?? null, watched: stock.watched }));
  return Response.json(hits, { headers: { "cache-control": "no-store" } });
}
