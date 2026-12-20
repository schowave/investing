// Rang eines Titels in der Rangliste einer Strategie für die Aktienseite (Szenario D2).

import type { Stock } from "../../../data/db.ts";

/** Wo der Titel in der Rangliste der Strategie steht und was Platz 10 (der letzte im Zielportfolio) verlangt. */
export function rankPosition(rows: { stock: Stock; metric: number | null; targetWeight: number }[], stockId: string) {
  const usable = rows.filter((row) => row.metric !== null && row.metric > 0);
  const index = usable.findIndex((row) => row.stock.id === stockId);
  const inTarget = usable.filter((row) => row.targetWeight > 0);
  const last = inTarget.at(-1) ?? null;
  return {
    rank: index >= 0 ? index + 1 : null,
    of: usable.length,
    inTarget: rows.find((row) => row.stock.id === stockId)?.targetWeight ?? 0,
    /** Der letzte Titel im Zielportfolio und seine Kennzahl. */
    last: last && { name: last.stock.name, metric: last.metric!, place: inTarget.length },
  };
}
