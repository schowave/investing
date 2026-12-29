import { describe, expect, it } from "vitest";
import { Database } from "../../data/db.ts";
import { START_WATCHLIST } from "../../data/seed.ts";
import { LIMIT, stockpileFilter, stockpileNeighbours } from "./filter.ts";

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

  it("blättert über Seitengrenzen hinweg und nimmt die Seite in die Rückkehradresse", () => {
    const db = new Database(":memory:");
    const ids = Array.from({ length: LIMIT * 2 + 2 }, (_, i) => `T${String(i).padStart(3, "0")}.US`);
    for (const id of ids) db.addStockIfMissing({ ...START_WATCHLIST[0]!, id, name: id });
    db.saveStrategyScreening(
      "dividendenrendite",
      "2026-11-18",
      ids.map((stockId, i) => ({ stockId, metric: 0.5 - i / 1000, doubtful: null })),
    );
    const from = "/vorrat?strategie=dividendenrendite";
    expect(stockpileNeighbours(db, from, ids[LIMIT - 1]!).following).toMatchObject({ id: ids[LIMIT], from: `${from}&seite=2` });
    // Der erste Titel der zweiten Seite ist keine Sackgasse, auch wenn die Adresse noch Seite 1 nennt.
    expect(stockpileNeighbours(db, from, ids[LIMIT]!)).toMatchObject({
      previous: { id: ids[LIMIT - 1], from },
      following: { id: ids[LIMIT + 1], from: `${from}&seite=2` },
    });
    expect(stockpileNeighbours(db, `${from}&seite=2`, ids[LIMIT * 2 + 1]!).following).toBeUndefined();
    db.close();
  });

  it("behält die Stelle, wenn der Titel durch Aufnehmen oder Bewerten aus dem Filter fällt", () => {
    const { db, ids } = withScreening();
    for (const id of ids) db.setWatched("rueckflussrendite", id, false);
    const neighbours = (from: string, id: string) => {
      const { previous, following } = stockpileNeighbours(db, from, id);
      return [previous?.id, following?.id];
    };
    db.setWatched("rueckflussrendite", ids[1]!, true);
    expect(neighbours("/vorrat?neu=1", ids[1]!)).toEqual([ids[0], ids[2]]);
    db.setManualInput(ids[2]!, "growth", 0.02, "");
    expect(neighbours("/vorrat?bewertung=offen", ids[2]!)).toEqual([ids[1], undefined]);
    db.close();
  });

  it("nimmt ohne Strategie in der Adresse die Liste der gezeigten", () => {
    const { db, ids } = withScreening();
    db.saveStrategyScreening(
      "dividendenrendite",
      "2026-11-18",
      ids.map((stockId, index) => ({ stockId, metric: 0.02 + index * 0.01, doubtful: null })),
    );
    expect(stockpileNeighbours(db, "/vorrat", ids[1]!, { shown: "dividendenrendite" }).following?.id).toBe(ids[0]);
    expect(stockpileNeighbours(db, "/vorrat", ids[1]!, { shown: "rueckflussrendite" }).following?.id).toBe(ids[2]);
    db.close();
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
