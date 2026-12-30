import { describe, expect, it } from "vitest";
import { type Profile, proposals, type Stock, targetPortfolio } from "./target.ts";

const PROFILE: Profile = {
  baseLimit: 0.1,
  minPosition: 0.02,
  maxPerSectorAndRegion: null,
  maxSectorShare: null,
  maxRegionShare: null,
  maxPositions: null,
  swapThreshold: 0.02,
  minReturn: 0,
};

const stock = (id: string, innerReturn: number, change: Partial<Stock> = {}): Stock => ({
  id,
  innerReturn,
  riskScore: 0,
  complete: true,
  sector: id,
  region: "Europa",
  heldWeight: 0,
  ...change,
});

describe("targetPortfolio", () => {
  it("gibt einem gehaltenen Titel nur noch den freien Rest und schlägt den Teil darüber zum Verkauf vor: Käufe und Verkäufe gehen auf", () => {
    const profile = { ...PROFILE, baseLimit: 0.15, minPosition: 0.03, swapThreshold: 0.03 };
    const held = [1, 2, 3, 4, 5].map((i) => stock(`H${i}`, 0.12, { heldWeight: 0.15 }));
    const stocks = [...held, stock("H6", 0.06, { heldWeight: 0.15 }), stock("H7", 0.05, { heldWeight: 0.1 }), stock("X", 0.095)];
    const target = targetPortfolio(stocks, profile);
    expect(target.positions.find((p) => p.id === "H6")?.weight).toBeCloseTo(0.1);
    const orders = proposals(stocks, target);
    expect(orders.map((o) => [o.id, o.action, Math.round(o.change * 100)])).toEqual([
      ["H6", "verkaufen", -5],
      ["H7", "verkaufen", -10],
      ["X", "kaufen", 15],
    ]);
    expect(orders.reduce((sum, o) => sum + o.change, 0)).toBeCloseTo(0);
  });

  describe("mit fester Zahl der Titel", () => {
    const top = { ...PROFILE, minPosition: 0, swapThreshold: 0, maxPositions: 3, baseLimit: 1 / 3 };

    it("nimmt genau die ersten der Rangfolge, auch wenn Geld übrig bleibt", () => {
      const stocks = [stock("A", 0.04), stock("B", 0.03), stock("C", 0.02), stock("D", 0.01)].map((s) => ({ ...s, riskScore: 0.4 }));
      const target = targetPortfolio(stocks, top);
      expect(target.positions.map((p) => p.id)).toEqual(["A", "B", "C"]);
      expect(target.cash).toBeCloseTo(0.4);
    });

    it("stockt vorn nicht auf Kosten eines gehaltenen Titels der Auswahl auf", () => {
      const stocks = [
        stock("A", 0.04, { heldWeight: 0.5 }),
        stock("B", 0.03, { heldWeight: 0.25 }),
        stock("C", 0.02, { heldWeight: 0.25 }),
      ];
      const target = targetPortfolio(stocks, top);
      expect(target.positions.map((p) => p.weight)).toEqual([0.5, 0.25, 0.25]);
      expect(proposals(stocks, target)).toEqual([]);
    });

    it("gibt freies Geld der Reihe nach bis zum Limit weiter und lässt einen neuen Titel ohne freies Geld aus", () => {
      const stocks = [stock("A", 0.04, { heldWeight: 0.2 }), stock("NEU", 0.03), stock("C", 0.02, { heldWeight: 0.6 })];
      const target = targetPortfolio(stocks, top);
      // Frei sind 20 %: A bekommt bis zu seinem Limit 13,3 Punkte dazu, der neue Titel den Rest; C behält seine 60 %.
      expect(target.positions.map((p) => [p.id, Math.round(p.weight * 1000) / 1000])).toEqual([
        ["A", 0.333],
        ["NEU", 0.067],
        ["C", 0.6],
      ]);
      const full = [stock("A", 0.04, { heldWeight: 0.4 }), stock("NEU", 0.03), stock("C", 0.02, { heldWeight: 0.6 })];
      expect(targetPortfolio(full, top).positions.map((p) => p.id)).toEqual(["A", "C"]);
    });

    it("kürzt die letzten der Auswahl, wenn schon belegte Anteile den Platz nehmen", () => {
      const stocks = [stock("A", 0.04, { heldWeight: 0.3 }), stock("B", 0.03, { heldWeight: 0.3 })];
      const target = targetPortfolio(stocks, top, 0.5);
      expect(target.positions.map((p) => p.weight)).toEqual([0.3, expect.closeTo(0.2)]);
      expect(proposals(stocks, target)).toEqual([{ id: "B", action: "verkaufen", change: expect.closeTo(-0.1) }]);
    });
  });

  it("verteilt mit belegtem Anteil (sonstige Anlagen) nur den Rest", () => {
    const stocks = Array.from({ length: 12 }, (_, i) => stock(`S${i}`, 0.1 + i / 100));
    const target = targetPortfolio(stocks, PROFILE, 0.35);
    const sum = target.positions.reduce((total, p) => total + p.weight, 0);
    expect(sum).toBeCloseTo(0.65);
    expect(target.cash).toBeCloseTo(0);
  });

  it("behandelt einen gehaltenen Titel ohne Gewicht (ohne Kurs) als gehalten: Tauschaufschlag, keine Mindestposition", () => {
    // Rendite 9 % plus 2 Punkte Aufschlag schlägt den neuen Titel mit 10,5 %; der Platz reicht nur für einen.
    const target = targetPortfolio([stock("NEU", 0.105, { sector: "x" }), stock("ALT", 0.09, { sector: "x", held: true })], {
      ...PROFILE,
      maxPerSectorAndRegion: 1,
    });
    expect(target.positions.map((p) => p.id)).toEqual(["ALT"]);
  });
});
