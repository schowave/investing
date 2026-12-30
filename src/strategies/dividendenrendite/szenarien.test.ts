// Schritte zu den Szenarien der Dividendenrendite (docs/strategien/dividendenrendite/szenarien/). Sie rufen dieselben
// Funktionen wie die Anwendung: `dividendYield` für die Kennzahl, Profil und Zielportfolio wie im Lauf.

import { join } from "node:path";
import { expect } from "vitest";
import { Database } from "../../data/db.ts";
import { loadPortfolio } from "../../portfolio/portfolioRun.ts";
import { type Proposal, proposals, type Stock, type TargetPortfolio, targetPortfolio } from "../../portfolio/target.ts";
import { confirmAll } from "../../test/fixtures.ts";
import { parseDate, parseNumber, parsePercent, portfolioSteps, type Rows, runScenarios } from "../../test/scenarios.ts";
import { profileFor } from "../index.ts";
import { type StrategyRankingRow, strategyRanking } from "../ranking.ts";
import { DIVIDENDENRENDITE, dividendDerivation, dividendYield, explainYield, trailingDividends, type YieldResult } from "./index.ts";

interface Payment {
  date: string;
  value: number;
  currency: string;
  period?: string;
}

const STICHTAG_ZIEL = "2026-12-15";

let world: {
  today: string;
  currency: string;
  price: number | null;
  payments: Payment[];
  result: YieldResult | null;
  stocks: Stock[];
  target: TargetPortfolio | null;
  orders: Proposal[];
  rows: Rows;
  ranking: StrategyRankingRow[];
  db: Database | null;
  holding: { cash: number; shares: Map<string, number> } | null;
  portfolio: ReturnType<typeof loadPortfolio> | null;
  /** Die Daten der Watchlist hat niemand bestätigt; sonst gelten sie als bestätigt. */
  unconfirmed: boolean;
  /** `null`: Dividenden nie geladen (anders als „zahlt keine“). */
  loaded: boolean;
  historical: ReturnType<typeof DIVIDENDENRENDITE.scoreAt> | null;
};

const reset = () => {
  world?.db?.close();
  world = {
    today: STICHTAG_ZIEL,
    currency: "EUR",
    price: null,
    payments: [],
    result: null,
    stocks: [],
    target: null,
    orders: [],
    rows: [],
    ranking: [],
    db: null,
    holding: null,
    portfolio: null,
    unconfirmed: false,
    loaded: true,
    historical: null,
  };
};

/** Quartalszahltage ab `from` (Tag und Monat bleiben, je drei Monate weiter) bis einschließlich `until`. */
function quarterly(from: string, until: string): string[] {
  const dates: string[] = [];
  let [year, month] = [Number(from.slice(0, 4)), Number(from.slice(5, 7))];
  const day = from.slice(8);
  for (;;) {
    const date = `${year}-${String(month).padStart(2, "0")}-${day}`;
    if (date > until) return dates;
    dates.push(date);
    month += 3;
    if (month > 12) [year, month] = [year + 1, month - 12];
  }
}

