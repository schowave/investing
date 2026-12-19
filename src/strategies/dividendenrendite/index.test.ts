import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Database } from "../../data/db.ts";
import { stock } from "../../test/fixtures.ts";
import { loadPortfolio } from "../../valuation/portfolioRun.ts";
import { keyedValues, markdownTables, parseValue } from "../../valuation/strategyDocument.ts";
import { strategyRanking } from "../ranking.ts";
import { DIVIDENDENRENDITE, dividendYield, PROFILE_TOP10, RULES, trailingDividends } from "./index.ts";

const TODAY = "2026-12-07";
const pay = (date: string, value: number, currency = "EUR", period = "") => ({ date, value, currency, period });

describe("dividendYield", () => {
  const payments = [pay("2025-11-30", 9), pay("2026-03-01", 1), pay("2026-09-01", 1.5), pay("2026-10-01", 7, "USD")];

  it("teilt die Dividenden der letzten zwölf Monate in Kurswährung durch den Kurs", () => {
    expect(trailingDividends(payments, "EUR", TODAY)).toBe(2.5);
    expect(dividendYield(payments, "EUR", 50, TODAY)).toEqual({ yield: 0.05, doubtful: null });
  });

  it("ergibt keine Rendite ohne Kurs oder ohne Zahlung in Kurswährung und 0 ohne Zahlung im letzten Jahr", () => {
    expect(dividendYield(payments, "EUR", null, TODAY).yield).toBeNull();
    expect(dividendYield(payments, "GBP", 50, TODAY).yield).toBeNull();
    expect(dividendYield([pay("2020-01-01", 1)], "EUR", 50, TODAY).yield).toBe(0);
    expect(dividendYield([], "EUR", 50, TODAY).yield).toBe(0);
  });

  it("rechnet Zahlungen in Cent oder Pence in die Hauptwährung um", () => {
    expect(dividendYield([pay("2026-06-01", 250, "ZAC")], "ZAR", 50, TODAY).yield).toBeCloseTo(0.05);
  });
});

describe("Sonderdividenden und Obergrenze (Dokument 2.3)", () => {
  const quarterly = [pay("2024-03-01", 1), pay("2024-06-01", 1), pay("2024-09-01", 1), pay("2024-12-01", 1), pay("2025-03-01", 1)];

  it("lässt Zahlungen weg, die die Datenquelle als Sonderzahlung führt", () => {
    const payments = [pay("2026-03-01", 1), pay("2026-06-01", 4, "EUR", "Special"), pay("2026-07-01", 2, "EUR", "Supplemental  Divide")];
    expect(trailingDividends(payments, "EUR", TODAY)).toBe(1);
  });

  it("lässt eine Zahlung über dem Dreifachen des Medians der drei Jahre davor weg, eine knapp darunter nicht", () => {
    expect(trailingDividends([...quarterly, pay("2026-06-01", 3.01)], "EUR", TODAY)).toBe(0);
    expect(trailingDividends([...quarterly, pay("2026-06-01", 3)], "EUR", TODAY)).toBe(3);
  });

  it("zählt jede Zahlung, solange weniger als drei Zahlungen davor liegen", () => {
    expect(trailingDividends([pay("2025-03-01", 1), pay("2025-06-01", 1), pay("2026-06-01", 10)], "EUR", TODAY)).toBe(10);
  });

  it("schaut nur drei Jahre zurück", () => {
    const old = [pay("2022-03-01", 1), pay("2022-06-01", 1), pay("2022-09-01", 1)];
    expect(trailingDividends([...old, pay("2026-06-01", 10)], "EUR", TODAY)).toBe(10);
  });

  it("hält eine Rendite über 15 % für zweifelhaft", () => {
    expect(dividendYield([pay("2026-06-01", 7.5)], "EUR", 50, TODAY)).toEqual({ yield: 0.15, doubtful: null });
    const result = dividendYield([pay("2026-06-01", 8)], "EUR", 50, TODAY);
    expect(result.yield).toBeNull();
    expect(result.doubtful).toContain("16,0 %");
  });
});

describe("Dokument und Code stimmen überein", () => {
  const markdown = readFileSync(join(import.meta.dirname, "../../../docs", DIVIDENDENRENDITE.document), "utf8");

  it("Werte der Tabelle 2.3", () => {
    const table = markdownTables(markdown).find((t) => t.section.startsWith("2.3"));
    expect(table, "Tabelle in 2.3 fehlt").toBeDefined();
    const values = new Map([...keyedValues(table!)].map(([key, text]) => [key, parseValue(text).value]));
    expect(Object.fromEntries(values)).toEqual({
      "sonderzahlung.faktor": RULES.specialFactor,
      "sonderzahlung.zeitraum": RULES.specialLookbackYears,
      "sonderzahlung.mindestzahlungen": RULES.specialMinPayments,
      "rendite.obergrenze": RULES.maxYield,
      "profil.positionen": Math.round(1 / PROFILE_TOP10.baseLimit),
      "profil.gewicht": PROFILE_TOP10.baseLimit,
    });
  });
});

/** Zwölf Titel mit Kurs 100 und steigender Dividende; NULL zahlt seit Jahren nichts mehr, SONDER hat eine Sonderdividende. */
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
  db.addStockIfMissing({ ...stock, id: "SONDER.XETRA", name: "Sonderfall" });
  db.saveRawCloses("SONDER.XETRA", [{ date: "2026-12-04", close: 100 }]);
  db.saveDividends("SONDER.XETRA", [pay("2026-06-01", 30)]);
  return db;
}

describe("Höchste Dividendenrendite", () => {
  it("reiht nach Dividendenrendite und nimmt die zehn besten zu je 10 %; Zweifelhaftes kommt ans Ende", () => {
    const rows = strategyRanking(prepared(), DIVIDENDENRENDITE, TODAY);
    expect(rows.map((r) => r.stock.id).slice(0, 2)).toEqual(["D12.XETRA", "D11.XETRA"]);
    expect(rows[0]!.score.metric).toBeCloseTo(0.12);
    expect(rows.find((r) => r.stock.id === "SONDER.XETRA")).toMatchObject({ targetWeight: 0, score: { metric: null } });
    expect(rows.at(-1)!.score.metric).toBeNull();
    const chosen = rows.filter((r) => r.targetWeight > 0);
    expect(chosen.map((r) => r.stock.id)).toEqual(rows.slice(0, 10).map((r) => r.stock.id));
    for (const row of chosen) expect(row.targetWeight).toBeCloseTo(PROFILE_TOP10.baseLimit);
  });

  it("hält nie geladene Dividenden für unbekannt, nicht für „zahlt keine“", () => {
    const db = prepared();
    db.addStockIfMissing({ ...stock, id: "NEU.XETRA", name: "Neu" });
    db.saveRawCloses("NEU.XETRA", [{ date: "2026-12-04", close: 100 }]);
    expect(DIVIDENDENRENDITE.score(db, db.stock("NEU.XETRA")!, TODAY).metric).toBeNull();
    expect(DIVIDENDENRENDITE.score(db, db.stock("NULL.XETRA")!, TODAY).metric).toBe(0);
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
