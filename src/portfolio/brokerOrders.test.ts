import { describe, expect, it } from "vitest";
import { Database, type OrderEntry } from "../data/db.ts";
import { stock } from "../test/fixtures.ts";
import {
  type OrderCheck,
  type OrderRow,
  orderProblem,
  proposedLimit,
  proposedShares,
  settleOrder,
  validUntil,
  waitingOrders,
} from "./brokerOrders.ts";

const buy: OrderRow = { id: "A.DE", action: "kaufen", changeEur: 2500, shares: 0, targetWeight: 0.1, priceEur: 50 };
const sell: OrderRow = { id: "C.DE", action: "verkaufen", changeEur: -5000, shares: 100, targetWeight: 0, priceEur: 50 };
const ok: OrderCheck = { isin: "DE0000000001", tradable: null, open: false, priceDate: "2026-12-29", today: "2026-12-30" };

describe("Orders bei wikifolio: Vorschlag (Spezifikation 6.4)", () => {
  it("legt das Limit 1 % über den Kurs beim Kauf und darunter beim Verkauf, unter 1 € auf vier Stellen", () => {
    expect(proposedLimit(50, "kaufen")).toBe(50.5);
    expect(proposedLimit(50, "verkaufen")).toBe(49.5);
    expect(proposedLimit(0.5, "kaufen")).toBe(0.505);
  });

  it("rundet die Stückzahl ab, verkauft auf 0 alle Stücke und nie mehr als gehalten", () => {
    expect(proposedShares({ ...buy, changeEur: 2549 })).toBe(50);
    expect(proposedShares(sell)).toBe(100);
    expect(proposedShares({ ...sell, shares: 12.5 })).toBe(12.5);
    expect(proposedShares({ ...sell, targetWeight: 0.05, changeEur: -2520 })).toBe(50);
    expect(proposedShares({ ...sell, targetWeight: 0.05, changeEur: -9000 })).toBe(100);
    expect(proposedShares({ ...buy, changeEur: 40 })).toBeNull();
    expect(proposedShares({ ...buy, priceEur: null })).toBeNull();
    expect(proposedShares({ ...sell, shares: 0 })).toBeNull();
  });

  it("lässt eine Order fünf Tage gelten", () => {
    expect(validUntil("2026-12-30")).toBe("2027-01-04");
  });
});

describe("Orders bei wikifolio: Prüfung vor dem Senden", () => {
  const wish = (shares: number, limitEur: number) => ({ stockId: "A.DE", shares, limitEur });

  it("lässt den Vorschlag durch", () => {
    expect(orderProblem(wish(50, 50.5), buy, ok)).toBeNull();
    expect(orderProblem(wish(100, 49.5), sell, ok)).toBeNull();
    expect(orderProblem(wish(12.5, 49.5), { ...sell, shares: 12.5 }, ok)).toBeNull();
    expect(orderProblem(wish(50, 50.5), buy, { ...ok, tradable: new Set(["A.DE"]) })).toBeNull();
    // Gehaltenes gilt als handelbar, auch außerhalb des Anlageuniversums: aufstocken und verkaufen.
    expect(orderProblem(wish(50, 50.5), { ...buy, shares: 10 }, { ...ok, tradable: new Set() })).toBeNull();
    expect(orderProblem(wish(100, 49.5), sell, { ...ok, tradable: new Set() })).toBeNull();
  });

  it("lehnt ab, was nicht mehr vorgeschlagen ist, schon wartet oder wikifolio nicht kennt", () => {
    expect(orderProblem(wish(50, 50.5), undefined, ok)).toMatch("gibt es nicht mehr");
    // Ein Kurs von vor einer Woche geht noch (Feiertage), ein älterer oder einer ohne Tag nicht.
    expect(orderProblem(wish(50, 50.5), buy, { ...ok, priceDate: "2026-12-23" })).toBeNull();
    expect(orderProblem(wish(50, 50.5), buy, { ...ok, priceDate: "2026-12-22" })).toMatch("älter als 7 Tage");
    expect(orderProblem(wish(50, 50.5), buy, { ...ok, priceDate: null })).toMatch("älter als 7 Tage");
    expect(orderProblem(wish(50, 50.5), { ...buy, action: "halten" }, ok)).toMatch("gibt es nicht mehr");
    expect(orderProblem(wish(50, 50.5), buy, { ...ok, open: true })).toMatch("schon eine Order");
    expect(orderProblem(wish(50, 50.5), buy, { ...ok, isin: null })).toMatch("ISIN fehlt");
    expect(orderProblem(wish(50, 50.5), buy, { ...ok, tradable: new Set() })).toMatch("Anlageuniversum");
    expect(orderProblem(wish(50, 50.5), { ...buy, priceEur: null }, ok)).toMatch("Ohne Kurs");
  });

  it("lehnt Tippfehler ab: Bruchstücke, zu viele Stücke, ein fernes Limit, einen zu großen Kauf", () => {
    expect(orderProblem(wish(0, 50.5), buy, ok)).toMatch("ganze Zahl");
    expect(orderProblem(wish(10.5, 50.5), buy, ok)).toMatch("ganze Zahl");
    expect(orderProblem(wish(101, 49.5), sell, ok)).toMatch("Mehr Stücke");
    expect(orderProblem(wish(50, 0), buy, ok)).toMatch("über 0");
    expect(orderProblem(wish(50, 56), buy, ok)).toMatch("10 % vom letzten Kurs");
    expect(orderProblem(wish(50, 5.05), buy, ok)).toMatch("10 % vom letzten Kurs");
    expect(orderProblem(wish(60, 50.5), buy, ok)).toMatch("größer als der Vorschlag");
  });
});

