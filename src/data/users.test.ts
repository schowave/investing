import { describe, expect, it } from "vitest";
import { stock } from "../test/fixtures.ts";
import { Database, FIRST_USER_ID } from "./db.ts";

describe("Nutzer (ADR 0003)", () => {
  it("gibt die Daten aus der Zeit vor den Nutzern dem ersten Verwalter, der sich anmeldet", () => {
    const db = new Database(":memory:");
    db.addStockIfMissing({ ...stock, id: "A.US", watched: true });
    const depot = db.createPortfolio("Depot", "fokussiert");
    expect(db.user(FIRST_USER_ID)).toMatchObject({ email: null });

    // Wer kein Verwalter ist, übernimmt nichts.
    const stefan = db.signIn("Stefan@Example.org", false, "2026-12-21T10:00:00.000Z");
    expect(stefan).toMatchObject({ email: "stefan@example.org", name: "stefan" });
    expect(stefan.id).not.toBe(FIRST_USER_ID);
    expect(db.portfolios(stefan.id)).toEqual([]);
    expect(db.watchlistIds("rueckflussrendite", stefan.id)).toEqual(new Set());

    const david = db.signIn("david@example.org", true, "2026-12-21T10:01:00.000Z");
    expect(david).toMatchObject({ id: FIRST_USER_ID, email: "david@example.org", name: "david" });
    expect(db.portfolios(david.id).map((p) => p.id)).toEqual([depot]);
    expect(db.watchlistIds("rueckflussrendite", david.id)).toEqual(new Set(["A.US"]));
    // Ein zweiter Verwalter bekommt einen eigenen Nutzer.
    expect(db.signIn("zweite@example.org", true).id).not.toBe(FIRST_USER_ID);
    db.close();
  });

  it("zählt einen Besuch höchstens alle fünf Minuten", () => {
    const db = new Database(":memory:");
    db.signIn("a@example.org", false, "2026-12-21T10:00:00.000Z");
    expect(db.signIn("a@example.org", false, "2026-12-21T10:04:00.000Z").lastSeenAt).toBe("2026-12-21T10:00:00.000Z");
    expect(db.signIn("A@example.org", false, "2026-12-21T10:06:00.000Z").lastSeenAt).toBe("2026-12-21T10:06:00.000Z");
    expect(db.users()).toHaveLength(2);
    db.close();
  });

  it("trennt Watchlists, Portfolios, Bestand und Depots je Nutzer und löscht sie mit dem Nutzer", () => {
    const db = new Database(":memory:");
    db.addStockIfMissing({ ...stock, id: "A.US", watched: false });
    db.addStockIfMissing({ ...stock, id: "B.US", watched: false });
    const other = db.signIn("b@example.org", false).id;
    db.setWatched("rueckflussrendite", "A.US", true);
    db.setWatched("rueckflussrendite", "B.US", true, other);
    const mine = db.createPortfolio("Meins", "fokussiert");
    const theirs = db.createPortfolio("Seins", "fokussiert", "hand", {}, undefined, 0, null, other);
    db.setHolding(mine, "A.US", 1);
    db.setHolding(theirs, "B.US", 2);
    db.rememberComdirectDepots([{ id: "D1", displayId: "111" }], "2026-12-21", other);

    expect(db.watchlistIds("rueckflussrendite", FIRST_USER_ID)).toEqual(new Set(["A.US"]));
    expect(db.watchlistIds("rueckflussrendite")).toEqual(new Set(["A.US", "B.US"]));
    expect(db.stocks({ watchlist: "rueckflussrendite", user: other }).map((s) => s.id)).toEqual(["B.US"]);
    expect(db.heldStockIds(other)).toEqual(new Set(["B.US"]));
    expect(db.heldStockIds()).toEqual(new Set(["A.US", "B.US"]));
    expect(db.heldOutsideWatchlist("dividendenrendite", other).map(({ stock: s, portfolios }) => [s.id, portfolios])).toEqual([
      ["B.US", ["Seins"]],
    ]);
    expect(db.comdirectDepots(FIRST_USER_ID)).toEqual([]);
    expect(db.comdirectDepots(other)).toEqual([{ id: "D1", displayId: "111" }]);
    expect(db.searchStocks("US", 1, other).map((h) => h.stock.id)).toEqual(["B.US"]);
    expect(db.users().map((u) => [u.id, u.portfolios, u.watched])).toEqual([
      [FIRST_USER_ID, 1, 1],
      [other, 1, 1],
    ]);

    db.logUserView(other, FIRST_USER_ID, "2026-12-21T11:00:00.000Z");
    expect(db.userViews(other)).toEqual([{ at: "2026-12-21T11:00:00.000Z", viewer: "Erster Nutzer" }]);
    db.renameUser(other, "Stefan");
    expect(db.user(other)?.name).toBe("Stefan");

    db.deleteUser(other);
    expect(db.user(other)).toBeNull();
    expect(db.portfolio(theirs)).toBeNull();
    expect(db.holdings(theirs).size).toBe(0);
    expect(db.watchlistIds("rueckflussrendite")).toEqual(new Set(["A.US"]));
    expect(db.comdirectDepots(other)).toEqual([]);
    expect(db.userViews(other)).toEqual([]);
    expect(db.portfolio(mine)).not.toBeNull();
    db.close();
  });
});
