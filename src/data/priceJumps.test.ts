import { describe, expect, it } from "vitest";
import { priceJumps } from "./priceJumps.ts";

const closes = (...pairs: [string, number][]) => pairs.map(([date, close]) => ({ date, close }));

describe("Kurssprünge ohne Split", () => {
  it("meldet Sprünge über das 2,5-Fache und unter das 0,4-Fache, jüngster zuerst", () => {
    const series = closes(["2026-11-02", 0.32], ["2026-11-03", 999999.9999], ["2026-11-04", 0.32], ["2026-11-05", 0.33]);
    expect(priceJumps(series, [], "2026-11-01").map((j) => [j.date, j.factor > 1])).toEqual([
      ["2026-11-04", false],
      ["2026-11-03", true],
    ]);
  });

  it("lässt Sprünge neben einem Split, kleinere Bewegungen und ältere Tage aus", () => {
    const split = closes(["2026-11-18", 776], ["2026-11-19", 6041]);
    expect(priceJumps(split, [{ date: "2026-11-20" }], "2026-11-01")).toEqual([]);
    expect(priceJumps(split, [{ date: "2026-12-20" }], "2026-11-01")).toHaveLength(1);
    expect(priceJumps(closes(["2026-11-18", 100], ["2026-11-19", 240], ["2026-11-20", 100]), [], "2026-11-01")).toEqual([]);
    expect(priceJumps(split, [], "2026-11-20")).toEqual([]);
  });
});

describe("Sprünge der letzten 30 Tage aus der Datenbank", () => {
  it("liest Kurse und Splits des Titels", async () => {
    const { Database } = await import("./db.ts");
    const { stock } = await import("../test/fixtures.ts");
    const { recentPriceJumps } = await import("./priceJumps.ts");
    const db = new Database(":memory:");
    db.addStockIfMissing({ ...stock, id: "A.US" });
    db.saveRawCloses("A.US", closes(["2026-10-01", 1], ["2026-12-10", 10], ["2026-12-11", 50]));
    expect(recentPriceJumps(db, "A.US", "2026-12-21").map((j) => j.date)).toEqual(["2026-12-11"]);
  });
});