runScenarios(
  join(import.meta.dirname, "../../../docs/strategien/dividendenrendite/szenarien"),
  (Step) => {
    Step("der Stichtag ist der {datum}", (_ctx, date: string) => {
      world.today = date;
    });
    Step("eine Aktie notiert zu {zahl} {titel}", (_ctx, price: number, currency: string) => {
      world.price = price;
      world.currency = currency;
    });
    Step("für eine Aktie in {titel} liegt kein Kurs vor", (_ctx, currency: string) => {
      world.price = null;
      world.currency = currency;
    });
    Step("sie hat diese Dividenden gezahlt:", (_ctx, rows: Rows) => {
      world.payments.push(
        ...rows.map((r) => ({
          date: parseDate(r["Ex-Tag"]!),
          value: parseNumber(r.Betrag!),
          currency: r.Währung!,
          ...(r.Art ? { period: r.Art } : {}),
        })),
      );
    });
    Step("sie hat seit dem {datum} jedes Quartal {zahl} {titel} gezahlt", (_ctx, from: string, value: number, currency: string) => {
      world.payments.push(...quarterly(from, world.today).map((date) => ({ date, value, currency })));
    });
    Step("sie hat am {datum} einmalig {zahl} {titel} gezahlt", (_ctx, date: string, value: number, currency: string) => {
      world.payments.push({ date, value, currency });
    });
    Step("sie hat nie eine Dividende gezahlt", () => {
      world.payments = [];
    });
    Step("die Dividendenrendite berechnet wird", () => {
      world.result = dividendYield(world.payments, world.currency, world.price, world.today);
    });
    Step("zählen Dividenden von {zahl} {titel}", (_ctx, value: number, currency: string) => {
      expect(trailingDividends(world.payments, currency, world.today)).toBeCloseTo(value, 9);
    });
    const yieldIs = (_ctx: unknown, value: number) => {
      expect(world.result?.yield).toBeCloseTo(value, 9);
    };
    Step("die Dividendenrendite beträgt {prozent}", yieldIs);
    Step("beträgt die Dividendenrendite {prozent}", yieldIs);
    Step("gibt es keine Dividendenrendite", () => {
      expect(world.result?.yield).toBeNull();
    });
    Step("die Herleitung für die Aktienseite erstellt wird", () => {
      world.result = dividendYield(world.payments, world.currency, world.price, world.today);
    });
    Step("zeigt sie diese Zahlungen:", (_ctx, rows: Rows) => {
      const derived = dividendDerivation(world.payments, world.currency, world.today);
      expect(derived.map((p) => [p.date, p.value, p.currency, p.counted ? "ja" : "nein"])).toEqual(
        rows.map((r) => [parseDate(r["Ex-Tag"]!), parseNumber(r.Betrag!), r.Währung!, r.Zählt!]),
      );
      for (const [i, r] of rows.entries()) {
        if (r.Grund) expect(derived[i]!.reason).toContain(r.Grund);
        else expect(derived[i]!.reason).toBeNull();
      }
    });
    Step(
      "der Befund nennt eine Dividendenrendite von {prozent} und {zahl} Zahlungen, die nicht zählen",
      (_ctx, value: number, count: number) => {
        const { finding } = explainYield(world.payments, world.currency, world.price, null, world.today);
        expect(finding).toContain(`Dividendenrendite ${(value * 100).toLocaleString("de-DE", { minimumFractionDigits: 1 })} %`);
        expect(finding).toContain(`${count} Zahlungen zählen nicht`);
      },
    );
    Step("nennt der Befund eine Dividendenrendite von {prozent} und eine Zahlung, die nicht zählt", (_ctx, value: number) => {
      const { finding } = explainYield(world.payments, world.currency, world.price, null, world.today);
      expect(finding).toContain(`Dividendenrendite ${(value * 100).toLocaleString("de-DE", { minimumFractionDigits: 1 })} %`);
      expect(finding).toContain("eine Zahlung zählt nicht");
    });
    Step("die Portfolio-Seite nennt jeden Titel mit regelmäßiger Dividende einen Kandidaten", () => {
      const rule = DIVIDENDENRENDITE.candidateRule(DIVIDENDENRENDITE.profiles[0]!.values);
      expect(rule).toContain("Kandidat wird jeder Titel mit regelmäßiger Dividende in den letzten zwölf Monaten");
    });
    // Linie im Kursverlauf der Aktienseite: der Kurs, zu dem die Rendite die des Zehnten erreicht (Szenario D7 der Aktienseite).
    Step("eine Dividendenrendite von {prozent} erreicht sie bei einem Kurs von {zahl} {titel}", (_ctx, value: number, price: number) => {
      const view = explainYield(world.payments, world.currency, world.price, null, world.today);
      expect(view.priceFor(value)).toBeCloseTo(price, 9);
      expect(view.priceFor(0)).toBeNull();
    });
    Step("die Rendite gilt als zweifelhaft", () => {
      expect(world.result?.doubtful).toMatch(/über der Obergrenze/);
    });

    Step("die Watchlist enthält:", (_ctx, rows: Rows) => {
      world.rows = rows;
      world.stocks = rows.map((r) => {
        // Die Dividende der zwölf Monate als eine Zahlung einen Monat vor dem Stichtag.
        const dividend = r.Dividende === "–" ? 0 : parseNumber(r.Dividende!);
        const payments = dividend > 0 ? [{ date: "2026-11-15", value: dividend, currency: "EUR" }] : [];
        const result = dividendYield(payments, "EUR", parseNumber(r.Kurs!), STICHTAG_ZIEL);
        return {
          id: r.Titel!,
          innerReturn: result.yield,
          riskScore: 0,
          complete: true,
          sector: "",
          region: "",
          heldWeight: r.gehalten ? parsePercent(r.gehalten) : 0,
        };
      });
    });
    Step("das Zielportfolio berechnet wird", () => {
      const profile = profileFor(DIVIDENDENRENDITE, DIVIDENDENRENDITE.profiles[0]!, null);
      world.target = targetPortfolio(world.stocks, profile);
      world.orders = proposals(world.stocks, world.target);
    });
    // Rangliste der Seite „Rangliste“ (src/strategies/ranking.ts): dieselbe Watchlist, aber aus dem Datenbestand gelesen.
    const watchlistDatabase = () => {
      const db = new Database(":memory:");
      world.db = db;
      for (const r of world.rows) {
        const id = r.Titel!;
        db.addStockIfMissing({
          id,
          name: id,
          sector: "Industrials",
          region: "Europa",
          country: "DE",
          reportingCurrency: "EUR",
          priceCurrency: "EUR",
          priceDivisor: 1,
          foundedYear: 1950,
          isFinancial: false,
          watched: true,
        });
        // „–“ beim Kurs: kein Kurs bekannt.
        if (r.Kurs !== "–") db.saveRawCloses(id, [{ date: "2026-12-14", close: parseNumber(r.Kurs!) }]);
        // „–“: Die Dividenden wurden nie geladen; das ist etwas anderes als „zahlt keine“.
        if (r.Dividende === "–") continue;
        const dividend = parseNumber(r.Dividende!);
        const currency = r.Währung ?? "EUR";
        db.saveDividends(id, dividend > 0 ? [{ date: "2026-11-15", value: dividend, currency, period: "" }] : []);
      }
      return db;
    };
    Step("die Rangliste erstellt wird", () => {
      world.ranking = strategyRanking(watchlistDatabase(), DIVIDENDENRENDITE, STICHTAG_ZIEL);
    });
    // Portfolio aus dem Datenbestand: dieselbe Rechnung wie die Portfolio-Seite.
    Step(
      "ein Portfolio hält je {zahl} Stück {titel} und {titel} und {zahl} € bar",
      (_ctx, count: number, a: string, b: string, cash: number) => {
        world.holding = {
          cash,
          shares: new Map([
            [a, count],
            [b, count],
          ]),
        };
      },
    );
    Step("die Daten der Titel hat niemand bestätigt", () => {
      world.unconfirmed = true;
    });
    Step("nennt das Portfolio als nicht bestätigt: {titel}", (_ctx, id: string) => {
      expect(world.portfolio!.view.unconfirmed).toEqual([id]);
    });
    Step("das Portfolio gerechnet wird", () => {
      const db = watchlistDatabase();
      const { cash, shares } = world.holding!;
      const id = db.createPortfolio("Szenario", "top10", "hand", {}, DIVIDENDENRENDITE.id, cash);
      db.replaceHoldings(id, { cashEur: cash, otherEur: 0, shares });
      if (!world.unconfirmed) confirmAll(db, STICHTAG_ZIEL);
      world.portfolio = loadPortfolio(db, db.portfolio(id)!, STICHTAG_ZIEL);
    });
    Step("stehen im Portfolio diese Vorschläge:", (_ctx, rows: Rows) => {
      const actions = world.portfolio!.view.rows.map((r) => ({ Titel: r.id, Vorschlag: r.action as string }));
      expect(actions.sort((a, b) => a.Titel.localeCompare(b.Titel))).toEqual(rows);
    });
    Step("nennt die Aktienseite je Titel diesen Befund:", (_ctx, rows: Rows) => {
      for (const r of rows) {
        const stock = world.db!.stock(r.Titel!)!;
        const view = DIVIDENDENRENDITE.explain!(world.db!, stock, STICHTAG_ZIEL);
        expect(view.finding).toContain(r.Befund!);
      }
    });
    Step("steht die Rangliste in dieser Reihenfolge:", (_ctx, rows: Rows) => {
      expect(world.ranking.map((r) => r.stock.id)).toEqual(rows.map((r) => r.Titel));
      for (const [i, r] of rows.entries()) {
        const row = world.ranking[i]!;
        if (r.Rendite === "–") expect(row.score.metric).toBeNull();
        else expect(row.score.metric).toBeCloseTo(parsePercent(r.Rendite!), 9);
        expect(row.score.doubtful ? "ja" : "nein").toBe(r.zweifelhaft);
        expect(row.targetWeight).toBeCloseTo(parsePercent(r.Zielgewicht!), 9);
      }
    });
    // Rückblick (Dokument 3): die Schnittstelle der Strategie für vergangene Stichtage.
    Step("ihre Dividenden wurden nie geladen", () => {
      world.loaded = false;
    });
    Step("der Rückblick die Aktie bewertet", () => {
      const stock = {
        id: "X",
        name: "X",
        sector: "Industrials",
        region: "Europa",
        country: "DE",
        reportingCurrency: world.currency,
        priceCurrency: world.currency,
        priceDivisor: 1,
        foundedYear: 1950,
        isFinancial: false,
        watched: true,
      };
      world.historical = DIVIDENDENRENDITE.scoreAt({
        stock: stock as Parameters<typeof DIVIDENDENRENDITE.scoreAt>[0]["stock"],
        month: world.today.slice(0, 7),
        date: world.today,
        years: [],
        dividends: world.loaded ? world.payments.map((p) => ({ period: "", ...p })) : null,
        splits: [],
        price: world.price ?? 0,
        reportingPrice: world.price ?? 0,
        reportingFx: 1,
        inflationGap: 0,
      });
    });
    Step("beträgt die Kennzahl im Rückblick {prozent}", (_ctx, value: number) => {
      const h = world.historical;
      if (!h || !("metric" in h)) throw new Error("Im Rückblick übergangen");
      expect(h.metric).toBeCloseTo(value, 9);
    });
    Step("fällt die Aktie im Rückblick heraus", () => {
      expect(world.historical).toEqual({ skipped: "unplausibel" });
    });
    portfolioSteps(Step, () => ({ target: world.target!, orders: world.orders }));
  },
  reset,
);
