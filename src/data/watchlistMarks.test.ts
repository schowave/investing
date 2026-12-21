import { describe, expect, it } from "vitest";
import { stock } from "../test/fixtures.ts";
import { Database, FIRST_USER_ID } from "./db.ts";

const screened = (stockId: string) => ({
  stockId,
  date: "2026-12-20",
  priceDate: "2026-12-20",
  price: 10,
  payoutLevel: 1,
  growth: 0.05,
  riskScore: 0.1,
  innerReturn: 0.1,
  implausible: false,
});

describe("Watchlist und Bestand", () => {
  it("nennt gehaltene Titel außerhalb der Watchlist mit ihren Portfolios", () => {
    const db = new Database(":memory:");
    db.addStockIfMissing({ ...stock, id: "A.US", name: "Alpha", watched: false });
    db.addStockIfMissing({ ...stock, id: "B.US", name: "Beta", watched: true });
    db.addStockIfMissing({ ...stock, id: "C.US", name: "Gamma", watched: false });
    const depot = db.createPortfolio("Depot", "fokussiert");
    const wiki = db.createPortfolio("Wikifolio", "fokussiert");
    db.setHolding(depot, "A.US", 5);
    db.setHolding(wiki, "A.US", 2);
    db.setHolding(depot, "B.US", 3);
    db.setHolding(depot, "C.US", 0);

    expect(db.heldOutsideWatchlist("rueckflussrendite", FIRST_USER_ID).map(({ stock, portfolios }) => [stock.id, portfolios])).toEqual([
      ["A.US", ["Depot", "Wikifolio"]],
    ]);
    db.setWatched("rueckflussrendite", "A.US", true);
    expect(db.heldOutsideWatchlist("rueckflussrendite", FIRST_USER_ID)).toEqual([]);
    // Jede Strategie hat ihre eigene Watchlist.
    expect(db.heldOutsideWatchlist("dividendenrendite", FIRST_USER_ID).map(({ stock }) => stock.id)).toEqual(["A.US"]);
    db.close();
  });

  it("filtert den Datenvorrat auf Titel außerhalb der Watchlist", () => {
    const db = new Database(":memory:");
    db.addStockIfMissing({ ...stock, id: "A.US", watched: true });
    db.addStockIfMissing({ ...stock, id: "B.US", watched: false });
    db.saveScreening([screened("A.US"), screened("B.US")]);

    expect(db.countScreening({})).toBe(2);
    expect(db.screening({ outsideWatchlist: "rueckflussrendite" }, 10).map((r) => r.stock.id)).toEqual(["B.US"]);
    expect(db.countScreening({ outsideWatchlist: "rueckflussrendite" })).toBe(1);
    db.setWatched("dividendenrendite", "A.US", false);
    expect(db.countScreening({ outsideWatchlist: "dividendenrendite" })).toBe(2);
    db.setWatched("dividendenrendite", "A.US", true);

    db.saveStrategyScreening("dividendenrendite", "2026-12-20", [
      { stockId: "A.US", metric: 0.05, doubtful: null },
      { stockId: "B.US", metric: 0.04, doubtful: null },
    ]);
    expect(db.strategyScreening("dividendenrendite", { outsideWatchlist: "dividendenrendite" }, 10).map((r) => r.stock.id)).toEqual([
      "B.US",
    ]);
    db.close();
  });
});
