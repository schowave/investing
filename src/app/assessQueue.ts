// Reihenfolge, in der offene Bewertungen abgearbeitet werden: dieselbe wie `rankWatchlist` (erst aussichtsreiche, dann unvollständige)
// (erst die vielversprechenden, dann die übrigen offenen), danach die zu prüfenden.

interface Queued {
  stock: { id: string; name: string };
}

export interface OpenWork<T extends Queued> {
  promising: T[];
  incomplete: T[];
  toReview: T[];
}

/** Alle offenen und zu prüfenden Titel in Arbeitsreihenfolge, jeder einmal. */
export function assessQueue<T extends Queued>({ promising, incomplete, toReview }: OpenWork<T>): T[] {
  const seen = new Set<string>();
  return [...promising, ...incomplete, ...toReview].filter((row) => !seen.has(row.stock.id) && seen.add(row.stock.id));
}

/**
 * Der Titel nach `currentId` in der Arbeitsreihenfolge, nie der Titel selbst. Bleibt ein Titel nach dem Speichern offen (ein Feld
 * leer gelassen), geht es trotzdem vorwärts statt zurück zu ihm; nach dem letzten kommt nichts mehr.
 */
export function nextToAssess<T extends Queued>(work: OpenWork<T>, currentId: string): T | undefined {
  const queue = assessQueue(work);
  const position = queue.findIndex((row) => row.stock.id === currentId);
  return position >= 0 ? queue[position + 1] : queue[0];
}
