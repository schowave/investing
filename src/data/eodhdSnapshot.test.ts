import { describe, expect, it, vi } from "vitest";
import { stock } from "../test/fixtures.ts";
import { Database } from "./db.ts";
import { FUNDAMENTALS_KIND, parseEodhdSnapshot, SNAPSHOT_CACHE_MAX, storedEstimateTrend, storedSnapshot } from "./eodhdSnapshot.ts";

describe("parseEodhdSnapshot", () => {
  it("liest Zahlen aus Text, verwirft Einträge in fremder Form und nimmt die Branche ersatzweise aus GIC", () => {
    const snapshot = parseEodhdSnapshot(
      JSON.stringify({
        General: {
          CIK: 1683695,
          GicIndustry: "Payments",
          FullTimeEmployees: "1200",
          Officers: [{ Name: "A. Boss", Title: "CEO" }, { Name: "" }, "kaputt"],
        },
        Technicals: { "52WeekHigh": "15.95" },
        Highlights: { QuarterlyRevenueGrowthYOY: "" },
        Earnings: {
          History: { a: { date: "2026-09-30", epsActual: "0.32", epsEstimate: 0.22 }, b: { epsActual: 1 } },
          Trend: {
            "2026-12-31": {
              period: "0y",
              earningsEstimateNumberOfAnalysts: "13.0000",
              epsTrendCurrent: "3.99",
              epsTrend30daysAgo: "4.04",
              epsTrend90daysAgo: null,
            },
            kaputt: 5,
          },
        },
        InsiderTransactions: { "0": { date: "2026-03-01", ownerName: " B ", transactionAmount: "10" } },
        AnalystRatings: { Rating: 4.1, TargetPrice: "x" },
      }),
    );
    expect(snapshot).toEqual({
      cik: "1683695",
      week52High: 15.95,
      quarterlyRevenueGrowth: null,
      earnings: [{ date: "2026-09-30", reportDate: null, epsActual: 0.32, epsEstimate: 0.22, surprisePercent: null }],
      company: { industry: "Payments", ipoDate: null, employees: 1200, description: null, officers: ["A. Boss, CEO"] },
      insiderTransactions: [
        { date: "2026-03-01", owner: "B", acquiredDisposed: null, code: null, amount: 10, price: null, heldAfter: null },
      ],
      analystRatings: { rating: 4.1, targetPrice: null },
      estimateTrend: [{ period: "0y", analysts: 13, current: 3.99, daysAgo: { 7: null, 30: 4.04, 60: null, 90: null } }],
      recentProfit: null,
    });
  });

  it("macht aus einer kaputten oder fremden Antwort eine leere Momentaufnahme", () => {
    const empty = parseEodhdSnapshot("kein json");
    expect(empty).toMatchObject({ cik: null, week52High: null, earnings: [], insiderTransactions: [], analystRatings: null });
    expect(parseEodhdSnapshot('"Fehlermeldung"')).toEqual(empty);
    expect(parseEodhdSnapshot(JSON.stringify({ General: "x", Earnings: [], InsiderTransactions: 5 }))).toEqual(empty);
  });

  it("liest die gespeicherte Antwort einer Aktie", () => {
    const db = new Database(":memory:");
    db.addStockIfMissing(stock);
    expect(storedSnapshot(db, stock.id)).toBeNull();
    db.saveRawDocument(stock.id, FUNDAMENTALS_KIND, JSON.stringify({ General: { CIK: "0001" } }));
    expect(storedSnapshot(db, stock.id)?.cik).toBe("0001");
    db.close();
  });

  it("liest dieselbe Antwort nur einmal und einen neuen Abruf wieder", () => {
    vi.useFakeTimers();
    try {
      const db = new Database(":memory:");
      db.addStockIfMissing(stock);
      vi.setSystemTime(new Date("2026-12-01T10:00:00Z"));
      db.saveRawDocument(stock.id, FUNDAMENTALS_KIND, JSON.stringify({ General: { CIK: "0001" } }));
      const read = vi.spyOn(db, "rawDocument");
      const first = storedSnapshot(db, stock.id);
      expect(storedSnapshot(db, stock.id)).toBe(first);
      expect(storedEstimateTrend(db, stock.id)).toEqual({ fetchedOn: "2026-12-01", trend: [], recentProfit: null });
      expect(read).toHaveBeenCalledTimes(1);

      vi.setSystemTime(new Date("2026-12-02T10:00:00Z"));
      db.saveRawDocument(stock.id, FUNDAMENTALS_KIND, JSON.stringify({ General: { CIK: "0002" } }));
      expect(storedSnapshot(db, stock.id)?.cik).toBe("0002");
      expect(storedEstimateTrend(db, stock.id)?.fetchedOn).toBe("2026-12-02");
      expect(read).toHaveBeenCalledTimes(2);
      db.close();
    } finally {
      vi.useRealTimers();
    }
  });

  it("merkt sich nur die zuletzt gelesenen Antworten", () => {
    const db = new Database(":memory:");
    const ids = Array.from({ length: SNAPSHOT_CACHE_MAX + 1 }, (_, i) => `S${i}.US`);
    for (const id of ids) {
      db.addStockIfMissing({ ...stock, id });
      db.saveRawDocument(id, FUNDAMENTALS_KIND, JSON.stringify({ General: { CIK: id } }));
    }
    storedSnapshot(db, ids[0]!);
    for (const id of ids.slice(2)) storedSnapshot(db, id);
    storedSnapshot(db, ids[0]!); // eben noch einmal gelesen: bleibt
    storedSnapshot(db, ids[1]!); // verdrängt den ältesten (S2)
    const read = vi.spyOn(db, "rawDocument");
    expect(storedSnapshot(db, ids[0]!)?.cik).toBe(ids[0]);
    expect(read).toHaveBeenCalledTimes(0);
    expect(storedSnapshot(db, ids[2]!)?.cik).toBe(ids[2]);
    expect(read).toHaveBeenCalledTimes(1);
    db.close();
  });
});