describe("Orders bei wikifolio: was aus ihnen wird", () => {
  function setup() {
    const db = new Database(":memory:");
    db.addStockIfMissing({ ...stock, id: "A.DE" });
    const id = db.createPortfolio("Wiki", "fokussiert");
    db.addOrder(id, {
      stockId: "A.DE",
      at: "2026-12-30T08:00:00Z",
      action: "kaufen",
      status: "aufgegeben",
      proposedEur: 2500,
      shares: 50,
      priceEur: null,
      feeEur: null,
      note: "",
      metric: 0.1,
      rank: 1,
      strategy: "s",
      strategyVersion: "1",
      undo: null,
      limitEur: 50.5,
      validUntil: "2027-01-04",
      brokerOrderId: "o-1",
    });
    const entry = (): OrderEntry => db.orders(id)[0]!;
    return { db, id, entry };
  }
  const state = (status: string, executionPrice: number | null = null) => ({ orderId: "o-1", status, shares: 50, executionPrice });

  it("merkt sich den Zustand, solange die Order wartet", () => {
    const { db, id, entry } = setup();
    expect(waitingOrders(db.orders(id))).toHaveLength(1);
    settleOrder(db, id, entry(), state("Active"));
    expect(entry()).toMatchObject({ status: "aufgegeben", brokerStatus: "Active", priceEur: null });
    settleOrder(db, id, entry(), state("Active"));
    expect(waitingOrders(db.orders(id))).toHaveLength(1);
  });

  it("hält die Ausführung mit ihrem Kurs fest", () => {
    const { db, id, entry } = setup();
    settleOrder(db, id, entry(), state("Executed", 50.2));
    expect(entry()).toMatchObject({ status: "ausgeführt", shares: 50, priceEur: 50.2, brokerStatus: "Executed" });
    expect(waitingOrders(db.orders(id))).toEqual([]);
  });

  it("nimmt ohne gemeldeten Kurs das Limit und lässt eine gelöschte oder abgelaufene Order verfallen", () => {
    const first = setup();
    settleOrder(first.db, first.id, first.entry(), state("Executed"));
    expect(first.entry().priceEur).toBe(50.5);
    const second = setup();
    settleOrder(second.db, second.id, second.entry(), state("Obsolete"));
    expect(second.entry()).toMatchObject({ status: "verfallen", brokerStatus: "Obsolete" });
  });
});
