// Ausmisten der Watchlist (Szenario R7): in welche Gruppe ein Titel fällt, damit die Leiste über der Tabelle eine
// ganze Gruppe auf einmal auswählen kann. Kandidaten und offene Titel über der Hürde gehören in keine Gruppe; sie wählt man
// einzeln, wenn überhaupt.

/** Höchstens so viele entfernte Titel trägt die Adresse für „Rückgängig“ mit; mehr wären eine unhandlich lange Adresse. */
export const UNDO_MAX = 200;

type PruneGroup = "ausgeschlossen" | "zweifelhaft" | "unter";

/** Die Gruppen der Leiste; die letzte heißt bei einer Strategie mit Hürde nach der Anleiherendite, sonst nach der Untergrenze. */
function pruneGroups(hurdle: boolean): { key: PruneGroup; label: string; hint: string }[] {
  return [
    { key: "ausgeschlossen", label: "Ausgeschlossene", hint: "Risiko über dem Ausschluss" },
    { key: "zweifelhaft", label: "Zweifelhafte Zahlen", hint: "Kennzahl nicht belastbar, etwa weil die Zahlen nicht zum Kurs passen" },
    hurdle
      ? { key: "unter", label: "Unter der Anleiherendite", hint: "Kennzahl unter der Hürde, auch vorläufig bei offenen Bewertungen" }
      : { key: "unter", label: "Unter der Untergrenze", hint: "Kennzahl unter der Untergrenze des Profils oder nicht berechenbar" },
  ];
}

interface Row {
  doubtful: boolean;
  clears: boolean;
  excluded: boolean;
}

/** Gruppe zum Ausmisten oder `null` für Titel, die man behalten will (Kandidaten, offene über der Hürde). */
export function pruneGroup(row: Row): PruneGroup | null {
  if (row.excluded) return "ausgeschlossen";
  if (row.doubtful) return "zweifelhaft";
  if (!row.clears) return "unter";
  return null;
}

/** Anzahl je Gruppe, in der Reihenfolge der Leiste. */
export function pruneCounts(rows: Row[], hurdle: boolean): { key: PruneGroup; label: string; hint: string; count: number }[] {
  return pruneGroups(hurdle).map((group) => ({ ...group, count: rows.filter((row) => pruneGroup(row) === group.key).length }));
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
