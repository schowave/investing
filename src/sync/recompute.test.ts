import { describe, expect, it } from "vitest";
import { Database } from "../data/db.ts";
import { runJob } from "../jobs/registry.ts";
import { assess, CALC_VERSION, computeValuation, storedBaseline } from "../strategies/rueckflussrendite/valuation/run.ts";
import { fakeEodhd, testContext } from "../test/eodhd.ts";
import { steadyYears, stock } from "../test/fixtures.ts";
import { calcStamp, enqueueRecomputeIfOutdated, RECOMPUTE_JOB, recomputeAll, stalePrice } from "./recompute.ts";

describe("Split nach dem letzten Abschluss", () => {
  it("meldet ihn, solange nicht erkennbar ist, ob die Zahlen bereinigt sind", () => {
    const db = new Database(":memory:");
    db.addStockIfMissing(stock);
    db.saveFundamentals(stock.id, steadyYears(), "eodhd");
    db.saveRawCloses(stock.id, [{ date: "2026-11-18", close: 5 }]);
    expect(computeValuation(db, stock, "2026-11-19").proposals.details.unadjustedSplit).toBeNull();
    db.saveSplits(stock.id, [{ date: "2026-11-01", ratio: 8 }]);
    const { proposals } = computeValuation(db, stock, "2026-11-19");
    expect(proposals.details.unadjustedSplit).toEqual({ date: "2026-11-01", ratio: 8 });
    expect(proposals.notes).toContainEqual(expect.stringMatching(/nach dem letzten Abschluss \(2025\)/));
    // Ein Split, der erst nach dem Stichtag liegt, zählt nicht.
    expect(computeValuation(db, stock, "2026-10-31").proposals.details.unadjustedSplit).toBeNull();
  });
});

function prepared() {
  const db = new Database(":memory:");
  db.addStockIfMissing(stock);
  db.addStockIfMissing({ ...stock, id: "VORRAT.US", watched: false });
  db.addStockIfMissing({ ...stock, id: "GEHALTEN.US", watched: false });
  for (const id of [stock.id, "VORRAT.US", "GEHALTEN.US"]) {
    db.saveFundamentals(id, steadyYears(), "eodhd");
    db.saveRawCloses(id, [{ date: "2026-11-18", close: 40 }]);
  }
  db.setHolding(db.createPortfolio("Depot", "fokussiert"), "GEHALTEN.US", 5);
  return db;
}

describe("veralteter Kurs im Datenvorrat", () => {
  it("gilt mehr als 30 Tage hinter dem jüngsten Kurs derselben Börse als unbrauchbar", () => {
    expect(stalePrice("2026-10-20", "2026-11-19")).toBe(false);
    expect(stalePrice("2026-10-19", "2026-11-19")).toBe(true);
    expect(stalePrice(null, "2026-11-19")).toBe(false);
    expect(stalePrice("2026-10-19", undefined)).toBe(false);
    const db = prepared();
    db.addStockIfMissing({ ...stock, id: "ALT.US", watched: false });
    db.saveFundamentals("ALT.US", steadyYears(), "eodhd");
    db.saveRawCloses("ALT.US", [{ date: "2026-06-18", close: 40 }]);
    recomputeAll(db, "2026-11-19");
    expect(db.screening({}, 10, 0).map((r) => r.stock.id)).not.toContain("ALT.US");
    // Veralten alle Kurse einer Börse gemeinsam (Abgleich ausgesetzt, alte Kopie), ist das kein Datenfehler.
    recomputeAll(db, "2027-03-01");
    expect(db.screening({}, 10, 0).map((r) => r.stock.id)).toContain("VORRAT.US");
  });
});

