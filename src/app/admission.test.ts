import { describe, expect, it } from "vitest";
import { admissionPicks } from "./admission.ts";

const profile = {
  baseLimit: 0.15,
  minPosition: 0.03,
  maxPerSectorAndRegion: null,
  maxSectorShare: null,
  maxRegionShare: null,
  maxPositions: null,
  swapThreshold: 0,
  minReturn: 0.03,
};
const pooled = (id: string, metric: number, riskScore = 0, doubtful: string | null = null) => ({
  stock: { id, sector: id, region: "Europa" },
  metric,
  riskScore,
  doubtful,
});
const candidate = pooled;

describe("Empfehlung im Datenvorrat", () => {
  it("schlägt bei einer fast leeren Watchlist die Titel vor, die das Zielportfolio füllen würden", () => {
    // GQG allein auf der Watchlist: Sechs weitere Titel zu je 15 % füllen das Portfolio, der achte findet keinen Platz mehr.
    const pool = [0.3, 0.26, 0.24, 0.21, 0.2, 0.19, 0.18].map((r, i) => pooled(`P${i}`, r));
    const picks = admissionPicks([candidate("GQG", 0.335)], pool, new Set(["GQG"]), profile);
    expect([...picks]).toEqual(["P0", "P1", "P2", "P3", "P4", "P5"]);
  });

  it("verdrängt nur schwächere Titel der Watchlist und lässt die übrigen vorgeschlagenen draußen", () => {
    // Sieben Titel der Watchlist füllen das Portfolio; nur ein Titel über dem schwächsten von ihnen kommt hinein.
    const candidates = [0.2, 0.18, 0.16, 0.15, 0.14, 0.13, 0.12].map((r, i) => candidate(`W${i}`, r));
    const watched = new Set(candidates.map((_, i) => `W${i}`));
    const picks = admissionPicks(candidates, [pooled("HOCH", 0.17), pooled("TIEF", 0.11)], watched, profile);
    expect([...picks]).toEqual(["HOCH"]);
  });

  it("lässt Titel aus, deren Risiko keine Mindestposition zulässt, deren Zahlen nicht passen oder die unter der Hürde liegen", () => {
    const pool = [pooled("RISKANT", 0.3, 0.9), pooled("ZWEIFEL", 0.3, 0, "zu hoch"), pooled("NIEDRIG", 0.02), pooled("GUT", 0.1)];
    expect([...admissionPicks([], pool, new Set(), profile)]).toEqual(["GUT"]);
  });

  it("schlägt keine Titel vor, die schon auf der Watchlist stehen", () => {
    expect([...admissionPicks([candidate("GQG", 0.335)], [pooled("GQG", 0.335)], new Set(["GQG"]), profile)]).toEqual([]);
  });
});
