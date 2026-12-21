// Filter des Datenvorrats aus den Suchparametern. Die Seite selbst und die Aktienseite (Vorheriger/Nächster in derselben Liste)
// lesen ihn hier, damit beide dieselbe Reihenfolge sehen.

import type { Database, ScreeningFilter, Stock } from "../../data/db.ts";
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

/**
 * Nachbarn eines Titels in der Liste des Datenvorrats, wie die Adresse `from` sie filtert (auch über Seitengrenzen), in der Liste
 * der Strategie aus `strategie` (ohne: die Standardstrategie, ältere Adressen). Ohne Nachbarn, wenn der Titel nicht in der Liste steht
 * oder die Adresse eine Lücke zeigt (dort gibt es keine feste Reihenfolge).
 */
export function stockpileNeighbours(db: Database, from: string, stockId: string, user?: number): { previous?: Stock; following?: Stock } {
  const [path, search = ""] = from.split("?");
  if (path !== "/vorrat") return {};
  const params = Object.fromEntries(new URLSearchParams(search));
  if (params.luecke) return {};
  const strategyId = strategyById(params.strategie).id;
  const { filter } = stockpileFilter(params, strategyId, user);
  const page = Math.max(1, Number.parseInt(params.seite ?? "1", 10) || 1);
  const start = Math.max(0, (page - 1) * LIMIT - 1);
  const window = stockpileSource(strategyId)
    .rows(db, filter, LIMIT + 2, start)
    .map((r) => r.stock);
  const index = window.findIndex((s) => s.id === stockId);
  if (index < 0) return {};
  return { previous: window[index - 1], following: window[index + 1] };
}
