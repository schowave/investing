// Orders, die die Anwendung bei wikifolio aufgibt (Spezifikation 6.4): Stückzahl und Limit als Vorschlag, die Prüfung vor dem
// Senden und was aus einer aufgegebenen Order wird. Welche Titel gehandelt werden, entscheidet allein die Strategie; hier steht
// nur, was eine Order davon abhält, mit einem Tippfehler oder einem falschen Kurs beim Händler zu landen.

import type { Database, OrderEntry } from "../data/db.ts";
import type { LimitOrderState } from "../data/wikifolio.ts";
import { orderOutcome } from "../data/wikifolio.ts";

/** Um so viel liegt das vorgeschlagene Limit über (Kauf) oder unter (Verkauf) dem letzten Kurs, damit die Order nicht am Spread hängen bleibt. */
export const LIMIT_BUFFER = 0.01;
/** Weiter als so darf ein Limit nicht vom letzten Kurs entfernt sein: Dahinter steckt ein Tippfehler oder ein falscher Kurs. */
const LIMIT_RANGE = 0.1;
/** Um so viel darf das Volumen eines Kaufs über dem Vorschlag liegen (Rundung auf ganze Stücke, Aufschlag des Limits). */
const VOLUME_TOLERANCE = 0.1;
/** So viele Tage gilt eine Order; danach verfällt sie und der Vorschlag steht wieder unter „Zu tun“. */
const VALID_DAYS = 5;
/** Älter darf der letzte Kurs nicht sein: Stückzahl und Limit hängen an ihm, und ein Wochenende mit Feiertag passt hinein. */
const PRICE_MAX_AGE_DAYS = 7;

const round = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits;

/** Was die Prüfung von einer Zeile des Portfolios braucht. */
export interface OrderRow {
  id: string;
  action: "kaufen" | "verkaufen" | "halten" | "bewerten" | "prüfen" | null;
  /** Vorgeschlagene Änderung in Euro; negativ bei einem Verkauf. */
  changeEur: number;
  /** Gehaltene Stücke. */
  shares: number;
  targetWeight: number;
  priceEur: number | null;
}

/** Limit je Stück: der letzte Kurs mit Aufschlag beim Kauf, Abschlag beim Verkauf; unter 1 € auf vier Stellen. */
export function proposedLimit(priceEur: number, action: "kaufen" | "verkaufen"): number {
  const limit = priceEur * (action === "kaufen" ? 1 + LIMIT_BUFFER : 1 - LIMIT_BUFFER);
  return round(limit, limit < 1 ? 4 : 2);
}

/**
 * Stückzahl einer Order: bei einem Verkauf auf 0 alle Stücke, sonst der Betrag zum letzten Kurs in ganzen Stücken, abgerundet,
 * damit ein Kauf nicht über den Vorschlag hinausgeht. `null` ohne Kurs oder wenn es für kein ganzes Stück reicht.
 */
export function proposedShares(row: OrderRow): number | null {
  if (row.action === "verkaufen" && row.targetWeight === 0) return row.shares > 0 ? row.shares : null;
  if (row.priceEur === null || !(row.priceEur > 0)) return null;
  const count = Math.floor(Math.abs(row.changeEur) / row.priceEur);
  const capped = row.action === "verkaufen" ? Math.min(count, row.shares) : count;
  return capped > 0 ? capped : null;
}

/** Letzter Tag, an dem eine heute aufgegebene Order gilt. */
export function validUntil(today: string): string {
  return new Date(Date.parse(today) + VALID_DAYS * 86_400_000).toISOString().slice(0, 10);
}

/** Ist der letzte Kurs zu alt (oder fehlt sein Tag), um Stückzahl und Limit einer Order daran zu hängen? */
export function priceOutdated(priceDate: string | null, today: string): boolean {
  return priceDate === null || Date.parse(today) - Date.parse(priceDate) > PRICE_MAX_AGE_DAYS * 86_400_000;
}

export interface OrderWish {
  stockId: string;
  shares: number;
  limitEur: number;
}

