import { describe, expect, it } from "vitest";
import { Database } from "../data/db.ts";
import type { Strategy } from "../strategies/strategy.ts";
import { steadyYears, stock } from "../test/fixtures.ts";
import { type ForwardScore, logStrategyForward, RANKING_SIZE } from "./forward.ts";
import { MIN_MARKET_CAP_EUR } from "./universe.ts";

const DATE = "2026-12-01";
const CLOSE = 40;
/** Bei diesem Kurs weit über der Marktwertgrenze. */
const SHARES = 1e9;

const profile = (key: string, baseLimit: number) => ({
  key,
  label: key,
  values: {
    baseLimit,
    minPosition: 0.01,
    maxPerSectorAndRegion: null,
    maxSectorShare: null,
    maxRegionShare: null,
    maxPositions: null,
    swapThreshold: 0,
    minReturn: 0.03,
  },
});

/** Eine Strategie mit zwei Profilen, die es nur hier gibt; die Kennzahl reicht der Test herein. */
const BEISPIEL = {
  id: "beispiel",
  name: "Beispiel",
  version: "2.1",
  calcVersion: 7,
  hurdle: false,
  profiles: [profile("eng", 0.5), profile("breit", 0.25)],
} as unknown as Strategy;

function prepared() {
  const db = new Database(":memory:");
  let n = 0;
  // Je Titel eine andere Aktienzahl, sonst gälten alle als Doppelnotierung desselben Unternehmens.
  const add = (id: string, shares = SHARES + ++n * 1e6, extra = {}) => {
    db.addStockIfMissing({ ...stock, id, name: id, sector: id, watched: false, ...extra });
    db.saveFundamentals(
      id,
      steadyYears((y) => {
        y.shares = shares;
      }),
      "eodhd",
    );
    db.saveRawCloses(id, [{ date: "2026-11-30", close: CLOSE }]);
    return db.stock(id)!;
  };
  return { db, add };
}

const scoreOf = (metric: number | null, over: Partial<ForwardScore["score"]> = {}) => ({
  metric,
  riskScore: 0,
  complete: true,
  doubtful: null,
  ...over,
});

describe("Vorwärtsprotokoll jeder Strategie", () => {
  it("schreibt je Arm und Profil das Zielportfolio und je Arm die Rangliste, mit Strategie und Version", () => {
    const { db, add } = prepared();
    const scored: ForwardScore[] = [
      { stock: add("A.US"), score: scoreOf(0.09) },
      { stock: add("B.US"), score: scoreOf(0.07) },
      { stock: add("C.US"), score: scoreOf(0.05) },
      { stock: add("TIEF.US"), score: scoreOf(0.01) },
      { stock: add("ZWEIFEL.US"), score: scoreOf(0.5, { doubtful: "zu hoch" }) },
      { stock: add("OFFEN.US"), score: scoreOf(0.2, { complete: false }) },
      // Unter der Marktwertgrenze: nur im Arm „watchlist“.
      { stock: add("KLEIN.US", MIN_MARKET_CAP_EUR / CLOSE / 10), score: scoreOf(0.3) },
    ];
    db.setWatched(BEISPIEL.id, "KLEIN.US", true);
    db.setWatched(BEISPIEL.id, "C.US", true);

    expect(logStrategyForward(db, BEISPIEL, DATE, scored)).toBeGreaterThan(0);
    const log = db.forwardLog();
    expect(new Set(log.map((r) => r.strategy))).toEqual(new Set(["beispiel"]));
    expect(log[0]).toMatchObject({ calcVersion: 7, strategyVersion: "2.1" });
    const of = (arm: string, p: string) => log.filter((r) => r.arm === arm && r.profile === p).map((r) => [r.stockId, r.weight]);
    expect(of("vorrat", "eng")).toEqual([
      ["A.US", 0.5],
      ["B.US", 0.5],
    ]);
    expect(of("vorrat", "breit").map(([id]) => id)).toEqual(["A.US", "B.US", "C.US"]);
    expect(of("watchlist", "eng")).toEqual([
      ["KLEIN.US", 0.5],
      ["C.US", 0.5],
    ]);
    const ranking = db.forwardRanking();
    expect(ranking.filter((r) => r.arm === "vorrat").map((r) => `${r.rank} ${r.stockId}`)).toEqual(["1 A.US", "2 B.US", "3 C.US"]);
    expect(ranking.every((r) => r.strategy === "beispiel" && r.priceEur === CLOSE)).toBe(true);
  });

  it("schreibt je Monat nur einmal und nimmt die Gewichte des Vormonats als gehalten", () => {
    const { db, add } = prepared();
    const scored = [{ stock: add("A.US"), score: scoreOf(0.09) }];
    logStrategyForward(db, BEISPIEL, DATE, scored);
    expect(logStrategyForward(db, BEISPIEL, "2026-12-15", scored)).toBe(0);
    expect(db.forwardLogWeights("beispiel", "vorrat", "eng", "2027-01-01").get("A.US")).toBe(0.5);
    // Eine andere Strategie trennt die Rückflussrendite nicht von dieser: deren Gewichte bleiben leer.
    expect(db.forwardLogWeights("rueckflussrendite", "vorrat", "eng", "2027-01-01").size).toBe(0);
    logStrategyForward(db, BEISPIEL, "2027-01-02", scored);
    expect([...new Set(db.forwardLog().map((r) => r.date))]).toEqual([DATE, "2027-01-02"]);
  });

  it("zählt Doppelnotierungen einmal (die mit dem größeren Marktwert) und lässt Titel ohne Kurs in Euro aus", () => {
    const { db, add } = prepared();
    const scored: ForwardScore[] = [
      { stock: add("HEIM.US", SHARES * 2), score: scoreOf(0.08) },
      { stock: add("ZWEIT.US", SHARES * 2), score: scoreOf(0.08) },
      { stock: add("OHNEFX.L", SHARES * 3, { priceCurrency: "GBP" }), score: scoreOf(0.1) },
    ];
    logStrategyForward(db, BEISPIEL, DATE, scored);
    const ranked = db.forwardRanking().filter((r) => r.arm === "vorrat");
    expect(ranked).toHaveLength(1);
    expect(ranked.length).toBeLessThanOrEqual(RANKING_SIZE);
  });
});
