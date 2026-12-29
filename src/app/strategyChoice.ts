// Die gewählte Strategie gilt für die ganze Oberfläche (Watchlist, Strategie, Vorauswahl beim neuen Portfolio). Sie steht in
// der Adresse (`?strategie=`), damit sich jede Ansicht teilen lässt, und wird im Cookie gemerkt, damit sie beim Wechsel der
// Seite bleibt. Ohne Abhängigkeit vom Verzeichnis der Strategien, weil der Proxy (src/proxy.ts) dieses Modul lädt; bekannt
// sind die Kennungen aus `src/strategies/ids.ts`.

import { STRATEGY_IDS } from "../strategies/ids.ts";

export const STRATEGY_COOKIE = "strategie";
/** Ein Jahr; die Wahl ist eine Vorliebe, kein Sitzungszustand. */
export const STRATEGY_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/**
 * Kennung aus der Adresse, wenn sie wie eine Strategie aussieht (dieselben Zeichen wie im Verzeichnis, `[a-z0-9-]`); unbekannte
 * fängt `strategyById` mit der Standardstrategie ab.
 */
export function strategyParam(value: string | null | undefined): string | null {
  return typeof value === "string" && /^[a-z0-9-]{1,40}$/.test(value) ? value : null;
}

/**
 * Ziel des Umschalters: dieselbe Seite mit der anderen Strategie. Eine einzelne Funktionalität der Szenarien gibt es nur in
 * ihrer Strategie, deshalb führt der Wechsel dort auf die Übersicht der Szenarien. Die Rückkehradresse (`von`) bekommt die neue
 * Wahl mit, wenn sie eine Strategie trägt oder in den Datenvorrat führt: Sonst setzte der Weg zurück die alte Wahl wieder, und
 * Vorheriger/Nächster blätterten in deren Liste.
 */
export function switchHref(pathname: string, search: string, strategyId: string): string {
  const path = pathname.startsWith("/strategie/szenarien/") ? "/strategie/szenarien" : pathname;
  const params = new URLSearchParams(path === pathname ? search : "");
  params.delete("vorschau");
  params.set("strategie", strategyId);
  const from = params.get("von");
  if (from !== null) params.set("von", switchedOrigin(from, strategyId));
  return `${path}?${params.toString()}`;
}

/** Rückkehradresse nach dem Wechsel der Strategie; die Seitenzahl gehörte zur Liste der alten und fällt weg. */
export function switchedOrigin(from: string, strategyId: string): string {
  const [path = "", search = ""] = from.split("?");
  const params = new URLSearchParams(search);
  if (path !== "/vorrat" && !params.has("strategie")) return from;
  params.set("strategie", strategyId);
  params.delete("seite");
  return `${path}?${params.toString()}`;
}

/** Kennung einer bekannten Strategie aus der Adresse; eine unbekannte (alter Link, Tippfehler) zählt nicht. */
export function knownStrategy(value: string | null | undefined): string | null {
  const id = strategyParam(value);
  return id !== null && STRATEGY_IDS.includes(id) ? id : null;
}

/** Gemerkte Strategie aus `document.cookie`; der Umschalter liest sie bei jedem Seitenwechsel neu, das Layout nicht. */
export function rememberedStrategy(cookie: string): string | null {
  const entry = cookie.split("; ").find((part) => part.startsWith(`${STRATEGY_COOKIE}=`));
  return strategyParam(entry?.slice(STRATEGY_COOKIE.length + 1));
}

/** Hinweis unter dem Umschalter auf Seiten, deren Inhalt die Wahl nicht ändert; `null`, wo sie gilt. */
export function switchNote(pathname: string): string | null {
  if (/^\/portfolio\/\d+/.test(pathname))
    return "Dieses Portfolio rechnet nach seiner eigenen Strategie; die Wahl gilt für neue Portfolios.";
  if (pathname.startsWith("/vorrat/maerkte")) return "Diese Seite rechnet immer nach der Rückflussrendite.";
  if (pathname.startsWith("/abgleich")) return "Der Abgleich lädt Daten für alle Strategien.";
  return null;
}
