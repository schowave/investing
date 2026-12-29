import { describe, expect, it } from "vitest";
import { Database } from "../data/db.ts";
import { stock } from "../test/fixtures.ts";
import { summarize } from "./history.ts";
import { loadHistory, stateOf } from "./historyLoad.ts";

const rows = (shares: number, valueEur: number) => ({ rows: [{ id: "A.US", shares, valueEur }] });

describe("loadHistory", () => {
  it("verbindet Tagesstände, heutigen Stand und Rückrechnung in Euro mit Splits und Dividenden", () => {
    const db = new Database(":memory:");
    db.addStockIfMissing({ ...stock, id: "A.US", priceCurrency: "USD" });
    db.saveFxRates("2026-09-30", { USD: 1.25 });
    db.saveFxRates("2026-10-30", { USD: 1 });
    // Im Oktober 2:1 geteilt: der Septemberkurs 180 entspricht 90.
    db.saveSplits("A.US", [{ date: "2026-10-15", ratio: 2 }]);
    db.saveMonthlyPrices("A.US", [
      { date: "2026-09-01", close: 180, adjustedClose: 90 },
      { date: "2026-10-01", close: 100, adjustedClose: 100 },
    ]);
    db.saveDividends("A.US", [{ date: "2026-11-20", value: 2, currency: "USD", period: "Quarterly" }]);
    const id = db.createPortfolio("Depot", "fokussiert");
    db.savePortfolioSnapshot(id, "2026-11-19", 1000, rows(10, 1000));
    db.savePortfolioSnapshot(id, "2026-11-21", 999, rows(10, 999));
    const { points, benchmark } = loadHistory(db, db.portfolio(id)!, { date: "2026-11-21", totalEur: 1100, details: rows(10, 1100) });
    expect(points.map((p) => [p.date, Math.round(p.valueEur), p.real])).toEqual([
      // 100 × 90/100 / 1,25 = 72 je Stück.
      ["2026-09-30", 720, false],
      ["2026-10-31", 1000, false],
      ["2026-11-19", 1000, true],
      ["2026-11-21", 1100, true],
    ]);
    expect(summarize(points, "2026-11-01")).toMatchObject({ dividendsEur: 20, gainEur: 120 });
    expect(benchmark).toEqual({ symbol: "SPYI.DE", points: [] });
  });

  it("rechnet Dividenden in Pence und ohne Währungsangabe in Euro um", () => {
    const db = new Database(":memory:");
    db.addStockIfMissing({ ...stock, id: "A.US", priceCurrency: "GBP", priceDivisor: 100 });
    db.saveFxRates("2026-11-18", { GBP: 0.8 });
    db.saveDividends("A.US", [
      { date: "2026-11-20", value: 40, currency: "GBX", period: "" },
      { date: "2026-11-21", value: 0.8, currency: "", period: "" },
    ]);
    const id = db.createPortfolio("Depot", "fokussiert");
    db.savePortfolioSnapshot(id, "2026-11-19", 1000, rows(10, 1000));
    const { points } = loadHistory(db, db.portfolio(id)!, { date: "2026-11-21", totalEur: 1000, details: rows(10, 1000) });
    // 10 × 0,40 £ / 0,8 und 10 × 0,80 £ / 0,8.
    expect(summarize(points, "2026-11-19")).toMatchObject({ dividendsEur: 15 });
  });

  it("rechnet nach einem leeren ersten Stand zurück und gibt Splits zwischen den Ständen weiter", () => {
    const db = new Database(":memory:");
    db.addStockIfMissing({ ...stock, id: "A.US" });
    // Oktober vor dem 2:1-Split vom 20.11.: 180 entspricht 90 heute; der November ist schon geteilt.
    db.saveMonthlyPrices("A.US", [
      { date: "2026-10-01", close: 180, adjustedClose: 90 },
      { date: "2026-11-02", close: 100, adjustedClose: 100 },
    ]);
    db.saveSplits("A.US", [{ date: "2026-11-20", ratio: 2 }]);
    const id = db.createPortfolio("Depot", "fokussiert");
    db.savePortfolioSnapshot(id, "2026-11-18", 0, { rows: [] });
    db.savePortfolioSnapshot(id, "2026-11-19", 1000, rows(10, 1000));
    const { points } = loadHistory(db, db.portfolio(id)!, { date: "2026-11-21", totalEur: 1000, details: rows(20, 1000) });
    expect(points.map((p) => [p.date, Math.round(p.valueEur), p.real])).toEqual([
      ["2026-10-31", 900, false],
      ["2026-11-19", 1000, true],
      ["2026-11-21", 1000, true],
    ]);
    expect(summarize(points, "2026-11-19")).toMatchObject({ gainEur: 0, flowsEur: 0 });
  });

  it("rechnet ein Musterportfolio erst ab seinem Start", () => {
    const db = new Database(":memory:");
    db.addStockIfMissing({ ...stock, id: "A.US" });
    db.saveMonthlyPrices("A.US", [{ date: "2026-09-01", close: 90, adjustedClose: 90 }]);
    const id = db.createPortfolio("Muster", "fokussiert", "muster", {}, undefined, 1000, "2026-11-19");
    const { points } = loadHistory(db, db.portfolio(id)!, { date: "2026-11-19", totalEur: 1000, details: rows(10, 1000) });
    expect(points.map((p) => p.date)).toEqual(["2026-11-19"]);
  });

  it("liest Stände ohne Zeilen nur mit dem Gesamtwert und Käufe eines Musterportfolios aus sharesAfter", () => {
    expect(stateOf("2026-11-19", 5, "kaputt")).toMatchObject({ totalEur: 5, before: new Map(), priceEur: new Map() });
    expect(stateOf("2026-11-19", 5, { rows: [], sharesAfter: { "A.US": 3 } }).after).toEqual(new Map([["A.US", 3]]));
  });
});
