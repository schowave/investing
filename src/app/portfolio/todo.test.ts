import { describe, expect, it } from "vitest";
import { todoRows } from "./todo.ts";

type Row = Parameters<typeof todoRows>[0][number] & { id: string };
const row = (id: string, action: Row["action"], changeEur: number, shares = 1): Row => ({ id, action, changeEur, shares });

describe("todoRows", () => {
  it("ordnet Verkäufe vor Käufe, je größter Betrag zuerst, dann gehaltene Titel ohne Bewertung oder mit zweifelhaften Zahlen", () => {
    const rows = [
      row("kauf-klein", "kaufen", 500),
      row("halten", "halten", 0),
      row("verkauf-klein", "verkaufen", -300),
      row("offen-gehalten", "bewerten", 0),
      row("offen-neu", "bewerten", 0, 0),
      row("zweifel", "prüfen", 0),
      row("kauf-gross", "kaufen", 7000),
      row("verkauf-gross", "verkaufen", -16000),
    ];
    expect(todoRows(rows).map((r) => r.id)).toEqual([
      "verkauf-gross",
      "verkauf-klein",
      "kauf-gross",
      "kauf-klein",
      "offen-gehalten",
      "zweifel",
    ]);
  });
});
