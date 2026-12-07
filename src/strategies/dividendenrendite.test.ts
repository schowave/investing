import { describe, expect, it } from "vitest";
import { Database } from "../data/db.ts";
import { stock } from "../test/fixtures.ts";
import { loadPortfolio } from "../valuation/portfolioRun.ts";
import { DIVIDENDENRENDITE, dividendYield, PROFILE_TOP10, trailingDividends } from "./dividendenrendite.ts";
import { STRATEGIES, strategyById, strategyOf } from "./index.ts";
import { strategyRanking } from "./ranking.ts";

const TODAY = "2026-12-07";
const pay = (date: string, value: number, currency = "EUR") => ({ date, value, currency, period: "" });

describe("dividendYield", () => {
  const payments = [pay("2025-11-30", 9), pay("2026-03-01", 1), pay("2026-09-01", 1.5), pay("2026-10-01", 7, "USD")];

  it("teilt die Dividenden der letzten zwölf Monate in Kurswährung durch den Kurs", () => {
    expect(trailingDividends(payments, "EUR", TODAY)).toBe(2.5);
    expect(dividendYield(payments, "EUR", 50, TODAY)).toBeCloseTo(0.05);
  });

  it("ergibt null ohne Kurs oder ohne Zahlung in Kurswährung und 0 ohne Zahlung im letzten Jahr", () => {
    expect(dividendYield(payments, "EUR", null, TODAY)).toBeNull();
    expect(dividendYield(payments, "GBP", 50, TODAY)).toBeNull();
    expect(dividendYield([pay("2020-01-01", 1)], "EUR", 50, TODAY)).toBe(0);
  });
});

describe("Verzeichnis der Strategien", () => {
  it("fällt bei unbekannter Strategie oder fremdem Profil auf das erste zurück", () => {
    expect(STRATEGIES[0]!.id).toBe("rueckflussrendite");
    expect(strategyById("erfunden").id).toBe("rueckflussrendite");
    expect(strategyById(undefined).id).toBe("rueckflussrendite");
    expect(strategyOf({ strategy: "dividendenrendite", profile: "global" }).profile.key).toBe("top10");
    expect(strategyOf({ strategy: "rueckflussrendite", profile: "global" }).profile.key).toBe("global");
  });
});

/** Zwölf Titel mit Kurs 100 und steigender Dividende; NULL zahlt seit Jahren nichts mehr. */
function prepared() {
  const db = new Database(":memory:");
  for (let i = 1; i <= 12; i++) {
    const id = `D${String(i).padStart(2, "0")}.XETRA`;
    db.addStockIfMissing({ ...stock, id, name: `Titel ${i}` });
    db.saveRawCloses(id, [{ date: "2026-12-04", close: 100 }]);
    db.saveDividends(id, [pay("2026-06-01", i)]);
  }
  db.addStockIfMissing({ ...stock, id: "NULL.XETRA", name: "Ohne Dividende" });
  db.saveRawCloses("NULL.XETRA", [{ date: "2026-12-04", close: 100 }]);
  db.saveDividends("NULL.XETRA", [pay("2020-06-01", 1)]);
  return db;
}

describe("Höchste Dividendenrendite", () => {
  it("reiht nach Dividendenrendite und nimmt die zehn besten zu je 10 %", () => {
    const rows = strategyRanking(prepared(), DIVIDENDENRENDITE, TODAY);
    expect(rows.map((r) => r.stock.id).slice(0, 2)).toEqual(["D12.XETRA", "D11.XETRA"]);
    expect(rows[0]!.score.metric).toBeCloseTo(0.12);
    expect(rows.at(-1)!.stock.id).toBe("NULL.XETRA");
    const chosen = rows.filter((r) => r.targetWeight > 0);
    expect(chosen.map((r) => r.stock.id)).toEqual(rows.slice(0, 10).map((r) => r.stock.id));
    for (const row of chosen) expect(row.targetWeight).toBeCloseTo(PROFILE_TOP10.baseLimit);
  });

  it("rechnet ein Portfolio nach seiner Strategie und verkauft, was nicht mehr dazugehört", () => {
    const db = prepared();
    const id = db.createPortfolio("Hochzins", "top10", "hand", {}, "dividendenrendite");
    db.setHolding(id, "NULL.XETRA", 10);
    db.setHolding(id, "D01.XETRA", 10);
    const { strategy, profile, view } = loadPortfolio(db, db.portfolio(id)!, TODAY);

    expect(strategy.id).toBe("dividendenrendite");
    expect(profile).toEqual(PROFILE_TOP10);
    const row = (stockId: string) => view.rows.find((r) => r.id === stockId)!;
    expect(row("NULL.XETRA")).toMatchObject({ action: "verkaufen", reason: "zahlt keine Dividende" });
    expect(row("D01.XETRA")).toMatchObject({ action: "verkaufen" });
    expect(row("D12.XETRA")).toMatchObject({ action: "kaufen" });
    expect(view.rows.filter((r) => r.targetWeight > 0)).toHaveLength(10);
  });
});
