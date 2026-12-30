import { describe, expect, it } from "vitest";
import { Database } from "../data/db.ts";
import { PROFILE_FOCUSED } from "../strategies/rueckflussrendite/calc/index.ts";
import { RUECKFLUSSRENDITE } from "../strategies/rueckflussrendite/index.ts";
import type { PortfolioItem } from "./portfolioView.ts";
import { buildPortfolioView } from "./portfolioView.ts";

const item = (id: string, change: Partial<PortfolioItem> = {}): PortfolioItem => ({
  id,
  sector: "Chemie",
  region: "Europa",
  innerReturn: 0.1,
  riskScore: 0.2,
  complete: true,
  shares: 0,
  priceEur: 10,
  ...change,
});

describe("buildPortfolioView", () => {
  it("stellt Ist und Ziel gegenüber und schlägt Käufe und Verkäufe in Euro vor", () => {
    const view = buildPortfolioView(
      PROFILE_FOCUSED,
      5000,
      [
        item("GUT", { innerReturn: 0.12 }),
        item("HALTEN", { shares: 300, innerReturn: 0.1 }),
        // Unter der Untergrenze des Profils (ohne geladene Anleiherendite 3 %).
        item("SCHWACH", { shares: 200, innerReturn: 0.02 }),
        item("OFFEN", { complete: false }),
      ],
      RUECKFLUSSRENDITE,
    );
    expect(view.totalEur).toBe(10000);
    expect(view.cashWeight).toBe(0.5);

    const row = (id: string) => view.rows.find((r) => r.id === id)!;
    // Limit 15 % · (1 − 0,2) = 12 %
    expect(row("GUT")).toMatchObject({ action: "kaufen", heldWeight: 0, reason: null });
    expect(row("GUT").targetWeight).toBeCloseTo(0.12);
    expect(row("GUT").changeEur).toBeCloseTo(1200);
    // Die gehaltene Position liegt mit 30 % über dem Limit und wird nicht gekürzt.
    expect(row("HALTEN")).toMatchObject({ action: "halten", change: 0 });
    expect(row("HALTEN").targetWeight).toBeCloseTo(0.3);
    expect(row("SCHWACH")).toMatchObject({ action: "verkaufen", targetWeight: 0, reason: "bringt weniger als die Anleihe" });
    expect(row("SCHWACH").changeEur).toBeCloseTo(-2000);
    expect(view.rows.some((r) => r.id === "OFFEN")).toBe(false);
    expect(view.targetCashWeight).toBeCloseTo(0.58);
    expect(view.sectors).toEqual([{ name: "Chemie", held: 0.5, target: expect.closeTo(0.42) }]);
  });

  it("verkauft einen Teil, wenn ein besserer Titel vorgeht und der Rest nicht für das ganze Gewicht reicht (Strategie 7.2)", () => {
    const view = buildPortfolioView(
      { ...PROFILE_FOCUSED, baseLimit: 0.6 },
      0,
      [item("NEU", { innerReturn: 0.2, riskScore: 0 }), item("ALT", { shares: 1000, innerReturn: 0.1, riskScore: 0 })],
      RUECKFLUSSRENDITE,
    );
    const row = (id: string) => view.rows.find((r) => r.id === id)!;
    expect(row("NEU").changeEur).toBeCloseTo(6000);
    expect(row("ALT")).toMatchObject({ action: "verkaufen", reason: expect.stringMatching(/höherer Rendite gehen vor/) });
    expect(row("ALT").targetWeight).toBeCloseTo(0.4);
    expect(row("ALT").changeEur).toBeCloseTo(-6000);
  });

  it("schlägt für einen gehaltenen, unvollständig bewerteten Titel keinen Verkauf vor", () => {
    const view = buildPortfolioView(PROFILE_FOCUSED, 1000, [item("OFFEN", { shares: 100, complete: false })], RUECKFLUSSRENDITE);
    expect(view.rows[0]).toMatchObject({ action: "bewerten", change: 0, changeEur: 0, reason: "Bewertung unvollständig" });
  });

  it("lässt einen gehaltenen Titel mit zweifelhaften Zahlen stehen und kauft keinen neuen (Strategie 7.1, 7.4)", () => {
    const view = buildPortfolioView(
      PROFILE_FOCUSED,
      8000,
      [
        item("GEHALTEN", { shares: 100, innerReturn: 0.9, doubtful: true }),
        item("SCHLECHT", { shares: 100, innerReturn: 0.01, doubtful: true }),
        item("NEU", { innerReturn: 0.9, doubtful: true }),
      ],
      RUECKFLUSSRENDITE,
    );
    // Weder aufstocken noch verkaufen, auch wenn die (unbrauchbare) Rendite dafür spräche.
    for (const id of ["GEHALTEN", "SCHLECHT"])
      expect(view.rows.find((r) => r.id === id)).toMatchObject({ action: "prüfen", change: 0, changeEur: 0, reason: "Zahlen zweifelhaft" });
    expect(view.rows.some((r) => r.id === "NEU")).toBe(false);
    expect(view.targetCashWeight).toBeCloseTo(0.8);
    expect(view.sectors).toEqual([{ name: "Chemie", held: expect.closeTo(0.2), target: expect.closeTo(0.2) }]);
  });

  it("verkauft einen zweifelhaften Titel, den schon der Risikowert ausschließt oder dem die Strategie keine Kennzahl gibt", () => {
    const view = buildPortfolioView(
      PROFILE_FOCUSED,
      1000,
      [item("RISKANT", { shares: 100, riskScore: 0.8, doubtful: true }), item("OHNE", { shares: 100, innerReturn: null, doubtful: true })],
      RUECKFLUSSRENDITE,
    );
    expect(view.rows.map((r) => r.action)).toEqual(["verkaufen", "verkaufen"]);
  });

  it("schlägt neben stehenden Positionen nicht mehr Käufe vor, als Geld da ist", () => {
    const many = Array.from({ length: 15 }, (_, i) => item(`K${i}`, { innerReturn: 0.1 + i / 100 }));
    const view = buildPortfolioView(
      PROFILE_FOCUSED,
      60_000,
      [item("OFFEN", { shares: 2000, complete: false }), item("ZWEIFEL", { shares: 2000, doubtful: true }), ...many],
      RUECKFLUSSRENDITE,
    );
    expect(view.rows.reduce((sum, r) => sum + r.changeEur, 0)).toBeLessThanOrEqual(60_000 + 1e-6);
    expect(view.targetCashWeight).toBeCloseTo(0);
  });

  it("zählt sonstige Anlagen zum Gesamtwert und verteilt im Ziel nur den Rest", () => {
    const view = buildPortfolioView(PROFILE_FOCUSED, 1000, [item("GUT", { shares: 100 })], RUECKFLUSSRENDITE, 2000);
    expect(view.totalEur).toBe(4000);
    expect(view.otherWeight).toBe(0.5);
    expect(view.rows[0]!.heldWeight).toBe(0.25);
    // Ziel: 25 % bleiben in der Aktie, 50 % sind sonstige Anlagen, 25 % bleiben bar.
    expect(view.targetCashWeight).toBeCloseTo(0.25);
  });

  it("schlägt mit sonstigen Anlagen nicht mehr Käufe vor, als Geld da ist", () => {
    // 40 % sonstige Anlagen, 60.000 € bar, viele Kandidaten: Vorher wollte das Ziel 100.000 € in Aktien.
    const many = Array.from({ length: 15 }, (_, i) =>
      item(`K${i}`, { sector: `Branche ${i}`, region: `Region ${i}`, innerReturn: 0.1 + i / 100 }),
    );
    const view = buildPortfolioView(PROFILE_FOCUSED, 60_000, many, RUECKFLUSSRENDITE, 40_000);
    const buys = view.rows.reduce((sum, r) => sum + r.changeEur, 0);
    expect(buys).toBeLessThanOrEqual(60_000 + 1e-6);
    expect(view.rows.reduce((sum, r) => sum + r.targetWeight, 0) + view.otherWeight + view.targetCashWeight).toBeCloseTo(1);
  });

  it("nennt gehaltene Titel ohne Kurs und rechnet sie nicht in die Summe", () => {
    const view = buildPortfolioView(PROFILE_FOCUSED, 1000, [item("OHNE", { shares: 10, priceEur: null })], RUECKFLUSSRENDITE);
    expect(view.totalEur).toBe(1000);
    expect(view.unpriced).toEqual(["OHNE"]);
    expect(view.rows[0]!.valueEur).toBeNull();
  });

  it("schlägt für einen gehaltenen Titel ohne Kurs weder Kauf noch Verkauf vor", () => {
    // Ohne Kurs ist sein Gewicht 0; vorher stand „kaufen“ über das volle Ziel.
    const view = buildPortfolioView(PROFILE_FOCUSED, 10_000, [item("OHNE", { shares: 100, priceEur: null })], RUECKFLUSSRENDITE);
    expect(view.rows[0]).toMatchObject({ id: "OHNE", action: "halten", change: 0, changeEur: 0 });
  });

  it("mittelt die innere Rendite des Bestands und des Ziels nach Gewicht, ohne Bargeld", () => {
    const view = buildPortfolioView(
      PROFILE_FOCUSED,
      5000,
      [
        item("A", { shares: 300, innerReturn: 0.15 }),
        item("B", { shares: 100, innerReturn: 0.07 }),
        item("OHNE", { shares: 100, innerReturn: null }),
        // Zahlen passen nicht zum Kurs: Die Rendite ist nicht belastbar.
        item("ZWEIFEL", { shares: 100, innerReturn: 0.9, doubtful: true }),
      ],
      RUECKFLUSSRENDITE,
    );
    // 3000 Euro zu 15 % und 1000 Euro zu 7 %.
    expect(view.heldReturn).toBeCloseTo(0.13);
    expect(view.heldWithoutReturn).toEqual(["OHNE", "ZWEIFEL"]);
    // Ziel: A bleibt bei 30 %, B wird auf das Limit von 12 % aufgestockt.
    expect(view.targetReturn).toBeCloseTo((0.3 * 0.15 + 0.12 * 0.07) / 0.42);
    expect(buildPortfolioView(PROFILE_FOCUSED, 1000, [], RUECKFLUSSRENDITE).heldReturn).toBeNull();
  });

  it("übergeht Kandidaten, die das Portfolio nicht kaufen kann, und rückt den nächsten nach (Strategie 7.1)", () => {
    const view = buildPortfolioView(
      PROFILE_FOCUSED,
      10000,
      [
        item("BESTER", { innerReturn: 0.2, tradable: false }),
        item("ZWEITER", { innerReturn: 0.15 }),
        // Gehalten zählt als handelbar: Was im Portfolio liegt, lässt sich verkaufen.
        item("GEHALTEN", { innerReturn: 0.12, shares: 10, tradable: false }),
        // Kein Kandidat: taucht nicht als übergangen auf.
        item("SCHWACH", { innerReturn: 0.01, tradable: false }),
      ],
      RUECKFLUSSRENDITE,
    );
    const ids = view.rows.filter((r) => r.targetWeight > 0).map((r) => r.id);
    expect(ids).toContain("ZWEITER");
    expect(ids).toContain("GEHALTEN");
    expect(ids).not.toContain("BESTER");
    expect(view.untradable).toEqual(["BESTER"]);
  });

  it("zeigt bei leerem Portfolio nur Zielgewichte", () => {
    const view = buildPortfolioView(PROFILE_FOCUSED, 0, [item("GUT")], RUECKFLUSSRENDITE);
    expect(view.rows[0]).toMatchObject({ action: "kaufen", changeEur: 0 });
    expect(view.rows[0]!.targetWeight).toBeCloseTo(0.12);
  });
});

