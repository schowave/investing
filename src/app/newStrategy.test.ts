// Eine dritte Strategie ohne eigenen Code in der Oberfläche (docs/strategien/README.md): Watchlist, Datenvorrat mit „Aufnehmen?“
// und Zielportfolio finden sie über die gemeinsamen Bausteine, die auch die Seiten nehmen. Die Strategie gibt es nur hier.

import { describe, expect, it } from "vitest";
import { Database } from "../data/db.ts";
import { targetPortfolio } from "../portfolio/target.ts";
import { dailyProfile, profileFor } from "../strategies/index.ts";
import { strategyRanking } from "../strategies/ranking.ts";
import type { Strategy } from "../strategies/strategy.ts";
import { stock } from "../test/fixtures.ts";
import { admissionPicks } from "./admission.ts";
import { pruneCounts } from "./pruneGroups.ts";
import { stockpileFilter } from "./vorrat/filter.ts";
import { stockpileSource } from "./vorrat/source.ts";
import { isCandidateRow, isOpenRow, watchlistRows } from "./watchlistRows.ts";

const TODAY = "2026-12-20";
/** Kennzahl je Titel; Z ist zweifelhaft, E nicht berechenbar. */
const METRIC: Record<string, number | null> = { "A.XETRA": 0.09, "B.XETRA": 0.07, "C.XETRA": 0.04, "D.XETRA": 0.01, "Z.XETRA": 0.5 };

const BEISPIEL: Strategy = {
  id: "beispiel",
  name: "Beispiel",
  summary: "die Titel mit der höchsten Beispielkennzahl",
  version: "1.0",
  calcVersion: 1,
  document: "strategien/beispiel/STRATEGIE.md",
  changelog: "strategien/beispiel/AENDERUNGEN.md",
  metricLabel: "Beispielkennzahl",
  metricNote: "Nur für diesen Test",
  candidateRule: () => "Kandidat ab 3 %",
  belowMinimum: "zu wenig",
  hurdle: false,
  judgementBonus: 0,
  profiles: [
    {
      key: "standard",
      label: "Standard",
      values: {
        baseLimit: 0.5,
        minPosition: 0.05,
        maxPerSectorAndRegion: null,
        maxSectorShare: null,
        maxRegionShare: null,
        maxPositions: null,
        swapThreshold: 0,
        minReturn: 0.03,
      },
    },
  ],
  score: (_db, { id }) => ({ metric: METRIC[id] ?? null, riskScore: 0, complete: true, doubtful: id === "Z.XETRA" ? "zu hoch" : null }),
  scoreAt: () => ({ skipped: "unplausibel" }),
};
const PROFILE = BEISPIEL.profiles[0]!;

/** A bis E und Z auf der Watchlist der Beispielstrategie, P1 und P2 nur im Datenvorrat. */
function prepared() {
  const db = new Database(":memory:");
  for (const id of ["A.XETRA", "B.XETRA", "C.XETRA", "D.XETRA", "E.XETRA", "Z.XETRA", "P1.XETRA", "P2.XETRA"]) {
    db.addStockIfMissing({ ...stock, id, name: id, sector: id, watched: false });
    if (!id.startsWith("P")) db.setWatched(BEISPIEL.id, id, true);
  }
  db.saveStrategyScreening(BEISPIEL.id, TODAY, [
    { stockId: "A.XETRA", metric: 0.09, doubtful: null },
    { stockId: "P1.XETRA", metric: 0.2, doubtful: null },
    { stockId: "P2.XETRA", metric: 0.08, doubtful: null },
  ]);
  return db;
}

describe("Eine dritte Strategie ohne eigenen Code", () => {
  it("Watchlist: Reihenfolge, Ziel, Kandidaten und Gruppen zum Ausmisten", () => {
    const db = prepared();
    const minimum = dailyProfile(db, { strategy: BEISPIEL, profile: PROFILE }).minReturn;
    const rows = watchlistRows(strategyRanking(db, BEISPIEL, TODAY), minimum);
    expect(rows.map((r) => r.stock.id)).toEqual(["A.XETRA", "B.XETRA", "C.XETRA", "D.XETRA", "E.XETRA", "Z.XETRA"]);
    expect(rows.filter((r) => r.targetWeight > 0).map((r) => [r.stock.id, r.targetWeight])).toEqual([
      ["A.XETRA", 0.5],
      ["B.XETRA", 0.5],
    ]);
    expect(rows.filter(isCandidateRow).map((r) => r.stock.id)).toEqual(["A.XETRA", "B.XETRA", "C.XETRA"]);
    expect(rows.filter(isOpenRow)).toEqual([]);
    // Die Schwelle in der Tabelle steht vor dem ersten Titel unter der Untergrenze.
    expect(rows.findIndex((r) => !r.above)).toBe(3);
    const groups = pruneCounts(
      rows.map((r) => ({ doubtful: r.score.doubtful !== null, clears: r.clears, excluded: r.excluded })),
      BEISPIEL.hurdle,
    );
    expect(groups.map((g) => [g.label, g.count])).toEqual([
      ["Ausgeschlossene", 0],
      ["Zweifelhafte Zahlen", 1],
      ["Unter der Untergrenze", 2],
    ]);
  });

  it("Datenvorrat: Liste nach der Kennzahl und „Aufnehmen?“ für den Titel, den das Ziel nähme", () => {
    const db = prepared();
    const source = stockpileSource(BEISPIEL.id);
    const outside = stockpileFilter({ neu: "1" }, BEISPIEL.id).filter;
    expect(source.rows(db, outside, 10).map((r) => r.stock.id)).toEqual(["P1.XETRA", "P2.XETRA"]);
    expect(source.count(db, {})).toBe(3);

    const profile = dailyProfile(db, { strategy: BEISPIEL, profile: PROFILE });
    const candidates = watchlistRows(strategyRanking(db, BEISPIEL, TODAY), profile.minReturn)
      .filter(isCandidateRow)
      .map((r) => ({ stock: r.stock, metric: r.score.metric, riskScore: r.score.riskScore, doubtful: null }));
    const picks = admissionPicks(candidates, source.rows(db, {}, 100), db.watchlistIds(BEISPIEL.id), profile);
    // Zwei Plätze zu 50 %: P1 verdrängt B, P2 bleibt unter A.
    expect([...picks]).toEqual(["P1.XETRA"]);
  });

  it("Zielportfolio und Profil: ohne Hürde gilt die Untergrenze des Profils, auch bei hoher Anleiherendite", () => {
    expect(profileFor(BEISPIEL, PROFILE, 0.07)).toEqual(PROFILE.values);
    const target = targetPortfolio(
      Object.entries(METRIC).map(([id, metric]) => ({
        id,
        innerReturn: id === "Z.XETRA" ? null : metric,
        riskScore: 0,
        complete: true,
        sector: id,
        region: "Europa",
        heldWeight: 0,
      })),
      PROFILE.values,
    );
    expect(target.positions.map((p) => p.id)).toEqual(["A.XETRA", "B.XETRA"]);
  });
});
