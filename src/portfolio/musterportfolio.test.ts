import { describe, expect, it, vi } from "vitest";
import { Database } from "../data/db.ts";
import { DIVIDENDENRENDITE } from "../strategies/dividendenrendite/index.ts";
import { recomputeAll, snapshotPortfolio } from "../sync/recompute.ts";
import { confirmAll, stock } from "../test/fixtures.ts";
import { DEFAULT_START_EUR, proposedTrades } from "./musterportfolio.ts";
import { compareStrategies } from "./portfolioRun.ts";

/** Wie der tägliche Abgleich und das Anlegen: das Musterportfolio setzt die Vorschläge um. */
const FOLLOW = { follow: true };

const TODAY = "2026-12-07";

type Row = Parameters<typeof proposedTrades>[0]["rows"][number];
const row = (over: Partial<Row> & { id: string }): Row => ({
  shares: 0,
  valueEur: 0,
  priceEur: 10,
  heldWeight: 0,
  targetWeight: 0,
  action: null,
  change: 0,
  changeEur: 0,
  reason: null,
  ...over,
});

describe("proposedTrades", () => {
  it("verkauft ganz, kauft aus dem Bargeld und lässt Halten, Bewerten und Titel ohne Kurs stehen", () => {
    const rows = [
      row({ id: "RAUS", shares: 10, valueEur: 100, action: "verkaufen", change: -0.1, changeEur: -99 }),
      row({ id: "REIN", action: "kaufen", change: 0.2, changeEur: 200, targetWeight: 0.2 }),
      row({ id: "BLEIBT", shares: 5, valueEur: 50, action: "halten", targetWeight: 0.05 }),
      row({ id: "PRUEFEN", shares: 3, valueEur: 30, action: "bewerten" }),
      row({ id: "OHNEKURS", priceEur: null, action: "kaufen", change: 0.1, changeEur: 100 }),
    ];
    const result = proposedTrades({ rows }, 150);
    expect(result.trades).toEqual([
      { id: "RAUS", action: "verkaufen", before: 10, after: 0, amountEur: -100 },
      { id: "REIN", action: "kaufen", before: 0, after: 20, amountEur: 200 },
    ]);
    expect(Object.fromEntries(result.shares)).toEqual({ REIN: 20, BLEIBT: 5, PRUEFEN: 3 });
    expect(result.cashEur).toBeCloseTo(50);
  });

  it("verkauft nur den vorgeschlagenen Teil, wenn der Titel im Ziel bleibt", () => {
    const rows = [
      row({ id: "TEIL", shares: 10, valueEur: 100, action: "verkaufen", change: -0.04, changeEur: -40, targetWeight: 0.06 }),
      row({ id: "REIN", action: "kaufen", change: 0.04, changeEur: 40, targetWeight: 0.04 }),
    ];
    const result = proposedTrades({ rows }, 0);
    expect(result.trades).toEqual([
      { id: "TEIL", action: "verkaufen", before: 10, after: 6, amountEur: -40 },
      { id: "REIN", action: "kaufen", before: 0, after: 4, amountEur: 40 },
    ]);
    expect(result.cashEur).toBe(0);
  });

  it("kürzt alle Käufe im selben Verhältnis, wenn das Bargeld nicht reicht", () => {
    const rows = [
      row({ id: "A", action: "kaufen", change: 0.5, changeEur: 600 }),
      row({ id: "B", action: "kaufen", change: 0.5, changeEur: 400 }),
    ];
    const result = proposedTrades({ rows }, 500);
    expect(result.trades.map((t) => t.amountEur)).toEqual([300, 200]);
    expect(result.cashEur).toBe(0);
  });
});

/** Zwölf Titel mit Kurs 100 und steigender Dividende. */
function prepared() {
  const db = new Database(":memory:");
  for (let i = 1; i <= 12; i++) {
    const id = `D${String(i).padStart(2, "0")}.XETRA`;
    db.addStockIfMissing({ ...stock, id, name: `Titel ${i}` });
    db.saveRawCloses(id, [{ date: "2026-12-04", close: 100 }]);
    db.saveDividends(id, [{ date: "2026-06-01", value: i, currency: "EUR", period: "" }]);
  }
  return db;
}

