import { describe, expect, it } from "vitest";
import { steadyYears, stock } from "../test/fixtures.ts";
import { confirmData, dataStatus } from "./dataStatus.ts";
import { Database } from "./db.ts";

const TODAY = "2026-12-15";
const listing = { marketCap: 4000, providerQuarter: "2026-09-30", lastReport: "2025-12-31" };

function prepared(change: Parameters<typeof steadyYears>[0] = () => {}, shown = listing) {
  const db = new Database(":memory:");
  db.addStockIfMissing(stock);
  db.saveFundamentals(stock.id, steadyYears(change), "eodhd");
  db.saveManualPrice(stock.id, TODAY, 40);
  db.setListing(stock.id, shown, TODAY);
  const status = () => dataStatus(db, db.stock(stock.id)!, TODAY);
  return { db, status, confirm: () => confirmData(db, db.stock(stock.id)!, TODAY, "2026-12-15T10:00:00Z") };
}
const secCheck = (state: "bestätigt" | "widersprüchlich", problems: string[] = []) => ({
  state,
  checkedAt: "2026-12-10T01:00:00Z",
  period: "2025",
  shares: 100,
  dividend: 2,
  note: { problems },
});

describe("dataStatus", () => {
  it("ist ohne zweite Quelle unbestätigt, danach bestätigt, und die Bestätigung lässt sich zurücknehmen", () => {
    const { db, status, confirm } = prepared();
    expect(status()).toMatchObject({ state: "unbestätigt", findings: [], confirmed: null, lapsedOn: null });
    expect(status().basis).toEqual({ fiscalYear: 2025, shares: 100, earningsPerShare: 5.9, dividendPerShare: 2 });
    confirm();
    expect(status()).toMatchObject({ state: "bestätigt", confirmed: { source: "hand", on: "2026-12-15" } });
    db.deleteDataCheck(stock.id, "hand");
    expect(status().state).toBe("unbestätigt");
    db.saveDataCheck(stock.id, "sec", secCheck("bestätigt"));
    expect(status()).toMatchObject({ state: "bestätigt", confirmed: { source: "sec", on: "2026-12-10" } });
  });

  it("hält die Bestätigung bei kleinen Änderungen und nimmt sie bei großen zurück", () => {
    const { db, status, confirm } = prepared();
    confirm();
    const nextYear = (shares: number, dividendPerShare: number) =>
      db.saveFundamentals(stock.id, [{ ...steadyYears()[9]!, fiscalYear: 2026, shares, dividendPerShare }], "eodhd");
    nextYear(95, 2.4);
    expect(status().state).toBe("bestätigt");
    nextYear(100, 5);
    expect(status()).toMatchObject({ state: "unbestätigt", lapsedOn: "2026-12-15" });
    nextYear(100, 0);
    expect(status().state).toBe("unbestätigt");
    nextYear(60, 2);
    expect(status().state).toBe("unbestätigt");
  });

  it("meldet eine Aktienzahl, die nicht zur Notiz passt, auch bei einem Rückflussniveau von Hand, bis jemand sie bestätigt", () => {
    const { db, status, confirm } = prepared(undefined, { ...listing, marketCap: 80_000 });
    db.setManualInput(stock.id, "payoutLevel", 2);
    db.saveDataCheck(stock.id, "sec", secCheck("bestätigt"));
    expect(status()).toMatchObject({ state: "widersprüchlich", findings: [{ key: "aktienzahl" }] });
    confirm();
    expect(status().state).toBe("bestätigt");
    // Noch einmal bestätigen vergisst den hingenommenen Widerspruch nicht.
    confirm();
    expect(status().state).toBe("bestätigt");
  });

  it("vergleicht die Dividende mit den Zahlungen, über Währungen und Pence hinweg", () => {
    const { db, status } = prepared();
    db.saveFxRates("2026-12-14", { GBP: 0.8, USD: 1.2 });
    const paid = (value: number, currency: string) =>
      db.saveDividends(stock.id, [
        { date: "2025-05-15", value, currency, period: "" },
        { date: "2027-05-15", value: 100, currency, period: "" },
      ]);
    paid(160, "GBX"); // 2,00 €
    expect(status().findings).toEqual([]);
    paid(0.24, "USD"); // 0,20 €
    expect(status().findings).toMatchObject([{ key: "dividende", text: expect.stringContaining("10,0-Fache") }]);
    // Gegen den Abschluss zählt, was wirklich gezahlt wurde, auch Sonderdividenden.
    db.saveDividends(stock.id, [
      { date: "2025-05-15", value: 0.2, currency: "EUR", period: "" },
      { date: "2025-06-15", value: 1.8, currency: "EUR", period: "Special" },
    ]);
    expect(status().findings).toEqual([]);
    paid(1, "XXX"); // ohne Wechselkurs kein Vergleich
    expect(status().findings).toEqual([]);
  });

  it("lässt sich einen offenen Split nicht wegbestätigen", () => {
    const { db, status, confirm } = prepared(undefined, { ...listing, providerQuarter: "2026-09-30" });
    db.saveSplits(stock.id, [{ date: "2026-11-20", ratio: 8 }]);
    confirm();
    expect(status()).toMatchObject({ state: "widersprüchlich", findings: [{ key: "split" }] });
    // Ein Quartal nach dem Split mit passender Aktienzahl belegt, dass der Anbieter bereinigt hat.
    db.setListing(stock.id, { ...listing, providerQuarter: "2026-12-31" }, TODAY);
    expect(status().state).toBe("bestätigt");
    db.setListing(stock.id, { ...listing, providerQuarter: "2026-12-31", marketCap: 32_000 }, TODAY);
    expect(status().findings.map((f) => f.key)).toEqual(["split", "aktienzahl"]);
  });

  it("nennt, was die SEC anders führt, nur für die verglichenen Werte", () => {
    const { db, status } = prepared();
    db.saveDataCheck(stock.id, "sec", secCheck("widersprüchlich", ["Gewinn 2025 590 statt 300 Mio. EUR"]));
    expect(status()).toMatchObject({
      state: "widersprüchlich",
      findings: [{ key: "sec", text: "Laut SEC anders: Gewinn 2025 590 statt 300 Mio. EUR." }],
    });
    db.saveFundamentals(stock.id, [{ ...steadyYears()[9]!, dividendPerShare: 2.2 }], "eodhd");
    expect(status()).toMatchObject({ state: "unbestätigt", findings: [] });
  });

  it("kennt einen Titel ohne Abschlüsse und lässt ihn bestätigen", () => {
    const db = new Database(":memory:");
    db.addStockIfMissing(stock);
    expect(dataStatus(db, stock, TODAY)).toMatchObject({ state: "unbestätigt", basis: { fiscalYear: null, shares: null } });
    confirmData(db, stock, TODAY);
    expect(dataStatus(db, stock, TODAY).state).toBe("bestätigt");
  });
});
