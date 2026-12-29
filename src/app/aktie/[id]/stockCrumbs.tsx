// Weg zurück und Vorheriger/Nächster über dem Titel, auf jeder Ansicht der Aktienseite gleich (Szenario A3).

import Link from "next/link";
import type { Database, Stock } from "../../../data/db.ts";
import { stockPath } from "../../origin.ts";
import { type Neighbour, stockpileNeighbours } from "../../vorrat/filter.ts";

export interface Neighbours {
  previous?: Neighbour;
  following?: Neighbour;
}

/**
 * Nachbarn in der Liste, aus der man kommt: in der Watchlist die Rangliste der gezeigten Strategie (`ranked`), im Datenvorrat wie
 * dort sortiert und gefiltert. Aus einem Portfolio oder dem Abgleich gibt es keine.
 */
export function neighboursFrom(
  db: Database,
  von: string,
  stockId: string,
  ranked: () => readonly Stock[],
  options: { shown: string; user: number },
): Neighbours {
  if (von !== "/") return stockpileNeighbours(db, von, stockId, options);
  const order = ranked();
  const position = order.findIndex((entry) => entry.id === stockId);
  if (position < 0) return {};
  const neighbour = (stock: Stock | undefined) => stock && { id: stock.id, name: stock.name, from: von };
  return { previous: neighbour(order[position - 1]), following: neighbour(order[position + 1]) };
}

/** `keep` bleibt beim Blättern in der Adresse: Strategie und Reiter. */
export function StockCrumbs(props: { von: string; backLabel: string; neighbours: Neighbours; keep: Record<string, string> }) {
  const { von, backLabel, neighbours, keep } = props;
  const { previous, following } = neighbours;
  const listName = von === "/" ? "in der Watchlist" : "im Datenvorrat";
  return (
    <div className="crumbs">
      <Link className="crumb" href={von}>
        ← {backLabel}
      </Link>
      {(previous || following) && (
        <span className="steps">
          {previous && (
            <Link className="crumb" href={stockPath(previous.id, previous.from, keep)} title={previous.name}>
              ← Vorheriger<span className="wide-only"> {listName}</span>
            </Link>
          )}
          {following && (
            <Link className="crumb" href={stockPath(following.id, following.from, keep)} title={following.name}>
              Nächster<span className="wide-only"> {listName}</span> →
            </Link>
          )}
        </span>
      )}
    </div>
  );
}