describe("Musterportfolio", () => {
  it("kauft beim ersten Tagesstand das Zielportfolio, hält danach still und zeigt den Start", () => {
    const db = prepared();
    const id = db.createPortfolio("Muster", "top10", "muster", {}, "dividendenrendite", DEFAULT_START_EUR, TODAY);
    const trades = snapshotPortfolio(db, db.portfolio(id)!, TODAY, new Map(), FOLLOW);

    expect(trades).toHaveLength(10);
    expect(trades.every((t) => t.action === "kaufen")).toBe(true);
    const holdings = db.holdings(id);
    expect(holdings.size).toBe(10);
    expect(holdings.get("D12.XETRA")).toBeCloseTo(100);
    expect(holdings.has("D01.XETRA")).toBe(false);
    expect(db.portfolio(id)!.cashEur).toBeCloseTo(0);
    expect(db.portfolio(id)).toMatchObject({ startEur: DEFAULT_START_EUR, startedOn: TODAY });
    const [snapshot] = db.portfolioSnapshots(id, 1);
    expect(snapshot!.details).toMatchObject({
      strategy: "dividendenrendite",
      strategyVersion: DIVIDENDENRENDITE.version,
      profile: "top10",
    });

    // Am nächsten Tag stimmt das Ziel: keine Aufträge.
    expect(snapshotPortfolio(db, db.portfolio(id)!, "2026-12-08", new Map(), FOLLOW)).toEqual([]);
  });

  it("tauscht, wenn ein Titel aus den zehn fällt, und lässt andere Portfolios unberührt", () => {
    const db = prepared();
    const model = db.createPortfolio("Muster", "top10", "muster", {}, "dividendenrendite", 1000, TODAY);
    const own = db.createPortfolio("Eigenes", "top10", "hand", {}, "dividendenrendite", 1000);
    // Ein Neurechnen zwischendurch (Urteil gesetzt, „Neu rechnen“) handelt nicht; erst der tägliche Abgleich.
    recomputeAll(db, TODAY);
    expect(db.holdings(model).size).toBe(0);
    expect(db.portfolioSnapshots(model, 1)[0]!.details).toMatchObject({ trades: [] });
    recomputeAll(db, TODAY, { follow: true });
    expect(db.holdings(model).size).toBe(10);
    expect(db.holdings(own).size).toBe(0);
    expect(db.portfolio(own)!.cashEur).toBe(1000);

    db.saveDividends("D01.XETRA", [{ date: "2026-11-01", value: 10, currency: "EUR", period: "" }]);
    const trades = snapshotPortfolio(db, db.portfolio(model)!, "2026-12-08", new Map(), FOLLOW);
    expect(trades.map((t) => `${t.action} ${t.id}`).sort()).toEqual(["kaufen D01.XETRA", "verkaufen D03.XETRA"]);
    expect(db.holdings(model).has("D03.XETRA")).toBe(false);
  });

  it("rechnet mit dem Bargeld von jetzt, auch wenn das übergebene Portfolio vor einem anderen Lauf gelesen wurde", () => {
    const db = prepared();
    const id = db.createPortfolio("Muster", "top10", "muster", {}, "dividendenrendite", 1000, TODAY);
    // Der nächtliche Abgleich hat die Liste gelesen, dann hat ein anderer Lauf schon gekauft.
    const readBefore = db.portfolio(id)!;
    expect(snapshotPortfolio(db, db.portfolio(id)!, TODAY, new Map(), FOLLOW)).toHaveLength(10);
    const held = db.holdings(id);

    expect(snapshotPortfolio(db, readBefore, TODAY, new Map(), FOLLOW)).toEqual([]);
    expect(db.portfolio(id)!.cashEur).toBeCloseTo(0);
    expect(db.holdings(id)).toEqual(held);
  });
});

