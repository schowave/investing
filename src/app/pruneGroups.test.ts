import { describe, expect, it } from "vitest";
import { EXCLUSION_SCORE } from "../portfolio/target.ts";
import { pruneCounts, pruneGroup, removedOf } from "./pruneGroups.ts";

const row = (fields: { doubtful?: boolean; clears?: boolean; riskFloor?: number }) => ({
  doubtful: fields.doubtful ?? false,
  clears: fields.clears ?? true,
  valuation: { riskFloor: fields.riskFloor ?? 0.1 },
});

describe("Ausmisten der Watchlist", () => {
  it("ordnet Ausgeschlossene, zweifelhafte und Titel unter der Hürde je einer Gruppe zu, Kandidaten keiner", () => {
    expect(pruneGroup(row({ riskFloor: EXCLUSION_SCORE, doubtful: true, clears: false }))).toBe("ausgeschlossen");
    expect(pruneGroup(row({ doubtful: true, clears: true }))).toBe("zweifelhaft");
    expect(pruneGroup(row({ clears: false }))).toBe("unter");
    expect(pruneGroup(row({}))).toBeNull();
  });

  it("zählt je Gruppe in der Reihenfolge der Leiste", () => {
    const counts = pruneCounts([row({ clears: false }), row({ clears: false }), row({ riskFloor: 1 }), row({})]);
    expect(counts.map((g) => [g.key, g.count])).toEqual([
      ["ausgeschlossen", 1],
      ["zweifelhaft", 0],
      ["unter", 2],
    ]);
  });

  it("liest die entfernten Titel aus der Adresse, bei sehr vielen nur die Zahl", () => {
    const known = (id: string) => id !== "WEG.US";
    expect(removedOf(undefined, known)).toBeNull();
    expect(removedOf("A.US,WEG.US,,B.US", known)).toEqual({ count: 2, ids: ["A.US", "B.US"] });
    expect(removedOf("WEG.US", known)).toBeNull();
    expect(removedOf("250", known)).toEqual({ count: 250, ids: [] });
    expect(removedOf(["A.US", "B.US"], known)).toEqual({ count: 1, ids: ["A.US"] });
  });
});
