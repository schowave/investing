import { describe, expect, it } from "vitest";
import { admissionBar, suggestsAdmission } from "./admission.ts";

const profile = {
  baseLimit: 0.15,
  minPosition: 0.03,
  maxPerSectorAndRegion: null,
  maxSectorShare: null,
  maxRegionShare: null,
  swapThreshold: 0,
  minReturn: 0,
};
const candidate = (id: string, base: number, riskFloor = 0) =>
  ({
    stock: { id, sector: id, region: "Europa" },
    valuation: { returns: { base }, riskFloor, complete: true },
  }) as never;

describe("Empfehlung im Datenvorrat", () => {
  it("nimmt als Schwelle den schwächsten Titel, den das Zielportfolio aus der Watchlist nähme", () => {
    // Sieben Titel zu je 15 % füllen das Portfolio (105 %); der achte und neunte kommen nicht mehr hinein.
    const ranking = {
      hurdle: 0.03,
      candidates: [0.2, 0.18, 0.16, 0.15, 0.14, 0.13, 0.12, 0.11, 0.1].map((r, i) => candidate(`S${i}`, r)),
    };
    expect(admissionBar(ranking, profile)).toBe(0.12);
    expect(admissionBar({ hurdle: 0.03, candidates: [] }, profile)).toBeNull();
  });

  it("empfiehlt Titel über der Schwelle, deren Risiko noch eine Position zulässt", () => {
    const row = { innerReturn: 0.13, riskScore: 0.2, implausible: false };
    expect(suggestsAdmission(row, 0.12, profile)).toBe(true);
    expect(suggestsAdmission({ ...row, innerReturn: 0.11 }, 0.12, profile)).toBe(false);
    expect(suggestsAdmission({ ...row, riskScore: 0.9 }, 0.12, profile)).toBe(false);
    expect(suggestsAdmission({ ...row, implausible: true }, 0.12, profile)).toBe(false);
    expect(suggestsAdmission({ ...row, innerReturn: null }, 0.12, profile)).toBe(false);
    expect(suggestsAdmission(row, null, profile)).toBe(false);
  });
});