describe("Musterportfolio: Splits, Dividenden und mehrere Läufe am Tag", () => {
  it("bucht Splits und Dividenden seit dem Start, auch in Pence, und am selben Tag nicht doppelt", () => {
    const db = prepared();
    db.addStockIfMissing({ ...stock, id: "PENCE.LSE", name: "Pence", priceCurrency: "GBP", priceDivisor: 100 });
    db.saveFxRates("2026-12-04", { GBP: 0.8 });
    const id = db.createPortfolio("Muster", "top10", "muster", {}, "dividendenrendite", 0, TODAY);
    db.setHolding(id, "D12.XETRA", 10);
    db.setHolding(id, "PENCE.LSE", 100);
    db.savePortfolioSnapshot(id, TODAY, 1000, {});
    db.saveSplits("D12.XETRA", [{ date: "2026-12-08", ratio: 2 }]);
    db.saveRawCloses("D12.XETRA", [{ date: "2026-12-08", close: 50 }]);
    db.saveDividends("D12.XETRA", [
      { date: "2026-06-01", value: 12, currency: "EUR", period: "" },
      { date: "2026-12-08", value: 0.5, currency: "EUR", period: "Special" },
    ]);
    db.saveDividends("PENCE.LSE", [{ date: "2026-12-08", value: 40, currency: "GBX", period: "" }]);

    snapshotPortfolio(db, db.portfolio(id)!, "2026-12-08", new Map(), FOLLOW);
    const [snapshot] = db.portfolioSnapshots(id, 1);
    // 20 Aktien nach dem Split × 0,50 € plus 100 × 0,40 £ / 0,8 = 10 € + 50 €.
    expect(snapshot!.details).toMatchObject({ dividendsEur: 60, splits: [{ id: "D12.XETRA", date: "2026-12-08", ratio: 2 }] });
    expect(snapshot!.details).toMatchObject({ cashEur: 60 });

    // Ein zweiter Lauf am selben Tag bucht nichts noch einmal und behält die Aufträge des ersten.
    const before = (snapshot!.details as { trades: unknown[] }).trades;
    snapshotPortfolio(db, db.portfolio(id)!, "2026-12-08", new Map(), FOLLOW);
    const [again] = db.portfolioSnapshots(id, 1);
    expect(again!.details).toMatchObject({ dividendsEur: 60, splits: [{ id: "D12.XETRA", date: "2026-12-08", ratio: 2 }] });
    expect((again!.details as { trades: unknown[] }).trades).toEqual(before);
    expect(db.portfolio(id)!.cashEur).toBeLessThanOrEqual(60);
    expect((again!.details as { booked: string[] }).booked).toEqual(
      expect.arrayContaining(["split:D12.XETRA:2026-12-08", "div:D12.XETRA:2026-12-08", "div:PENCE.LSE:2026-12-08"]),
    );
  });

  it("bucht eine Dividende ohne Währung in der Kurswährung der Aktie, statt sie nie zu buchen", () => {
    const db = prepared();
    db.addStockIfMissing({ ...stock, id: "OHNE.LSE", name: "Ohne Währung", priceCurrency: "GBP", priceDivisor: 100 });
    db.saveFxRates("2026-12-04", { GBP: 0.8 });
    const id = db.createPortfolio("Muster", "top10", "muster", {}, "dividendenrendite", 0, TODAY);
    db.setHolding(id, "OHNE.LSE", 100);
    db.savePortfolioSnapshot(id, TODAY, 1000, {});
    db.saveDividends("OHNE.LSE", [{ date: "2026-12-08", value: 0.4, currency: "", period: "" }]);
    snapshotPortfolio(db, db.portfolio(id)!, "2026-12-08", new Map(), { follow: false });
    // 100 × 0,40 £ / 0,8 = 50 €.
    expect(db.portfolioSnapshots(id, 1)[0]!.details).toMatchObject({ dividendsEur: 50, booked: ["div:OHNE.LSE:2026-12-08"] });
  });

  it("bucht Dividenden und Splits nach, die erst später geladen werden, mit der damals gehaltenen Stückzahl", () => {
    const db = prepared();
    const id = db.createPortfolio("Muster", "top10", "muster", {}, "dividendenrendite", 0, TODAY);
    db.setHolding(id, "D12.XETRA", 10);
    // Tagesstände mit festgehaltenen Stückzahlen: bis zum 09.12. 10 Stück, danach 4 (6 verkauft).
    db.savePortfolioSnapshot(id, TODAY, 1000, { sharesAfter: { "D12.XETRA": 10 }, booked: [] });
    db.savePortfolioSnapshot(id, "2026-12-09", 1000, { sharesAfter: { "D12.XETRA": 4 }, booked: [] });
    db.setHolding(id, "D12.XETRA", 4);
    // Erst am 20.12. kommen Dividende (Ex-Tag 08.12.) und Split (15.12., 1:3) in die Datenbank.
    db.saveDividends("D12.XETRA", [{ date: "2026-12-08", value: 1, currency: "EUR", period: "" }]);
    db.saveSplits("D12.XETRA", [{ date: "2026-12-15", ratio: 3 }]);
    db.saveRawCloses("D12.XETRA", [{ date: "2026-12-15", close: 100 / 3 }]);

    snapshotPortfolio(db, db.portfolio(id)!, "2026-12-20", new Map(), FOLLOW);
    const [snapshot] = db.portfolioSnapshots(id, 1);
    // Dividende je heutiger Aktie: 10 damals gehaltene Stück × 3 (Split danach) × 1 € = 30 €; Split: 4 + 4 × (3 − 1) = 12 Stück.
    expect(snapshot!.details).toMatchObject({ dividendsEur: 30, splits: [{ id: "D12.XETRA", date: "2026-12-15", ratio: 3 }] });
    // Die Zeilen des Tagesstands zeigen den Bestand nach der Buchung, vor dem Handel.
    const rows = (snapshot!.details as { rows: { id: string; shares: number }[] }).rows;
    expect(rows.find((r) => r.id === "D12.XETRA")?.shares).toBeCloseTo(12, 9);

    // Ein späterer Lauf bucht nichts davon noch einmal.
    snapshotPortfolio(db, db.portfolio(id)!, "2026-12-21", new Map(), FOLLOW);
    expect(db.portfolioSnapshots(id, 1)[0]!.details).toMatchObject({ dividendsEur: 0, splits: [] });
  });
});

