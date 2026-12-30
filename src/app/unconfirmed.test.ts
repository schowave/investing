import { describe, expect, it } from "vitest";
import { confirmData } from "../data/dataStatus.ts";
import { Database } from "../data/db.ts";
import { stock } from "../test/fixtures.ts";
import { blockedFrom, nextToConfirm } from "./unconfirmed.ts";

const TODAY = "2026-12-20";

function setup() {
  const db = new Database(":memory:");
  const user = db.signIn("anna@example.org", true).id;
  for (const id of ["A.DE", "B.DE", "C.DE"]) {
    db.addStockIfMissing({ ...stock, id, name: id, priceCurrency: "EUR", reportingCurrency: "EUR", priceDivisor: 1 });
    db.saveManualPrice(id, TODAY, 50);
    db.saveDividends(id, [{ date: "2026-12-01", value: 2, currency: "EUR", period: "" }]);
    db.setWatched("dividendenrendite", id, true, user);
  }
  const depot = (source: "hand" | "muster") => {
    const id = db.createPortfolio(source, "top10", source, {}, "dividendenrendite", undefined, undefined, user);
    db.setCash(id, 50_000);
    return id;
  };
  return { db, user, depot };
}

describe("Gesperrte Titel nacheinander bestätigen", () => {
  it("nimmt die Liste des Portfolios oder aller eigenen, Musterportfolios nicht", () => {
    const { db, user, depot } = setup();
    const id = depot("hand");
    const model = depot("muster");
    expect(blockedFrom(db, `/portfolio/${id}`, user, TODAY)?.sort()).toEqual(["A.DE", "B.DE", "C.DE"]);
    expect(blockedFrom(db, "/portfolio", user, TODAY)).toHaveLength(3);
    expect(blockedFrom(db, `/portfolio/${model}`, user, TODAY)).toEqual([]);
    expect(blockedFrom(db, `/portfolio/${id}`, user + 1, TODAY)).toEqual([]);
    expect(blockedFrom(db, "/vorrat", user, TODAY)).toBeNull();
  });

  it("geht die Liste reihum durch und lässt aus, was sich nicht bestätigen lässt", () => {
    const { db } = setup();
    const ids = ["A.DE", "B.DE", "C.DE"];
    const next = (from: string) => nextToConfirm(db, ids, from, TODAY);
    expect(next("A.DE")).toBe("B.DE");
    expect(next("C.DE")).toBe("A.DE");
    expect(next("FREMD.DE")).toBe("A.DE");
    confirmData(db, db.stock("B.DE")!, TODAY);
    expect(next("A.DE")).toBe("C.DE");
    confirmData(db, db.stock("C.DE")!, TODAY);
    expect(next("A.DE")).toBeNull();
    expect(nextToConfirm(db, ["FEHLT"], "A.DE", TODAY)).toBeNull();
  });
});
