// „Neu seit …“ auf der Portfolio-Seite (Spezifikation 6.4): was sich am Zielportfolio gegenüber einem Tagesstand von vor einer
// Woche geändert hat. Aufträge des Nutzers sind keine Neuigkeit; verglichen wird das Ziel, nicht der Bestand.

import { z } from "zod";
import type { DividendHint } from "./dividends.ts";
import type { RowAction } from "./orders.ts";

/** So viele Tage zurück liegt der Vergleich mindestens. */
const DAYS = 7;

const Details = z.object({
  strategy: z.string(),
  profile: z.string(),
  rows: z.array(z.object({ id: z.string(), targetWeight: z.number(), action: z.string().nullable() })),
});

interface CurrentRow {
  id: string;
  shares: number;
  targetWeight: number;
  action: RowAction;
  reason: string | null;
}

export interface TargetChange {
  id: string;
  text: string;
}

/** Tagesstand, mit dem verglichen wird: der jüngste, der mindestens sieben Tage alt ist. */
export function baselineOf<T extends { date: string }>(snapshots: readonly T[], today: string): T | null {
  const limit = new Date(Date.parse(today) - DAYS * 86_400_000).toISOString().slice(0, 10);
  return snapshots.filter((s) => s.date <= limit).reduce<T | null>((a, b) => (a && a.date >= b.date ? a : b), null);
}

/**
 * @param details Inhalt des Tagesstands; nach anderer Strategie oder anderem Profil gerechnet, gibt es keinen Vergleich.
 * @param hints Hinweise zu Dividenden gehaltener Titel; neu ist, was seit `since` eingetreten ist.
 */
export function changesSince(
  details: unknown,
  since: string,
  now: { strategy: string; profile: string; rows: readonly CurrentRow[]; hints: ReadonlyMap<string, DividendHint>; today: string },
): TargetChange[] {
  const parsed = Details.safeParse(details);
  if (!parsed.success || parsed.data.strategy !== now.strategy || parsed.data.profile !== now.profile) return [];
  const before = new Map(parsed.data.rows.map((row) => [row.id, row]));
  const current = new Map(now.rows.map((row) => [row.id, row]));
  const changes: TargetChange[] = [];
  for (const row of now.rows) {
    const old = before.get(row.id);
    if (row.action === "prüfen" || row.action === "bewerten") {
      if (old?.action !== row.action)
        changes.push({ id: row.id, text: row.action === "prüfen" ? "Zahlen zweifelhaft" : "Bewertung unvollständig" });
    } else if (row.targetWeight > 0 && !(old && old.targetWeight > 0)) {
      // Was nur auf Urteil oder Prüfung wartete, war nie aus dem Ziel gefallen.
      if (old?.action === "prüfen" || old?.action === "bewerten") changes.push({ id: row.id, text: "Zahlen geklärt, im Ziel" });
      else changes.push({ id: row.id, text: "neu im Ziel" });
    }
  }
  for (const old of parsed.data.rows) {
    if (!(old.targetWeight > 0)) continue;
    const row = current.get(old.id);
    if (!row) changes.push({ id: old.id, text: "fällt aus dem Ziel" });
    else if (!(row.targetWeight > 0) && row.action !== "prüfen" && row.action !== "bewerten")
      changes.push({ id: old.id, text: `fällt aus dem Ziel${row.reason ? `: ${row.reason}` : ""}` });
  }
  for (const [id, hint] of now.hints) {
    // Eine ausgebliebene Zahlung fällt erst nach der Karenz auf; der erwartete Ex-Tag liegt dann schon weiter zurück.
    const noticed = hint.kind === "gekürzt" ? hint.date : hint.noticed;
    if (noticed > since && noticed <= now.today)
      changes.push({ id, text: hint.kind === "gekürzt" ? "Dividende gekürzt" : "Dividende ausgeblieben" });
  }
  return changes;
}
