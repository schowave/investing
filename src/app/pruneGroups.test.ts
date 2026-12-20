import { describe, expect, it } from "vitest";
import { pruneCounts, pruneGroup, removedOf } from "./pruneGroups.ts";

const row = (fields: { doubtful?: boolean; clears?: boolean; excluded?: boolean }) => ({
  doubtful: fields.doubtful ?? false,
  clears: fields.clears ?? true,
  excluded: fields.excluded ?? false,
});

describe("Ausmisten der Watchlist", () => {
  it("ordnet Ausgeschlossene, zweifelhafte und Titel unter der Hürde je einer Gruppe zu, Kandidaten keiner", () => {
    expect(pruneGroup(row({ excluded: true, doubtful: true, clears: false }))).toBe("ausgeschlossen");
    expect(pruneGroup(row({ doubtful: true, clears: true }))).toBe("zweifelhaft");
    expect(pruneGroup(row({ clears: false }))).toBe("unter");
    expect(pruneGroup(row({}))).toBeNull();
  });

  it("zählt je Gruppe in der Reihenfolge der Leiste", () => {
    const counts = pruneCounts([row({ clears: false }), row({ clears: false }), row({ excluded: true }), row({})], true);
    expect(counts.map((g) => [g.key, g.count])).toEqual([
      ["ausgeschlossen", 1],
      ["zweifelhaft", 0],
      ["unter", 2],
    ]);
    expect(counts[2]!.label).toBe("Unter der Anleiherendite");
    // Ohne Hürde heißt die letzte Gruppe nach der Untergrenze des Profils.
    expect(pruneCounts([], false)[2]!.label).toBe("Unter der Untergrenze");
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
