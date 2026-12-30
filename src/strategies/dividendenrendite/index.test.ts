import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Database } from "../../data/db.ts";
import { loadPortfolio } from "../../portfolio/portfolioRun.ts";
import { confirmAll, stock } from "../../test/fixtures.ts";
import { keyedValues, markdownTables, parseValue } from "../document.ts";
import { strategyRanking } from "../ranking.ts";
import { DIVIDENDENRENDITE, dividendDerivation, dividendYield, explainYield, PROFILE_TOP10, RULES, trailingDividends } from "./index.ts";

const TODAY = "2026-12-07";
const pay = (date: string, value: number, currency = "EUR", period = "") => ({ date, value, currency, period });

describe("dividendYield", () => {
  it("ergibt 0, nicht „unbekannt“, wenn die letzte Zahlung länger als ein Jahr zurückliegt", () => {
    expect(dividendYield([pay("2020-01-01", 1)], "EUR", 50, TODAY).yield).toBe(0);
  });

  it("rechnet Zahlungen in Cent oder Pence in die Hauptwährung um", () => {
    expect(dividendYield([pay("2026-06-01", 250, "ZAC")], "ZAR", 50, TODAY).yield).toBeCloseTo(0.05);
  });
});

describe("Sonderdividenden und Obergrenze (Dokument 2.3)", () => {
  const quarterly = [pay("2024-03-01", 1), pay("2024-06-01", 1), pay("2024-09-01", 1), pay("2024-12-01", 1), pay("2025-03-01", 1)];

  it("erkennt auch die Schreibweise „Supplemental Divide“ der Datenquelle als Sonderzahlung", () => {
    const payments = [pay("2026-03-01", 1), pay("2026-07-01", 2, "EUR", "Supplemental  Divide")];
    expect(trailingDividends(payments, "EUR", TODAY)).toBe(1);
  });

  it("lässt schon eine Zahlung knapp über dem Dreifachen des Medians weg", () => {
    expect(trailingDividends([...quarterly, pay("2026-06-01", 3.01)], "EUR", TODAY)).toBe(0);
  });

  it("schaut genau drei Jahre zurück: Eine Zahlung am Jahrestag zählt für den Median, eine vom Tag davor nicht", () => {
    const within = [pay("2023-06-01", 1), pay("2023-09-01", 1), pay("2023-12-01", 1)];
    expect(trailingDividends([...within, pay("2026-06-01", 10)], "EUR", TODAY)).toBe(0);
    const before = [pay("2023-05-31", 1), pay("2023-09-01", 1), pay("2023-12-01", 1)];
    expect(trailingDividends([...before, pay("2026-06-01", 10)], "EUR", TODAY)).toBe(10);
  });

  it("zählt eine Zahlung von genau dem Dreifachen des Medians, auch wenn die Rechnung in Gleitkomma knapp darunter liegt", () => {
    const steady = [pay("2025-03-01", 0.7), pay("2025-06-01", 0.7), pay("2025-09-01", 0.7), pay("2025-12-01", 0.7)];
    expect(trailingDividends([...steady, pay("2026-06-01", 2.1)], "EUR", TODAY)).toBeCloseTo(2.1 + 0.7 + 0.7, 9);
  });

  it("nennt bei einer zweifelhaften Rendite den Wert in der Begründung", () => {
    const result = dividendYield([pay("2026-06-01", 8)], "EUR", 50, TODAY);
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
      "zeitraum.toleranz": RULES.windowToleranceDays,
      "profil.positionen": PROFILE_TOP10.maxPositions,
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

  it("rechnet einen Titel je Tag nur einmal, wenn ein Zwischenspeicher mitkommt", () => {
    const db = prepared();
    const cache = new Map();
    const first = DIVIDENDENRENDITE.score(db, db.stock("D12.XETRA")!, TODAY, cache);
    db.dividends = () => {
      throw new Error("nicht noch einmal laden");
    };
    expect(DIVIDENDENRENDITE.score(db, db.stock("D12.XETRA")!, TODAY, cache)).toBe(first);
    expect(() => DIVIDENDENRENDITE.score(db, db.stock("D12.XETRA")!, "2026-12-08", cache)).toThrow("nicht noch einmal");
  });

  it("rechnet ein Portfolio nach seiner Strategie und verkauft, was nicht mehr dazugehört", () => {
    const db = prepared();
    confirmAll(db, TODAY);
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

describe("dividendDerivation", () => {
  const payments = [
    { date: "2025-06-15", value: 1, currency: "USD", period: "Quarterly" },
    { date: "2026-03-15", value: 0.5, currency: "USD", period: "Quarterly" },
    { date: "2026-06-15", value: 0.5, currency: "USD", period: "Quarterly" },
    { date: "2026-07-01", value: 1, currency: "USD", period: "Special" },
    { date: "2026-09-15", value: 0.5, currency: "USD", period: "" },
    { date: "2026-10-01", value: 40, currency: "GBX", period: "" },
    { date: "2026-11-01", value: 12, currency: "USD", period: "" },
  ];
  const history = [
    ...["2024-03-15", "2024-06-15", "2024-09-15", "2024-12-15", "2025-03-15", "2025-09-15", "2025-12-15"].map((date) => ({
      date,
      value: 0.5,
      currency: "USD",
      period: "",
    })),
  ];

  it("nennt jede Zahlung der zwölf Monate mit Grund, neueste zuerst, und summiert wie trailingDividends", () => {
    const all = [...history, ...payments];
    const rows = dividendDerivation(all, "usd", "2026-12-15");
    expect(rows.map((r) => [r.date, r.counted])).toEqual([
      ["2026-11-01", false],
      ["2026-10-01", false],
      ["2026-09-15", true],
      ["2026-07-01", false],
      ["2026-06-15", true],
      ["2026-03-15", true],
      ["2025-12-15", true],
    ]);
    expect(rows[0]!.reason).toMatch(/3-Fache des Medians/);
    expect(rows[1]).toMatchObject({ currency: "GBP", value: 0.4, reason: expect.stringMatching(/in GBP, der Kurs in USD/) });
    expect(rows[3]!.reason).toBe("Sonderzahlung laut Datenquelle („Special“)");
    const counted = rows.filter((r) => r.counted).reduce((s, r) => s + r.value, 0);
    expect(counted).toBeCloseTo(trailingDividends(all, "USD", "2026-12-15"));
  });

  it("erklärt Rendite, Befund und den Kurs zu einer Zielrendite", () => {
    const view = explainYield([...history, ...payments], "USD", 50, "2026-12-14", "2026-12-15");
    expect(view.finding).toBe(
      "Dividendenrendite 4,0 %: 2,00 USD regelmäßige Dividende in zwölf Monaten zum Kurs von 50,00 USD; 3 Zahlungen zählen nicht.",
    );
    expect(view.figures.map((f) => f.value)).toEqual(["4,0 %", "2,00", "50,00"]);
    expect(view.derivation?.rows).toHaveLength(7);
    expect(view.derivation?.note).toContain("nach dem 06.10.2025");
    expect(view.priceFor(0.05)).toBeCloseTo(40);
  });

  it("sagt, warum es keine Rendite gibt", () => {
    expect(explainYield(null, "EUR", 10, null, "2026-12-15").finding).toMatch(/noch nicht geladen/);
    expect(explainYield([], "EUR", null, null, "2026-12-15").finding).toMatch(/Ohne Kurs/);
    expect(explainYield([], "EUR", 10, null, "2026-12-15").finding).toMatch(/Keine regelmäßige Dividende/);
    const tooHigh = [{ date: "2026-06-01", value: 2, currency: "EUR" }];
    expect(explainYield(tooHigh, "EUR", 10, null, "2026-12-15").finding).toMatch(/Obergrenze.*kein Kandidat/);
    const foreign = [{ date: "2026-06-01", value: 2, currency: "USD" }];
    expect(explainYield(foreign, "EUR", 10, null, "2026-12-15").finding).toMatch(/nicht in EUR/);
    expect(explainYield([], "EUR", 10, null, "2026-12-15").priceFor(0.05)).toBeNull();
  });
});
