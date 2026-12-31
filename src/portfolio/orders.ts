// Vorschläge als Aufträge (Spezifikation 6.4): Reihenfolge, Grund, was zu klein zum Handeln ist, was übergangen wurde, und die
// Gebühr. Reine Anzeige; welche Titel ins Ziel gehören, entscheidet allein die Strategie.

import type { OrderEntry, PortfolioSource } from "../data/db.ts";

export type RowAction = "kaufen" | "verkaufen" | "halten" | "bewerten" | "prüfen" | null;

interface Row {
  id: string;
  action: RowAction;
  changeEur: number;
  shares: number;
  targetWeight: number;
}

/**
 * Verkäufe zuerst (sie machen das Geld für die Käufe frei), dann Käufe, jeweils der größte Betrag oben; danach gehaltene
 * Titel, die erst bewertet oder geprüft werden müssen, bevor die Strategie über sie entscheidet.
 */
export function todoRows<T extends Pick<Row, "action" | "changeEur" | "shares">>(rows: readonly T[]): T[] {
  const bySize = (a: T, b: T) => Math.abs(b.changeEur) - Math.abs(a.changeEur);
  return [
    ...rows.filter((r) => r.action === "verkaufen").toSorted(bySize),
    ...rows.filter((r) => r.action === "kaufen").toSorted(bySize),
    ...rows.filter((r) => (r.action === "bewerten" || r.action === "prüfen") && r.shares > 0),
  ];
}

/** Anteil am Portfolio, ab dem sich eine Order im Wikifolio lohnt: Sie kostet keine Gebühr, aber die Spanne zwischen An- und Verkauf. */
const WIKIFOLIO_MIN_SHARE = 0.005;

/**
 * Ab diesem Betrag lohnt sich ein Auftrag. Bei einem echten Depot kostet eine Order um 10 €, unter 1.000 € also mehr als 1 %. Ein
 * Wikifolio handelt ohne Gebühr; dort hielte jede Abweichung vom Zielgewicht einen Vorschlag offen, auch über 1 €. Ein
 * Musterportfolio setzt seine Vorschläge selbst um.
 */
export function minOrderEur(source: PortfolioSource, totalEur: number): number {
  if (source === "muster") return 0;
  return source === "wikifolio" ? Math.round((WIKIFOLIO_MIN_SHARE * totalEur) / 10) * 10 : 1000;
}

/** Ein Verkauf auf 0 ist nie zu klein: Der Titel soll ganz weg. */
const isSmall = (row: Row, minimum: number) => Math.abs(row.changeEur) < minimum && !(row.action === "verkaufen" && row.targetWeight === 0);

/** Um mehr als diesen Anteil muss sich der Betrag ändern, damit ein übergangener Vorschlag wieder erscheint. */
const SKIP_TOLERANCE = 0.25;

/**
 * Ob ein übergangener Vorschlag weiter ausgeblendet bleibt: dieselbe Richtung nach derselben Strategie und ungefähr derselbe
 * Betrag. Ein späterer Auftrag für den Titel hebt das Übergehen auf, weil nur der jüngste Eintrag zählt.
 */
function stillSkipped(row: Row, entry: OrderEntry | undefined, strategy: string): boolean {
  if (entry?.status !== "übergangen" || entry.action !== row.action || entry.strategy !== strategy) return false;
  return Math.abs(Math.abs(row.changeEur) - entry.proposedEur) <= SKIP_TOLERANCE * entry.proposedEur;
}

export interface OrderSheet<T> {
  /** Aufträge ab dem Mindestbetrag und wartende Titel, in der Reihenfolge von `todoRows`. */
  now: T[];
  /** Vorschläge unter dem Mindestbetrag. */
  small: T[];
  /** Der Mindestbetrag in Euro. */
  minimum: number;
  /** Übergangene Vorschläge mit ihrem Eintrag im Orderprotokoll. */
  skipped: { row: T; entry: OrderEntry }[];
  /** Vorschläge, für die schon eine Order bei wikifolio liegt; sie stehen dort, bis sie ausgeführt ist oder verfällt. */
  placed: { row: T; entry: OrderEntry }[];
}

/**
 * @param options.totalEur Wert des Portfolios, für den Mindestbetrag.
 * @param options.entries Orderprotokoll des Portfolios, neueste zuerst.
 */
export function orderSheet<T extends Row>(
  rows: readonly T[],
  options: { source: PortfolioSource; totalEur: number; strategy: string; entries: readonly OrderEntry[] },
): OrderSheet<T> {
  const minimum = minOrderEur(options.source, options.totalEur);
  const latest = new Map<string, OrderEntry>();
  for (const entry of options.entries) if (!latest.has(entry.stockId)) latest.set(entry.stockId, entry);
  const sheet: OrderSheet<T> = { now: [], small: [], minimum, skipped: [], placed: [] };
  for (const row of todoRows(rows)) {
    const entry = latest.get(row.id);
    const order = row.action === "kaufen" || row.action === "verkaufen";
    if (!order) sheet.now.push(row);
    // Eine wartende Order gilt, auch wenn der Vorschlag inzwischen kleiner oder größer ist: sonst ginge sie doppelt hinaus.
    else if (entry?.status === "aufgegeben") sheet.placed.push({ row, entry });
    else if (stillSkipped(row, entry, options.strategy)) sheet.skipped.push({ row, entry: entry! });
    else if (isSmall(row, minimum)) sheet.small.push(row);
    else sheet.now.push(row);
  }
  return sheet;
}

/** Warum gekauft werden soll; für Verkäufe nennt die Ansicht des Portfolios den Grund. */
export const buyReason = (row: Pick<Row, "shares">): string => (row.shares > 0 ? "unter Zielgewicht" : "neu im Ziel");

/**
 * Gebühr einer Inlandsorder in Euro, geschätzt: comdirect 4,90 € und 0,25 % des Volumens, mindestens 9,90 €, höchstens 59,90 €,
 * ohne Entgelt des Börsenplatzes (Stand 12/2026). `null`, wo die Anwendung die Gebühr nicht kennt.
 */
export function orderFee(source: PortfolioSource, volumeEur: number): number | null {
  if (source === "hand") return null;
  if (source !== "comdirect") return 0;
  return Math.round(Math.min(59.9, Math.max(9.9, 4.9 + 0.0025 * volumeEur)) * 100) / 100;
}