describe("recomputeAll", () => {
  it("speichert Tagesstände für beobachtete und gehaltene Titel, Screening für alle und die Portfolios", () => {
    const db = prepared();
    expect(recomputeAll(db, "2026-11-19")).toEqual({ valuations: 2, screened: 3, portfolios: 1, valuationErrors: [] });
    expect(db.valuationHistory(stock.id, 5).map((v) => v.date)).toEqual(["2026-11-19"]);
    expect(db.valuationHistory("GEHALTEN.US", 5)).toHaveLength(1);
    expect(db.valuationHistory("VORRAT.US", 5)).toEqual([]);
    expect(
      db
        .screening({}, 10)
        .map((r) => r.stock.id)
        .sort(),
    ).toEqual(["GEHALTEN.US", "TEST.US", "VORRAT.US"]);
    expect(db.portfolioSnapshots(db.portfolios()[0]!.id, 5)).toHaveLength(1);
    expect(db.setting("calc-version")).toBe(calcStamp());
    db.close();
  });

  it("wird nach einer neuen Version der Rechnung einmal eingestellt", async () => {
    const db = prepared();
    expect(enqueueRecomputeIfOutdated(db)).toBe(true);
    expect(db.activeJobs().map((j) => j.kind)).toEqual([RECOMPUTE_JOB]);
    // Schon eingestellt: kein zweiter Lauf.
    enqueueRecomputeIfOutdated(db);
    expect(db.activeJobs()).toHaveLength(1);

    const result = await runJob(testContext(db, fakeEodhd({})).ctx, RECOMPUTE_JOB, {});
    expect(result).toEqual({ summary: "2 Bewertungen, 3 Titel im Screening, 1 Portfolios neu gerechnet", ok: true });
    expect(enqueueRecomputeIfOutdated(db)).toBe(false);
    db.close();
  });

  it("merkt sich bei leerer Datenbank nur die Version", () => {
    const db = new Database(":memory:");
    expect(enqueueRecomputeIfOutdated(db)).toBe(false);
    expect(db.activeJobs()).toEqual([]);
    expect(db.setting("calc-version")).toBe(calcStamp());
    db.close();
  });

  it("lässt den Prüfstand von heute aus einer älteren Rechnung stehen", () => {
    const db = prepared();
    assess(db, stock, [{ key: "risk.forecast", value: 0.05 }], "2026-11-19");
    // Vor dem Deployment gespeichert: andere Version, anderer Rückfluss.
    const old = computeValuation(db, stock, "2026-11-19").proposals;
    db.saveValuation(stock.id, "2026-11-19", {
      complete: true,
      price: 40,
      riskScore: 0,
      innerReturn: null,
      innerReturnCautious: null,
      innerReturnOptimistic: null,
      details: { calcVersion: CALC_VERSION - 1, proposals: { ...old, values: { ...old.values, payoutLevel: 9 } } },
    });
    expect(recomputeAll(db, "2026-11-19").valuations).toBe(1);
    expect(storedBaseline(db.valuationDetailsAsOf(stock.id, "2026-11-19"))?.calcVersion).toBe(CALC_VERSION - 1);
    expect(computeValuation(db, stock, "2026-11-19").review).toMatchObject({
      calcChanged: true,
      changes: [expect.stringMatching(/^Rückfluss/)],
    });
    db.close();
  });

  it("rechnet weiter, wenn ein Titel scheitert, und meldet ihn", async () => {
    const db = prepared();
    const fundamentals = db.fundamentals.bind(db);
    db.fundamentals = (id: string) => {
      if (id === "VORRAT.US") throw new Error("kaputt");
      return fundamentals(id);
    };
    const report = recomputeAll(db, "2026-11-19");
    expect(report.valuationErrors).toEqual([{ id: "VORRAT.US", error: "kaputt" }]);
    expect(report.screened).toBe(2);
    expect(db.setting("calc-version")).toBe(calcStamp());
    const job = await runJob(testContext(db, fakeEodhd({})).ctx, RECOMPUTE_JOB, {});
    expect(job).toMatchObject({ ok: false, summary: expect.stringMatching(/1 nicht bewertet$/) });
    db.close();
  });

  it("übergeht ein Urteil außerhalb der heutigen Stufen, statt an dem Titel zu scheitern", () => {
    const db = prepared();
    db.setManualInput(stock.id, "risk.forecast", 5);
    const { valuation, proposals } = computeValuation(db, stock, "2026-11-19");
    expect(valuation.missing).toContain("risk.forecast");
    expect(proposals.notes).toContainEqual(expect.stringMatching(/Das Urteil 5 liegt außerhalb der Stufen und zählt nicht\.$/));
    expect(recomputeAll(db, "2026-11-19").valuationErrors).toEqual([]);
    db.close();
  });

  it("hält die Portfolios fest, auch wenn ein gehaltener oder beobachteter Titel nicht bewertbar ist", () => {
    const db = prepared();
    const fundamentals = db.fundamentals.bind(db);
    db.fundamentals = (id: string) => {
      if (id === "GEHALTEN.US") throw new Error("kaputt");
      return fundamentals(id);
    };
    const report = recomputeAll(db, "2026-11-19");
    expect(report.valuationErrors).toEqual([{ id: "GEHALTEN.US", error: "kaputt" }]);
    expect(report.portfolios).toBe(1);
    expect(db.setting("calc-version")).toBe(calcStamp());
    const [snapshot] = db.portfolioSnapshots(1, 1);
    const row = (snapshot!.details as { rows: { id: string; action: string }[] }).rows.find((r) => r.id === "GEHALTEN.US");
    // Ein Datenfehler verkauft nichts: Der Titel wartet auf eine Bewertung.
    expect(row).toMatchObject({ action: "bewerten" });
    db.close();
  });
});

