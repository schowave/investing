import { describe, expect, it } from "vitest";
import { Database } from "../../data/db.ts";
import { START_WATCHLIST } from "../../data/seed.ts";
import { stockpileFilter, stockpileNeighbours } from "./filter.ts";

function withScreening(): { db: Database; ids: string[] } {
  const db = new Database(":memory:");
  for (const stock of START_WATCHLIST) db.addStockIfMissing(stock);
  const ids = START_WATCHLIST.slice(0, 3).map((stock) => stock.id);
  db.saveScreening(
    ids.map((stockId, index) => ({
      stockId,
      date: "2026-11-18",
      priceDate: "2026-11-18",
      price: 10,
      payoutLevel: 1,
      growth: 0.05,
      riskScore: 0.1,
      innerReturn: 0.12 - index * 0.02,
      implausible: false,
    })),
  );
  return { db, ids };
}

describe("Filter des Datenvorrats", () => {
  it("liest nur bekannte Werte aus den Suchparametern", () => {
    expect(stockpileFilter({ q: " ko ", risiko: "0.2", rendite: "9", bewertung: "opus", alle: "1" }, "rueckflussrendite")).toEqual({
      query: "ko",
      region: "",
      assessed: "opus",
      filter: {
        query: "ko",
        region: undefined,
        maxRisk: 0.2,
        maxReturn: undefined,
        includeImplausible: true,
        assessed: "opus",
        outsideWatchlist: undefined,
      },
    });
    expect(stockpileFilter({}, "rueckflussrendite").filter.query).toBeUndefined();
    expect(stockpileFilter({ neu: "1" }, "dividendenrendite").filter.outsideWatchlist).toBe("dividendenrendite");
  });

  it("findet Vorgänger und Nachfolger in derselben Liste", () => {
    const { db, ids } = withScreening();
    expect(stockpileNeighbours(db, "/vorrat", ids[1]!)).toMatchObject({ previous: { id: ids[0] }, following: { id: ids[2] } });
    expect(stockpileNeighbours(db, "/vorrat?seite=1", ids[0]!).previous).toBeUndefined();
    expect(stockpileNeighbours(db, "/vorrat?luecke=kein-kurs", ids[1]!)).toEqual({});
    expect(stockpileNeighbours(db, "/portfolio/2", ids[1]!)).toEqual({});
    expect(stockpileNeighbours(db, "/vorrat", "GIBTSNICHT")).toEqual({});
  });

  it("blättert bei einer anderen Strategie in deren Liste", () => {
    const { db, ids } = withScreening();
    // Umgekehrte Reihenfolge wie in der Liste der Rückflussrendite.
    db.saveStrategyScreening(
      "dividendenrendite",
      "2026-11-18",
      ids.map((stockId, index) => ({ stockId, metric: 0.02 + index * 0.01, doubtful: null })),
    );
    expect(stockpileNeighbours(db, "/vorrat?strategie=dividendenrendite", ids[2]!)).toEqual({
      previous: undefined,
      following: expect.objectContaining({ id: ids[1] }),
    });
    expect(stockpileNeighbours(db, "/vorrat?strategie=dividendenrendite", ids[1]!)).toMatchObject({
      previous: { id: ids[2] },
      following: { id: ids[0] },
    });
    expect(stockpileNeighbours(db, "/vorrat?strategie=rueckflussrendite", ids[1]!)).toMatchObject({
      previous: { id: ids[0] },
      following: { id: ids[2] },
    });
    db.close();
  });
});