export interface OrderCheck {
  /** ISIN des Titels; ohne sie kennt wikifolio ihn nicht. */
  isin: string | null;
  /** Titel im Anlageuniversum des Wikifolios; `null`, solange es nicht geladen ist. Gehaltene Titel brauchen es nicht. */
  tradable: ReadonlySet<string> | null;
  /** Für den Titel liegt schon eine Order bei wikifolio. */
  open: boolean;
  /** Tag des letzten Kurses und heute: An einem alten Kurs hängt keine Order. */
  priceDate: string | null;
  today: string;
}

/**
 * Warum diese Order nicht aufgegeben wird, als Satz; `null`, wenn sie geht. Geprüft wird gegen den Vorschlag von jetzt: Eine
 * Seite, die seit gestern offen steht, schickt sonst die Order von gestern.
 */
export function orderProblem(wish: OrderWish, row: OrderRow | undefined, check: OrderCheck): string | null {
  if (!row || (row.action !== "kaufen" && row.action !== "verkaufen")) return "Diesen Vorschlag gibt es nicht mehr.";
  if (check.open) return "Für diesen Titel liegt schon eine Order bei wikifolio.";
  if (check.isin === null) return "Die ISIN fehlt; ohne sie kennt wikifolio den Titel nicht.";
  // Was das Portfolio hält, gilt als handelbar (Strategie 7.1), wie im Vorschlag: sonst ließe es sich nicht einmal verkaufen.
  if (check.tradable !== null && !check.tradable.has(row.id) && !(row.shares > 0))
    return "Der Titel steht nicht im Anlageuniversum des Wikifolios.";
  if (row.priceEur === null || !(row.priceEur > 0)) return "Ohne Kurs in Euro lässt sich das Limit nicht prüfen.";
  if (priceOutdated(check.priceDate, check.today))
    return `Der letzte Kurs ist älter als ${PRICE_MAX_AGE_DAYS} Tage; erst abgleichen, dann stimmen Stückzahl und Limit.`;
  const selling = row.action === "verkaufen";
  const whole = selling && Math.abs(wish.shares - row.shares) < 1e-6;
  // Bruchstücke gibt es nur im Bestand; verkaufen lassen sie sich mit der ganzen Position.
  if (!(wish.shares > 0) || (!Number.isInteger(wish.shares) && !whole)) return "Die Stückzahl muss eine ganze Zahl über 0 sein.";
  if (selling && wish.shares > row.shares + 1e-6) return "Mehr Stücke als im Bestand.";
  if (!(wish.limitEur > 0)) return "Das Limit muss über 0 liegen.";
  if (Math.abs(wish.limitEur / row.priceEur - 1) > LIMIT_RANGE)
    return `Das Limit liegt mehr als ${LIMIT_RANGE * 100} % vom letzten Kurs entfernt.`;
  if (!selling && wish.shares * wish.limitEur > Math.abs(row.changeEur) * (1 + VOLUME_TOLERANCE))
    return "Der Kauf wäre größer als der Vorschlag.";
  return null;
}

/** Bei wikifolio aufgegebene Orders, die noch auf ihr Limit warten. */
export const waitingOrders = (entries: readonly OrderEntry[]): OrderEntry[] => entries.filter((entry) => entry.status === "aufgegeben");

/**
 * Hält fest, was wikifolio zu einer aufgegebenen Order meldet: ausgeführt mit Stückzahl und Kurs, beendet (gelöscht, abgelehnt,
 * abgelaufen) als „verfallen“, sonst nur der Zustand. Stückzahl und Barbestand ändert das nicht; die bringt der Abgleich mit.
 */
export function settleOrder(db: Database, portfolioId: number, entry: OrderEntry, state: LimitOrderState): void {
  const outcome = orderOutcome(state.status);
  if (outcome === "ausgeführt") {
    db.updateOrder(portfolioId, entry.id, {
      status: "ausgeführt",
      shares: state.shares,
      priceEur: state.executionPrice ?? entry.limitEur,
      brokerStatus: state.status,
    });
  } else if (outcome === "beendet") db.updateOrder(portfolioId, entry.id, { status: "verfallen", brokerStatus: state.status });
  else if (state.status !== entry.brokerStatus) db.updateOrder(portfolioId, entry.id, { brokerStatus: state.status });
}
