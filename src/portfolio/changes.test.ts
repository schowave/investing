import { describe, expect, it } from "vitest";
import { baselineOf, changesSince } from "./changes.ts";
import type { DividendHint } from "./dividends.ts";
import type { RowAction } from "./orders.ts";

const row = (id: string, targetWeight: number, action: RowAction = "halten", reason: string | null = null) => ({
  id,
  shares: 1,
  targetWeight,
  action,
  reason,
});
const now = (rows: ReturnType<typeof row>[]) => ({ strategy: "s", profile: "p", rows, hints: new Map(), today: "2026-12-29" });
const snapshot = (rows: ReturnType<typeof row>[]) => ({ strategy: "s", profile: "p", rows });

describe("Neu seit …", () => {
  it("vergleicht mit dem jüngsten Tagesstand, der mindestens sieben Tage alt ist", () => {
    const days = ["2026-12-28", "2026-12-23", "2026-12-22", "2026-12-20"].map((date) => ({ date }));
    expect(baselineOf(days, "2026-12-29")).toEqual({ date: "2026-12-22" });
    expect(baselineOf(days.slice(0, 2), "2026-12-29")).toBeNull();
  });

  it("nennt neue und weggefallene Titel und zweifelhafte Zahlen", () => {
    const old = snapshot([row("bleibt", 0.1), row("raus", 0.1), row("weg", 0.1), row("zweifel", 0.1), row("geklärt", 0, "prüfen")]);
    const rows = [
      row("bleibt", 0.2),
      row("neu", 0.1, "kaufen"),
      row("raus", 0, "verkaufen", "Risikowert ab 75 %"),
      row("zweifel", 0, "prüfen"),
      row("geklärt", 0.1),
      row("offen", 0, "bewerten"),
    ];
    expect(changesSince(old, "2026-12-20", now(rows))).toEqual([
      { id: "neu", text: "neu im Ziel" },
      { id: "zweifel", text: "Zahlen zweifelhaft" },
      { id: "geklärt", text: "Zahlen geklärt, im Ziel" },
      { id: "offen", text: "Bewertung unvollständig" },
      { id: "raus", text: "fällt aus dem Ziel: Risikowert ab 75 %" },
      { id: "weg", text: "fällt aus dem Ziel" },
    ]);
  });

  it("nennt eine Dividende, die seither auffiel, und vergleicht nie zwei Strategien", () => {
    const cut = (date: string) => ({ kind: "gekürzt" as const, date, before: 1, after: 0.5, currency: "EUR" });
    const missing = { kind: "ausgeblieben" as const, date: "2026-11-10", noticed: "2026-12-25", before: 1, currency: "EUR" };
    const hints = new Map<string, DividendHint>([
      ["a", cut("2026-12-24")],
      ["alt", cut("2026-12-01")],
      ["angekündigt", cut("2027-01-10")],
      ["fehlt", missing],
    ]);
    expect(changesSince(snapshot([]), "2026-12-20", { ...now([]), hints })).toEqual([
      { id: "a", text: "Dividende gekürzt" },
      { id: "fehlt", text: "Dividende ausgeblieben" },
    ]);
    expect(changesSince({ ...snapshot([]), profile: "q" }, "2026-12-20", now([row("neu", 0.1)]))).toEqual([]);
    expect(changesSince(null, "2026-12-20", now([row("neu", 0.1)]))).toEqual([]);
  });
});
