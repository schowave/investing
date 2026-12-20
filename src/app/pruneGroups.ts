// Ausmisten der Watchlist (Szenario R7): in welche Gruppe ein Titel fällt, damit die Leiste über der Tabelle eine
// ganze Gruppe auf einmal auswählen kann. Kandidaten und offene Titel über der Hürde gehören in keine Gruppe; sie wählt man
// einzeln, wenn überhaupt.

import { EXCLUSION_SCORE } from "../portfolio/target.ts";

/** Höchstens so viele entfernte Titel trägt die Adresse für „Rückgängig“ mit; mehr wären eine unhandlich lange Adresse. */
export const UNDO_MAX = 200;

const PRUNE_GROUPS = [
  { key: "ausgeschlossen", label: "Ausgeschlossene", hint: "Risiko über dem Ausschluss" },
  { key: "zweifelhaft", label: "Zahlen passen nicht", hint: "Zahlen passen nicht zum Kurs, meist Hinterlegungsscheine" },
  { key: "unter", label: "Unter der Anleiherendite", hint: "Basisfall unter der Hürde, auch vorläufig bei offenen Bewertungen" },
] as const;

export type PruneGroup = (typeof PRUNE_GROUPS)[number]["key"];

interface Row {
  doubtful: boolean;
  clears: boolean;
  valuation: { riskFloor: number };
}

/** Gruppe zum Ausmisten oder `null` für Titel, die man behalten will (Kandidaten, offene über der Hürde). */
export function pruneGroup(row: Row): PruneGroup | null {
  if (row.valuation.riskFloor >= EXCLUSION_SCORE) return "ausgeschlossen";
  if (row.doubtful) return "zweifelhaft";
  if (!row.clears) return "unter";
  return null;
}

/** Anzahl je Gruppe, in der Reihenfolge der Leiste. */
export function pruneCounts(rows: Row[]): { key: PruneGroup; label: string; hint: string; count: number }[] {
  return PRUNE_GROUPS.map((group) => ({ ...group, count: rows.filter((row) => pruneGroup(row) === group.key).length }));
}

/**
 * Nach dem Ausmisten: wie viele Titel entfernt wurden und welche „Rückgängig“ zurückholt. Die Adresse trägt die Kennungen oder,
 * bei sehr vielen, nur die Zahl (dann ohne Rückgängig). Unbekannte Kennungen fallen weg.
 */
export function removedOf(value: string | string[] | undefined, known: (id: string) => boolean): { count: number; ids: string[] } | null {
  // Ein doppelter Parameter kommt als Liste; es gilt der erste.
  const param = Array.isArray(value) ? value[0] : value;
  if (!param) return null;
  if (/^\d+$/.test(param)) return { count: Number(param), ids: [] };
  const ids = param.split(",").filter((id) => id.length > 0 && id.length <= 40 && known(id));
  return ids.length > 0 ? { count: ids.length, ids } : null;
}