describe("Datenbank: Portfolios, Suche, Handkurs", () => {
  it("führt Portfolios mit Positionen und findet Aktien im Vorrat", () => {
    const db = new Database(":memory:");
    const base = {
      sector: "Tabak",
      region: "Europa",
      country: "GB",
      reportingCurrency: "GBP",
      priceCurrency: "GBP",
      priceDivisor: 100,
      foundedYear: null,
      isFinancial: false,
    };
    db.addStockIfMissing({ ...base, id: "IMB.LSE", name: "Imperial Brands", watched: true });
    db.addStockIfMissing({ ...base, id: "BATS.LSE", name: "British American Tobacco", watched: false });

    expect(db.searchStocks("tobacco", 10).map((h) => h.stock.id)).toEqual(["BATS.LSE"]);
    expect(db.searchStocks("lse", 10).map((h) => h.stock.id)).toEqual(["IMB.LSE", "BATS.LSE"]);
    expect(db.searchStocks("100%", 10)).toEqual([]);
    db.setIsin("BATS.LSE", "GB0002875804");
    expect(db.searchStocks("gb00028", 10).map((h) => h.stock.id)).toEqual(["BATS.LSE"]);
    db.setWatched("rueckflussrendite", "BATS.LSE", true);
    expect(db.stocks()).toHaveLength(2);

    // Positionen ohne Aktie: dieselbe Kennung aus zwei Lagerstellen zusammengezählt, ohne Wert bleibt der bekannte.
    const depot = db.createPortfolio("Bank", "global", "comdirect");
    db.replaceHoldings(depot, {
      cashEur: 0,
      otherEur: 0,
      shares: new Map(),
      unmatched: [
        { isin: "IE00B4L5Y983", name: "ETF", quantity: 2, valueEur: 200 },
        { isin: "IE00B4L5Y983", name: "ETF", quantity: 3, valueEur: 300 },
        { isin: "WKN 123456", name: "Anleihe", quantity: 1000, valueEur: null },
        { isin: "WKN 123456", name: "Anleihe", quantity: 1000, valueEur: 990 },
      ],
    });
    expect(db.unmatchedPositions(depot)).toEqual([
      { isin: "IE00B4L5Y983", name: "ETF", quantity: 5, valueEur: 500 },
      { isin: "WKN 123456", name: "Anleihe", quantity: 2000, valueEur: 990 },
    ]);
    db.replaceHoldings(depot, { cashEur: 0, otherEur: 0, shares: new Map() });
    expect(db.unmatchedPositions(depot)).toEqual([]);
    db.deletePortfolio(depot);

    db.saveManualPrice("IMB.LSE", "2026-11-19", 28.5);
    expect(db.latestPrice("IMB.LSE")).toEqual({ date: "2026-11-19", close: 28.5 });

    const id = db.createPortfolio("Depot", "global");
    db.setCash(id, 2500);
    db.setHolding(id, "IMB.LSE", 100);
    db.setHolding(id, "BATS.LSE", 50);
    db.setHolding(id, "BATS.LSE", 0);
    db.setOtherAssets(id, 800);
    expect(db.portfolio(id)).toEqual({
      id,
      userId: 1,
      name: "Depot",
      strategy: "rueckflussrendite",
      profile: "global",
      source: "hand",
      cashEur: 2500,
      otherEur: 800,
      comdirectDepotId: null,
      wikifolio: null,
      syncedAt: null,
      confirmedAt: null,
      autoCandidates: 0,
      selection: "watchlist",
      startEur: null,
      startedOn: null,
    });
    expect([...db.holdings(id)]).toEqual([["IMB.LSE", 100]]);
    db.deletePortfolio(id);
    expect(db.portfolios()).toEqual([]);
    expect(db.holdings(id).size).toBe(0);
    db.close();
  });
});
