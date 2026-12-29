// Filter des Datenvorrats aus den Suchparametern. Die Seite selbst und die Aktienseite (Vorheriger/Nächster in derselben Liste)
// lesen ihn hier, damit beide dieselbe Reihenfolge sehen.

import type { Database, ScreeningFilter } from "../../data/db.ts";
import { strategyById } from "../../strategies/index.ts";
import { stockpileSource } from "./source.ts";

/** Titel je Seite der Liste. */
export const LIMIT = 100;

export const RISK_OPTIONS = [
  { value: "", label: "jedes Risiko" },
  { value: "0.2", label: "Risiko bisher bis 20 %" },
  { value: "0.5", label: "Risiko bisher bis 50 %" },
];
export const RETURN_OPTIONS = [
  { value: "", label: "jede Rendite" },
  { value: "0.2", label: "Rendite bis 20 %" },
  { value: "0.15", label: "Rendite bis 15 %" },
];
export const ASSESSED_OPTIONS = [
  { value: "", label: "bewertet oder nicht" },
  { value: "bewertet", label: "nur bewertete" },
  { value: "opus", label: "nur mit Opus bewertete" },
  { value: "haiku", label: "nur von Haiku vorgefilterte" },
  { value: "offen", label: "nur unbewertete" },
] as const;

type Params = Partial<Record<"q" | "region" | "risiko" | "rendite" | "alle" | "bewertung" | "strategie" | "neu", string>>;

/** Filter des Datenvorrats aus der Adresse; „nur außerhalb der Watchlist“ meint die Watchlist des Nutzers für die gezeigte Strategie. */
export function stockpileFilter(params: Params, strategyId: string, user?: number) {
  const query = (params.q ?? "").trim();
  const region = params.region ?? "";
  const maxRisk = RISK_OPTIONS.some((o) => o.value === params.risiko) && params.risiko ? Number(params.risiko) : undefined;
  const maxReturn = RETURN_OPTIONS.some((o) => o.value === params.rendite) && params.rendite ? Number(params.rendite) : undefined;
  const assessed = ASSESSED_OPTIONS.find((o) => o.value === params.bewertung && o.value !== "")?.value as
    | "bewertet"
    | "opus"
    | "haiku"
    | "offen"
    | undefined;
  const filter: ScreeningFilter = {
    query: query || undefined,
    region: region || undefined,
    maxRisk,
    maxReturn,
    includeImplausible: params.alle === "1",
    assessed,
    // Szenario V1: nur Titel außerhalb der Watchlist.
    outsideWatchlist: params.neu === "1" ? strategyId : undefined,
    user,
  };
  return { query, region, filter, assessed };
}

/** Ein Nachbar in der Liste; `from` ist die Rückkehradresse mit der Seite, auf der er steht. */
export interface Neighbour {
  id: string;
  name: string;
  from: string;
}

/**
 * Nachbarn eines Titels in der Liste des Datenvorrats, wie die Adresse `from` sie filtert, auch über Seitengrenzen. Die Liste ist
 * die der Strategie aus `strategie`; fehlt sie (Suche in der Kopfleiste), gilt `shown`, die gezeigte. Fällt der Titel gerade
 * selbst aus dem Filter (aufgenommen bei „nur außerhalb der Watchlist“, bewertet bei „nur unbewertete“), gelten die Titel
 * links und rechts der Stelle, an der er stünde. Ohne Nachbarn, wenn er auch ungefiltert keinen Platz hat oder die Adresse eine
 * Lücke zeigt (dort gibt es keine feste Reihenfolge).
 */
export function stockpileNeighbours(
  db: Database,
  from: string,
  stockId: string,
  { shown, user }: { shown?: string; user?: number } = {},
): { previous?: Neighbour; following?: Neighbour } {
  const [path, search = ""] = from.split("?");
  if (path !== "/vorrat") return {};
  const params = Object.fromEntries(new URLSearchParams(search));
  if (params.luecke) return {};
  const strategyId = strategyById(params.strategie ?? shown).id;
  const { filter } = stockpileFilter(params, strategyId, user);
  const source = stockpileSource(strategyId);
  const ids = source.ids(db, filter);
  const index = ids.indexOf(stockId);
  let before = index - 1;
  let after = index + 1;
  if (index < 0) {
    const position = new Map(ids.map((id, index) => [id, index]));
    const all = source.ids(db, { query: filter.query, region: filter.region, includeImplausible: true });
    const place = all.indexOf(stockId);
    if (place < 0) return {};
    const next = all.slice(place + 1).find((id) => position.has(id));
    after = next === undefined ? ids.length : position.get(next)!;
    before = after - 1;
  }
  const neighbour = (at: number): Neighbour | undefined => {
    const stock = ids[at] === undefined ? null : db.stock(ids[at]);
    if (!stock) return undefined;
    const target = new URLSearchParams(search);
    const page = Math.floor(at / LIMIT) + 1;
    if (page > 1) target.set("seite", String(page));
    else target.delete("seite");
    return { id: stock.id, name: stock.name, from: target.size > 0 ? `${path}?${target}` : path };
  };
  return { previous: neighbour(before), following: neighbour(after) };
}
