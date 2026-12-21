import { describe, expect, it } from "vitest";
import { type Profile, type Stock, targetPortfolio } from "./target.ts";

const PROFILE: Profile = {
  baseLimit: 0.1,
  minPosition: 0.02,
  maxPerSectorAndRegion: null,
  maxSectorShare: null,
  maxRegionShare: null,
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
