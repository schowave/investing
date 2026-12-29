import { describe, expect, it } from "vitest";
import { Database } from "../data/db.ts";
import { stock } from "../test/fixtures.ts";
import { dividendHint, dividendHints, dividendOutlook, expectedPayments } from "./dividends.ts";

const TODAY = "2026-12-29";
const pay = (date: string, value: number, currency = "EUR", period = "") => ({ date, value, currency, period });
const hint = (payments: Parameters<typeof dividendHint>[0], today = TODAY, loadedOn = today) =>
  dividendHint(payments, { priceCurrency: "EUR", loadedOn, today });

const quarterly = [
  pay("2025-03-10", 1),
  pay("2025-06-10", 1),
  pay("2025-09-10", 1),
  pay("2025-12-10", 1),
  pay("2026-03-10", 1),
  pay("2026-06-10", 1),
  pay("2026-09-10", 1),
];

describe("dividendHint", () => {
  it("meldet eine Kürzung gegenüber derselben Zahlung im Vorjahr, auch eine angekündigte", () => {
    expect(hint([...quarterly, pay("2026-12-10", 0.6)])).toEqual({
      kind: "gekürzt",
      date: "2026-12-10",
      before: 1,
      after: 0.6,
      currency: "EUR",
    });
    expect(hint([...quarterly, pay("2026-12-10", 1), pay("2027-03-10", 0.5)])).toMatchObject({ kind: "gekürzt", date: "2027-03-10" });
  });

  it("vergleicht Zwischen- mit Zwischen- und Schlussdividende mit Schlussdividende", () => {
    const uk = [pay("2025-05-20", 90, "GBX"), pay("2025-10-20", 30, "GBX"), pay("2026-05-20", 95, "GBX"), pay("2026-10-20", 31, "GBX")];
    expect(hint(uk)).toBeNull();
    expect(hint([...uk.slice(0, 3), pay("2026-10-20", 20, "GBX")])).toMatchObject({ before: 0.3, after: 0.2, currency: "GBP" });
  });

  it("schweigt bei Rundung, nach vier Monaten und wenn öfter und dafür kleiner gezahlt wird", () => {
    expect(hint([...quarterly, pay("2026-12-10", 0.96)])).toBeNull();
    expect(hint([...quarterly, pay("2026-12-10", 0.6)], "2027-04-20", "2027-01-01")).toBeNull();
    const halves = [pay("2024-12-10", 2), pay("2025-06-10", 2), pay("2025-12-10", 2)];
    expect(hint([...halves, pay("2026-03-10", 1), pay("2026-06-10", 1), pay("2026-09-10", 1), pay("2026-12-10", 1)])).toBeNull();
  });

  it("meldet eine ausgebliebene Zahlung erst nach 45 Tagen und nur, wenn seither geladen wurde", () => {
    const annual = [pay("2024-05-15", 2), pay("2025-05-15", 2)];
    expect(hint(annual, "2026-06-20")).toBeNull();
    expect(hint(annual, "2026-07-10")).toEqual({
      kind: "ausgeblieben",
      date: "2026-05-15",
      noticed: "2026-06-29",
      before: 2,
      currency: "EUR",
    });
    expect(hint(annual, "2026-07-10", "2026-06-20")).toBeNull();
    // Nach einem halben Jahr ist es bekannt.
    expect(hint(annual, "2026-12-29")).toBeNull();
  });

  it("zählt eine Sonderzahlung am erwarteten Tag nicht als ausgeblieben und meldet ohne Zahlungen nichts", () => {
    expect(hint([...quarterly.slice(0, 6), pay("2026-09-10", 80, "EUR", "Special")], "2026-11-29")).toBeNull();
    expect(hint([])).toBeNull();
  });
});

describe("expectedPayments", () => {
  it("nimmt Angekündigtes, wie es ist, und wiederholt sonst das letzte Jahr", () => {
    const result = expectedPayments([...quarterly, pay("2026-12-10", 1), pay("2027-03-12", 1.1)], "EUR", TODAY);
    expect(result.map((p) => [p.date, p.value, p.announced])).toEqual([
      ["2027-03-12", 1.1, true],
      ["2027-06-10", 1, false],
      ["2027-09-10", 1, false],
      ["2027-12-10", 1, false],
    ]);
  });

  it("schreibt nach einer Kürzung nur den gekürzten Anteil fort und lässt Sonderdividenden weg", () => {
    const result = expectedPayments([...quarterly, pay("2026-11-02", 50), pay("2026-12-10", 0.5)], "EUR", TODAY);
    expect(result.map((p) => p.value)).toEqual([0.5, 0.5, 0.5, 0.5]);
    expect(expectedPayments([], "EUR", TODAY)).toEqual([]);
  });

  it("kürzt nicht noch einmal, was schon gekürzt kam, und nicht nach einem Wechsel auf häufigere Zahlung", () => {
    const cut = [...quarterly.slice(0, 6), pay("2026-09-10", 0.5), pay("2026-12-10", 0.5)];
    expect(expectedPayments(cut, "EUR", TODAY).map((p) => p.value)).toEqual([0.5, 0.5, 0.5, 0.5]);
    const switched = [pay("2024-12-10", 2), pay("2025-06-10", 2), pay("2025-12-10", 2)];
    const quarters = ["2026-03-10", "2026-06-10", "2026-09-10", "2026-12-10"].map((date) => pay(date, 1));
    expect(expectedPayments([...switched, ...quarters], "EUR", TODAY).map((p) => p.value)).toEqual([1, 1, 1, 1]);
  });

  it("erwartet nichts, wenn es nur Sonderdividenden gibt", () => {
    expect(expectedPayments([pay("2026-06-01", 5, "USD", "Special")], "USD", TODAY)).toEqual([]);
  });

  it("verdrängt bei monatlichen Zahlern mit einer Ankündigung nur eine Schätzung", () => {
    const monthly = Array.from({ length: 12 }, (_, i) => pay(`2026-${String(i + 1).padStart(2, "0")}-15`, 0.1));
    const result = expectedPayments([...monthly, pay("2027-01-14", 0.1)], "EUR", TODAY);
    expect(result).toHaveLength(12);
    expect(result.filter((p) => p.announced)).toHaveLength(1);
  });
});

describe("Bestand", () => {
  it("rechnet Dividenden in Euro um und nennt Titel, die in der Summe fehlen", () => {
    const db = new Database(":memory:");
    for (const id of ["A.US", "B.US", "C.US"]) db.addStockIfMissing({ ...stock, id, priceCurrency: "USD" });
    db.saveFxRates("2026-12-28", { USD: 1.25 });
    db.saveDividends("A.US", [pay("2025-12-10", 5, "USD"), pay("2026-12-10", 2.5, "USD")]);
    db.saveDividends("B.US", [pay("2026-12-10", 1, "XXX")]);
    const outlook = dividendOutlook(
      db,
      new Map([
        ["A.US", 10],
        ["B.US", 1],
        ["C.US", 1],
      ]),
      TODAY,
    );
    expect(outlook.totalEur).toBeCloseTo(20);
    expect(outlook.missing).toEqual(["B.US", "C.US"]);
    expect([...dividendHints(db, ["A.US", "C.US"], TODAY)]).toEqual([["A.US", expect.objectContaining({ kind: "gekürzt", after: 2.5 })]]);
  });
});
