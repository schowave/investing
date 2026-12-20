import { describe, expect, it } from "vitest";
import { admissionPicks } from "./admission.ts";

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
const pooled = (id: string, innerReturn: number, riskScore = 0, implausible = false) => ({
  stock: { id, sector: id, region: "Europa" },
  row: { innerReturn, riskScore, implausible },
});

describe("Empfehlung im Datenvorrat", () => {
  it("schlägt bei einer fast leeren Watchlist die Titel vor, die das Zielportfolio füllen würden", () => {
    // GQG allein auf der Watchlist: Sechs weitere Titel zu je 15 % füllen das Portfolio, der achte findet keinen Platz mehr.
    const ranking = { hurdle: 0.03, candidates: [candidate("GQG", 0.335)] };
    const pool = [0.3, 0.26, 0.24, 0.21, 0.2, 0.19, 0.18].map((r, i) => pooled(`P${i}`, r));
    const picks = admissionPicks(ranking, pool, new Set(["GQG"]), profile);
    expect([...picks]).toEqual(["P0", "P1", "P2", "P3", "P4", "P5"]);
  });

  it("verdrängt nur schwächere Titel der Watchlist und lässt die übrigen vorgeschlagenen draußen", () => {
    // Sieben Titel der Watchlist füllen das Portfolio; nur ein Titel über dem schwächsten von ihnen kommt hinein.
    const ranking = { hurdle: 0.03, candidates: [0.2, 0.18, 0.16, 0.15, 0.14, 0.13, 0.12].map((r, i) => candidate(`W${i}`, r)) };
    const watched = new Set(ranking.candidates.map((_, i) => `W${i}`));
    const picks = admissionPicks(ranking, [pooled("HOCH", 0.17), pooled("TIEF", 0.11)], watched, profile);
    expect([...picks]).toEqual(["HOCH"]);
  });

  it("lässt Titel aus, deren Risiko keine Mindestposition zulässt, deren Zahlen nicht passen oder die unter der Hürde liegen", () => {
    const ranking = { hurdle: 0.03, candidates: [] };
    const pool = [pooled("RISKANT", 0.3, 0.9), pooled("ZWEIFEL", 0.3, 0, true), pooled("NIEDRIG", 0.02), pooled("GUT", 0.1)];
    expect([...admissionPicks(ranking, pool, new Set(), profile)]).toEqual(["GUT"]);
  });

  it("schlägt keine Titel vor, die schon auf der Watchlist stehen", () => {
    const ranking = { hurdle: 0.03, candidates: [candidate("GQG", 0.335)] };
    expect([...admissionPicks(ranking, [pooled("GQG", 0.335)], new Set(["GQG"]), profile)]).toEqual([]);
  });
});