describe("Musterportfolio: Buchung robust gegen neu geladene Daten und Fehler", () => {
  const muster = (db: Database) => {
    const id = db.createPortfolio("Muster", "top10", "muster", {}, "dividendenrendite", 0, TODAY);
    db.setHolding(id, "D12.XETRA", 10);
    db.savePortfolioSnapshot(id, TODAY, 1000, { sharesAfter: { "D12.XETRA": 10 }, booked: [] });
    return id;
  };
  const dividends = (db: Database, id: number) => db.portfolioSnapshots(id, 1)[0]!.details as { dividendsEur: number };

  it("bucht eine Dividende nicht noch einmal, wenn ein Split ihren Betrag je Aktie neu lädt", () => {
    const db = prepared();
    const id = muster(db);
    db.saveDividends("D12.XETRA", [{ date: "2026-12-08", value: 1, currency: "EUR", period: "" }]);
    snapshotPortfolio(db, db.portfolio(id)!, "2026-12-10", new Map(), FOLLOW);
    expect(dividends(db, id).dividendsEur).toBeCloseTo(10, 9);
    // Split 1:2 am 15.12.; der Abgleich lädt die Dividende je heutiger Aktie neu: 0,50 €.
    db.saveSplits("D12.XETRA", [{ date: "2026-12-15", ratio: 2 }]);
    db.saveRawCloses("D12.XETRA", [{ date: "2026-12-15", close: 50 }]);
    db.saveDividends("D12.XETRA", [{ date: "2026-12-08", value: 0.5, currency: "EUR", period: "" }]);
    snapshotPortfolio(db, db.portfolio(id)!, "2026-12-16", new Map(), FOLLOW);
    // Bis dahin hat das Portfolio D12 verkauft; der Split zählt als gebucht, die Dividende nicht noch einmal.
    const later = db.portfolioSnapshots(id, 1)[0]!.details as { dividendsEur: number; booked: string[] };
    expect(later.dividendsEur).toBe(0);
    expect(later.booked).toEqual(expect.arrayContaining(["div:D12.XETRA:2026-12-08", "split:D12.XETRA:2026-12-15"]));
  });

  it("lässt eine Dividende ohne Wechselkurs ungebucht und bucht sie zum Kurs des Ex-Tags, sobald er vorliegt", () => {
    const db = prepared();
    const id = muster(db);
    db.saveDividends("D12.XETRA", [{ date: "2026-12-08", value: 2, currency: "USD", period: "" }]);
    snapshotPortfolio(db, db.portfolio(id)!, "2026-12-09", new Map(), FOLLOW);
    expect(dividends(db, id).dividendsEur).toBe(0);
    // Kurse: bis zum Ex-Tag 1,0 USD je Euro, danach 2,0; gebucht wird zum Kurs des Ex-Tags.
    db.saveFxRates("2026-12-01", { USD: 1 });
    db.saveFxRates("2026-12-15", { USD: 2 });
    snapshotPortfolio(db, db.portfolio(id)!, "2026-12-16", new Map(), FOLLOW);
    expect(dividends(db, id).dividendsEur).toBeCloseTo(20, 9);
  });

  it("bucht einen Split erst, wenn ein Kurs von seinem Tag vorliegt", () => {
    const db = prepared();
    const id = muster(db);
    db.saveSplits("D12.XETRA", [{ date: "2026-12-08", ratio: 2 }]);
    // Der letzte Kurs (100, vom 04.12.) liegt vor dem Split: doppelt so viele Stück zu diesem Kurs blähten den Wert auf.
    snapshotPortfolio(db, db.portfolio(id)!, "2026-12-08", new Map());
    expect(db.holdings(id).get("D12.XETRA")).toBe(10);
    expect(db.portfolioSnapshots(id, 1)[0]!.details).toMatchObject({ splits: [] });
    db.saveRawCloses("D12.XETRA", [{ date: "2026-12-08", close: 50 }]);
    snapshotPortfolio(db, db.portfolio(id)!, "2026-12-09", new Map());
    expect(db.holdings(id).get("D12.XETRA")).toBe(20);
  });

  it("rechnet einen verspätet geladenen Split vor der Dividende in die damals gehaltene Stückzahl ein", () => {
    const db = prepared();
    const id = muster(db);
    // Tagesstand am 09.12. noch mit 10 Stück: Der Split vom 08.12. (1:2) war da noch nicht geladen.
    db.savePortfolioSnapshot(id, "2026-12-09", 1000, { sharesAfter: { "D12.XETRA": 10 }, booked: [] });
    db.saveSplits("D12.XETRA", [{ date: "2026-12-08", ratio: 2 }]);
    db.saveRawCloses("D12.XETRA", [{ date: "2026-12-08", close: 50 }]);
    db.saveDividends("D12.XETRA", [{ date: "2026-12-10", value: 1, currency: "EUR", period: "" }]);
    snapshotPortfolio(db, db.portfolio(id)!, "2026-12-20", new Map(), FOLLOW);
    // Am 10.12. gehalten: 10 × 2 = 20 Stück, je 1 €; der Bestand wächst um 10 auf 20.
    expect(dividends(db, id).dividendsEur).toBeCloseTo(20, 9);
    const rows = (db.portfolioSnapshots(id, 1)[0]!.details as { rows: { id: string; shares: number }[] }).rows;
    expect(rows.find((r) => r.id === "D12.XETRA")?.shares).toBeCloseTo(20, 9);
  });

  it("nimmt eine Buchung zurück, wenn der Tagesstand danach scheitert, und bucht beim nächsten Lauf genau einmal", () => {
    const db = prepared();
    const id = muster(db);
    db.saveDividends("D12.XETRA", [{ date: "2026-12-08", value: 1, currency: "EUR", period: "" }]);
    const state = () => ({ cash: db.portfolio(id)!.cashEur, shares: Object.fromEntries(db.holdings(id)) });
    const before = state();
    const failing = vi.spyOn(db, "savePortfolioSnapshot").mockImplementationOnce(() => {
      throw new Error("Abbruch");
    });
    expect(() => snapshotPortfolio(db, db.portfolio(id)!, "2026-12-10", new Map(), FOLLOW)).toThrow("Abbruch");
    expect(state()).toEqual(before);
    failing.mockRestore();
    snapshotPortfolio(db, db.portfolio(id)!, "2026-12-10", new Map(), FOLLOW);
    snapshotPortfolio(db, db.portfolio(id)!, "2026-12-11", new Map(), FOLLOW);
    const all = db.portfolioSnapshots(id, 10).map((snap) => (snap.details as { dividendsEur?: number }).dividendsEur ?? 0);
    expect(all.reduce((sum, v) => sum + v, 0)).toBeCloseTo(10, 9);
  });
});

describe("compareStrategies", () => {
  it("rechnet für jedes Paar aus Strategie und Profil das Ziel desselben Bestands", () => {
    const db = prepared();
    confirmAll(db, TODAY);
    const id = db.createPortfolio("Depot", "fokussiert", "hand", {}, "rueckflussrendite", 1000);
    const [result] = compareStrategies(
      db,
      db.portfolio(id)!,
      TODAY,
      [{ strategy: DIVIDENDENRENDITE, profile: DIVIDENDENRENDITE.profiles[0]! }],
      new Map(),
    );
    expect(result).toMatchObject({ positions: 10, trades: 10 });
    expect(result!.turnover).toBeCloseTo(0.5);
    expect(result!.targetCashWeight).toBeCloseTo(0);
    expect(result!.targetMetric).toBeCloseTo((3 + 4 + 5 + 6 + 7 + 8 + 9 + 10 + 11 + 12) / 1000);
  });
});