describe("Datenvorrat nach anderen Strategien", () => {
  const quarterly = (value: number) =>
    ["2026-02-10", "2026-05-10", "2026-08-10", "2026-11-10"].map((date) => ({ date, value, currency: "EUR", period: "Quarterly" }));

  it("hält die Kennzahl jeder anderen Strategie für alle Titel fest, höchste zuerst", () => {
    const db = prepared();
    db.saveDividends("VORRAT.US", quarterly(0.5));
    db.saveDividends("GEHALTEN.US", quarterly(0.3));
    db.saveDividends(stock.id, quarterly(2.5)); // 25 %: über der Obergrenze, zählt nicht
    recomputeAll(db, "2026-11-19");
    const ranked = db.strategyScreening("dividendenrendite", {}, 10);
    expect(ranked.map((r) => [r.stock.id, r.row.metric])).toEqual([
      ["VORRAT.US", 0.05],
      ["GEHALTEN.US", 0.03],
    ]);
    expect(ranked[0]!.row.date).toBe("2026-11-19");
    expect(db.countStrategyScreening("dividendenrendite", {})).toBe(2);
    expect(db.strategyScreening("dividendenrendite", { query: "gehalten" }, 10).map((r) => r.stock.id)).toEqual(["GEHALTEN.US"]);
    expect(db.strategyScreening("dividendenrendite", {}, 1, 1).map((r) => r.stock.id)).toEqual(["GEHALTEN.US"]);
    // Die Rückflussrendite reiht in `screening`, nicht hier.
    expect(db.countStrategyScreening("rueckflussrendite", {})).toBe(0);
    // Über der Obergrenze: zweifelhaft und ohne Kennzahl, auf Wunsch am Ende.
    expect(db.strategyScreening("dividendenrendite", { includeImplausible: true }, 10).map((r) => [r.stock.id, r.row.metric])).toEqual([
      ["VORRAT.US", 0.05],
      ["GEHALTEN.US", 0.03],
      [stock.id, null],
    ]);
    expect(db.countStrategyScreening("dividendenrendite", { includeImplausible: true })).toBe(3);
  });

  it("rechnet die Kennzahlen nur mit dem Abgleich oder einer neuen Version der Rechnung neu", () => {
    const db = prepared();
    db.saveDividends("VORRAT.US", quarterly(0.5));
    recomputeAll(db, "2026-11-19");
    expect(db.countStrategyScreening("dividendenrendite", {})).toBe(1);
    db.saveDividends("GEHALTEN.US", quarterly(0.3));
    // Neu rechnen nach einem Urteil: Version unverändert, Kennzahlen bleiben.
    recomputeAll(db, "2026-11-19");
    expect(db.countStrategyScreening("dividendenrendite", {})).toBe(1);
    // Der Auftrag „Neu rechnen“ rechnet sie neu (etwa nach dem Laden fehlender Dividenden), ebenso der Abgleich.
    recomputeAll(db, "2026-11-19", { others: true });
    expect(db.countStrategyScreening("dividendenrendite", {})).toBe(2);
    db.saveDividends("TEST.US", quarterly(0.2));
    recomputeAll(db, "2026-11-19", { follow: true });
    expect(db.countStrategyScreening("dividendenrendite", {})).toBe(3);
    // Eine ältere Marke (etwa vor einer neuen Version der Dividendenrendite) ebenso.
    db.saveDividends("GEHALTEN.US", []);
    db.setSetting("calc-version", "rueckflussrendite:10");
    recomputeAll(db, "2026-11-19");
    expect(db.countStrategyScreening("dividendenrendite", {})).toBe(2);
  });

  it("ersetzt den Stand des letzten Laufs und zeigt zweifelhafte Werte nur auf Wunsch, hinter allen anderen", () => {
    const db = prepared();
    db.saveStrategyScreening("probe", "2026-11-18", [{ stockId: "VORRAT.US", metric: 0.04, doubtful: null }]);
    db.saveStrategyScreening("probe", "2026-11-19", [
      { stockId: "GEHALTEN.US", metric: 0.09, doubtful: "Zahlen prüfen" },
      { stockId: stock.id, metric: 0.05, doubtful: null },
      { stockId: "VORRAT.US", metric: null, doubtful: "über der Obergrenze" },
    ]);
    expect(db.countStrategyScreening("probe", {})).toBe(1);
    // Ein zweifelhafter Wert mit Kennzahl steht trotz höherer Kennzahl hinter den belastbaren.
    expect(db.strategyScreening("probe", { includeImplausible: true }, 10).map((r) => [r.stock.id, r.row.doubtful])).toEqual([
      [stock.id, null],
      ["GEHALTEN.US", "Zahlen prüfen"],
      ["VORRAT.US", "über der Obergrenze"],
    ]);
  });
});