describe("Gewinn der letzten vier Quartale", () => {
  const answer = (quarters: Record<string, unknown>, change: { yearly?: object; highlights?: object } = {}) =>
    parseEodhdSnapshot(
      JSON.stringify({
        Highlights: { RevenueTTM: "1000", ProfitMargin: 0.062, ...change.highlights },
        Financials: {
          Income_Statement: {
            yearly: change.yearly ?? { "2024-12-31": { netIncome: "90" }, "2025-12-31": { netIncome: "100" } },
            quarterly: Object.fromEntries(Object.entries(quarters).map(([date, netIncome]) => [date, { netIncome }])),
          },
        },
        Earnings: { History: { "2026-09-30": { date: "2026-09-30", reportDate: "2026-10-28" } } },
      }),
    ).recentProfit;
  const four = { "2025-09-30": "99", "2025-12-31": "20", "2026-03-31": "15", "2026-06-30": "15", "2026-09-30": 13 };

  it("rechnet ihn als Summe und als Umsatz mal Marge", () => {
    expect(answer(four)).toEqual({
      quarter: "2026-09-30",
      reportedOn: "2026-10-28",
      byQuarters: 63,
      byMargin: 62,
      lastYear: 100,
      lastReport: "2025-12-31",
    });
  });

  it("gibt ihn nur bei vier aufeinanderfolgenden Quartalen nach dem letzten Geschäftsjahr", () => {
    expect(answer({ "2025-03-31": 1, "2025-09-30": 1, "2026-03-31": 1, "2026-09-30": 1 })).toBeNull();
    expect(answer({ ...four, "2026-06-30": null })).toBeNull();
    expect(answer({ "2026-09-30": 1 })).toBeNull();
    expect(answer(four, { yearly: { "2026-09-30": { netIncome: 1 } } })).toBeNull();
    expect(answer(four, { yearly: {} })).toBeNull();
    expect(answer(four, { highlights: { ProfitMargin: null } })).toBeNull();
  });
});
