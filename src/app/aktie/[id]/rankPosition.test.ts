import { describe, expect, it } from "vitest";
import type { Stock } from "../../../data/db.ts";
import { rankPosition } from "./rankPosition.ts";

const row = (id: string, metric: number | null, targetWeight = 0) => ({
  stock: { id, name: `Titel ${id}` } as Stock,
  metric,
  targetWeight,
});
const rows = [row("A", 0.12, 0.5), row("B", 0.1, 0.5), row("C", 0.08), row("D", 0), row("E", null)];

describe("rankPosition", () => {
  it("zählt nur Titel mit Kennzahl über null und nennt den letzten im Zielportfolio", () => {
    expect(rankPosition(rows, "C")).toEqual({ rank: 3, of: 3, inTarget: 0, last: { name: "Titel B", metric: 0.1, place: 2 } });
    expect(rankPosition(rows, "A")).toMatchObject({ rank: 1, inTarget: 0.5 });
  });

  it("gibt Titeln ohne Kennzahl keinen Rang", () => {
    expect(rankPosition(rows, "D")).toMatchObject({ rank: null, inTarget: 0 });
    expect(rankPosition(rows, "E").rank).toBeNull();
    expect(rankPosition([row("X", null)], "X").last).toBeNull();
  });
});