describe("Gegenprobe zur Aktienzahl", () => {
  it("trägt sie einmal aus den gespeicherten Antworten nach und blendet unpassende Titel im Datenvorrat aus", () => {
    const db = prepared();
    db.saveRawDocument(
      "VORRAT.US",
      "eodhd-fundamentals",
      JSON.stringify({
        Highlights: { MarketCapitalization: "80000", MostRecentQuarter: "2026-09-30" },
        Financials: { Income_Statement: { yearly: { "2025-12-31": {} } } },
      }),
    );
    db.saveRawDocument("GEHALTEN.US", "eodhd-fundamentals", "kaputt");
    recomputeAll(db, "2026-11-19");
    expect(db.stock("VORRAT.US")).toMatchObject({ providerShares: 2000, providerQuarter: "2026-09-30", lastReport: "2025-12-31" });
    expect(db.stock("GEHALTEN.US")).toMatchObject({ providerShares: 0, lastReport: "" });
    expect(db.stockIdsWithoutListing("eodhd-fundamentals")).toEqual([]);
    expect(db.screening({}, 10).map((r) => r.stock.id)).not.toContain("VORRAT.US");
    expect(db.screening({ includeImplausible: true }, 10).map((r) => r.stock.id)).toContain("VORRAT.US");
    db.close();
  });
});
