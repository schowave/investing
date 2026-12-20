// Empfehlung im Datenvorrat, einen Titel auf die Watchlist zu nehmen (Szenario V7): Er käme ins Zielportfolio, wenn er auf der
// Watchlist stünde. Gerechnet wird das Zielportfolio aus den Kandidaten der Watchlist und den besten Titeln des Datenvorrats mit
// ihrer Kennzahl und dem Risiko, das der Datenvorrat kennt, mit dem ersten Profil der Strategie und ohne Bestand, also für ein
// neues Portfolio. Eine fast leere Watchlist bekommt so die Titel vorgeschlagen, die sie füllen würden. Für jede Strategie gleich.

import { type Profile, type Stock, targetPortfolio } from "../portfolio/target.ts";

/** Ein Titel mit Kennzahl und Risiko, von der Watchlist oder aus dem Datenvorrat. */
export interface AdmissionRow {
  stock: { id: string; sector: string; region: string };
  metric: number | null;
  riskScore: number;
  /** Nicht belastbar: zählt nicht mit. */
  doubtful: string | null;
}

const asStock = ({ stock, metric, riskScore }: AdmissionRow): Stock => ({
  id: stock.id,
  innerReturn: metric,
  riskScore,
  // Vorläufig gilt ein Titel des Datenvorrats als vollständig: Gefragt ist, ob er es mit seinen heutigen Zahlen ins Ziel schaffte.
  complete: true,
  sector: stock.sector,
  region: stock.region,
  heldWeight: 0,
});

/** Titel außerhalb der Watchlist, die das Zielportfolio nähme, wenn sie darauf stünden. `profile` mit der Untergrenze des Tages. */
export function admissionPicks(
  candidates: readonly AdmissionRow[],
  pool: readonly AdmissionRow[],
  watched: ReadonlySet<string>,
  profile: Profile,
): Set<string> {
  const stocks = candidates.map(asStock);
  const known = new Set(stocks.map((s) => s.id));
  for (const row of pool) {
    if (watched.has(row.stock.id) || known.has(row.stock.id) || row.doubtful) continue;
    stocks.push(asStock(row));
    known.add(row.stock.id);
  }
  const target = targetPortfolio(stocks, profile);
  return new Set(target.positions.map((p) => p.id).filter((id) => !watched.has(id)));
}
