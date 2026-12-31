// Schritte zu den Szenarien der Rückflussrendite (docs/strategien/rueckflussrendite/szenarien/). Sie rufen dieselben
// Rechenfunktionen wie die Bewertung (src/strategies/rueckflussrendite/calc) und das Profil wie der tägliche Lauf (`profileFor` mit Hürde).

import { join } from "node:path";
import { expect, vi } from "vitest";
import { confirmData } from "../../data/dataStatus.ts";
import { BOND_KEY, type NewStock as Company, Database, FIRST_USER_ID, type FundamentalsYear } from "../../data/db.ts";
import { FUNDAMENTALS_KIND } from "../../data/eodhdSnapshot.ts";
import { checkWithReport } from "../../data/reportCheck.ts";
import { type LoadedPortfolio, loadPortfolio } from "../../portfolio/portfolioRun.ts";
import { isCandidate, type Proposal, proposals, type Stock, type TargetPortfolio, targetPortfolio } from "../../portfolio/target.ts";
import { parseDate, parseNumber, parsePercent, portfolioSteps, type Rows, runScenarios } from "../../test/scenarios.ts";
import { profileFor } from "../index.ts";
import {
  assessRisk,
  comparableReturn,
  DEFAULT_RETURN_PARAMS,
  defaultProbability,
  dividendLevel,
  dividendWasCut,
  earningsLevel,
  fadedGrowth,
  type GrowthProposal,
  growthParamsFor,
  growthProposal,
  historicalGrowth,
  innerReturn,
  levelFromAverage,
  proposeAge,
  proposeCashFlow,
  proposeCountry,
  proposeCurrency,
  proposeEarnings,
  proposeFinancing,
  proposeProfitability,
  proposeSize,
  type Region,
  RISK_FACTOR_IDS,
  RISK_FACTORS,
  type RiskAssessment,
  type RiskRatings,
  returnParamsFor,
  riskClass,
  type ScenarioReturns,
  scenarioReturns,
  terminalPayoutRatio,
  toLocalTerms,
} from "./calc/index.ts";
import { RUECKFLUSSRENDITE } from "./index.ts";
import { FACTOR_QUESTIONS, type JudgedFactor, proposalFromScore } from "./judgement/factors.ts";
import { questionsFor } from "./judgement/judge.ts";
import { type Ranking, rankWatchlist } from "./valuation/ranking.ts";
import { type Basis, type EstimateRow, estimateShiftOf, needsReview, profitShiftOf, type Review, reviewOf } from "./valuation/review.ts";
import { assess, computeValuation, type InputUpdate, type StockValuation } from "./valuation/run.ts";
import {
  doubtfulNumbers,
  evaluate,
  evaluateFields,
  type InputKey,
  type InputValues,
  type Proposals,
  proposeInputs,
  type Valuation,
} from "./valuation/valuation.ts";

/** Toleranz für „etwa“: eine Nachkommastelle in Prozent. */
const ABOUT = 0.0005;
/** Toleranz für „etwa“ bei Beträgen je Aktie (Spezifikation 7). */
const ABOUT_AMOUNT = 0.01;

let world: {
  dividends: number[];
  earnings: number[];
  payoutLevel: number;
  growth: number;
  riskScore: number;
  price: number;
  result: number | null;
  localReturn: number;
  inflationGap: number;
  ratings: RiskRatings;
  assessment: RiskAssessment | Error | null;
  bondYield: number | null;
  profileKey: string;
  stocks: Stock[];
  /** Anteil des Portfolios in Anlagen außerhalb der Strategie (7.2). */
  reserved: number;
  candidates: string[];
  target: TargetPortfolio | null;
  orders: Proposal[];
  company: Company;
  years: FundamentalsYear[];
  proposals: Proposals | null;
  manual: InputValues;
  valuation: Valuation | null;
  growthArgs: Parameters<typeof growthProposal>[0];
  growthProposal: GrowthProposal | null;
  earningsLevel: number | null;
  ebit: (number | null)[];
  band: ScenarioReturns | null;
  review: { today: string; assessedOn: string | null; before: Basis; now: Basis; priceBefore: number | null; priceNow: number | null };
  reviewResult: Review | null;
  trend: EstimateRow[];
  /** Datenbestand der Szenarien zu Rangliste und Bewertungslauf; erst beim ersten Gebrauch angelegt. */
  db: Database | null;
  ranking: Ranking | null;
  run: StockValuation | null;
  /** Fehler aus dem Formular der Aktienseite („im Formular eingetragen wird“). */
  formError: string | null;
  portfolio: LoadedPortfolio | null;
  /** Titel, deren Daten niemand bestätigt hat; alle übrigen gelten als bestätigt. */
  unconfirmed: Set<string>;
  /** Gewinn der letzten vier Quartale (7.5), Tag der letzten Änderung an den Annahmen und bestätigtes Quartal. */
  recentProfit: Parameters<typeof profitShiftOf>[0]["recent"];
  assumedOn: string | null;
  acknowledged: string | null;
  historical: ReturnType<typeof RUECKFLUSSRENDITE.scoreAt> | null;
};

/**
 * Das ruhige Unternehmen der Szenarien zu Rückfluss, Daten und Finanzwerten (Dokument 3): Sitz in Europa, Bericht in Euro,
 * gegründet 1950, 100 Aktien; Gewinn je Aktie 5,00 im Jahr 2016, jedes Jahr 0,10 mehr bis 5,90 im Jahr 2025; Dividende 2,00
 * je Aktie; keine Rückkäufe, keine neuen Aktien, keine Vergütung in Aktien; freier Cashflow 400 (4,00 je Aktie), operativer 600;
 * Umsatz 1 000, jedes Jahr 3 % mehr; EBIT 750 und EBITDA 900, jedes Jahr 3 % mehr; Eigenkapital 2 500 (25,00 je Aktie);
 * Bilanzsumme 30 Mrd. €; keine Nettoschulden, kein Zinsaufwand; Umlaufvermögen 2 000 über den kurzfristigen Verbindlichkeiten 1 000.
 */
const quietYears = (): FundamentalsYear[] =>
  Array.from({ length: 10 }, (_, i) => ({
    fiscalYear: 2016 + i,
    epsDiluted: Math.round((5 + i * 0.1) * 100) / 100,
    dividendPerShare: 2,
    shares: 100,
    repurchases: 0,
    issuance: 0,
    stockBasedCompensation: 0,
    revenue: 1000 * 1.03 ** i,
    ebit: 750 * 1.03 ** i,
    totalAssets: 30e9,
    equity: 2500,
    currentAssets: 2000,
    currentLiabilities: 1000,
    longTermDebt: null,
    cash: 0,
    operatingCashFlow: 600,
    freeCashFlow: 400,
    netDebt: 0,
    interestExpense: 0,
    ebitda: 900 * 1.03 ** i,
  }));

const quietCompany = (): Company => ({
  id: "RUHIG.XETRA",
  name: "Ruhig",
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

/** Posten der Tabellen „in den Geschäftsjahren gilt“; Beträge für das ganze Unternehmen, außer „je Aktie“. */
const POSTEN: Record<string, keyof FundamentalsYear> = {
  "Gewinn je Aktie": "epsDiluted",
  "Dividende je Aktie": "dividendPerShare",
  Aktienzahl: "shares",
  Rückkäufe: "repurchases",
  "Ausgabe neuer Aktien": "issuance",
  "Vergütung in Aktien": "stockBasedCompensation",
  "Freier Cashflow": "freeCashFlow",
  "Operativer Cashflow": "operatingCashFlow",
  Umsatz: "revenue",
  EBIT: "ebit",
  EBITDA: "ebitda",
  Nettoschulden: "netDebt",
  Eigenkapital: "equity",
};

/** Eingaben in den Tabellen „von Hand gesetzt“: „Rückflussniveau“, „Wachstum“ oder „Faktor 2“. */
function inputKey(label: string): InputKey {
  if (label === "Rückflussniveau") return "payoutLevel";
  if (label === "Wachstum") return "growth";
  return `risk.${factorByNumber(Number(label.replace("Faktor ", "")))}`;
}
/** Nummern des Buchs; 7, 13 und 15 sind seit Version 1.4 entfallen (6.1). */
const FACTOR_NUMBERS = [1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 14];
const factorByNumber = (n: number) => {
  const id = RISK_FACTOR_IDS[FACTOR_NUMBERS.indexOf(n)];
  if (!id) throw new Error(`Unbekannter Faktor ${n}`);
  return id;
};
const JUDGED_BY_LABEL: Record<string, JudgedFactor> = {
  Branche: "sector",
  Management: "management",
  "Sicherheit der künftigen Gewinne": "forecast",
  // Nur bei Finanzwerten ein Urteil (6.4).
  Finanzierung: "financing",
  "Rendite auf eingesetztes Kapital": "returnOnCapital",
  "EBIT-Marge": "ebitMargin",
};
/** „ohne Abzug“ oder ein Prozentwert. */
const parseDeduction = (value: string) => (value === "ohne Abzug" ? 0 : parsePercent(value));
const parseMaybe = (value: string): number | null => (value === "–" ? null : parseNumber(value));

const reset = () => {
  // Der Datenbestand des vorigen Szenarios (Rangliste, Bewertungslauf) wird nicht mehr gebraucht.
  world?.db?.close();
  world = {
    dividends: [],
    earnings: [],
    payoutLevel: 0,
    growth: 0,
    riskScore: 0,
    price: 0,
    result: null,
    localReturn: 0,
    inflationGap: 0,
    ratings: {},
    assessment: null,
    bondYield: null,
    profileKey: "fokussiert",
    stocks: [],
    reserved: 0,
    candidates: [],
    target: null,
    orders: [],
    company: quietCompany(),
    years: quietYears(),
    proposals: null,
    manual: {},
    valuation: null,
    growthArgs: { historicalGrowth: null, revenueGrowth: null, payoutLevel: 0, earningsLevel: null, equityPerShare: 0 },
    growthProposal: null,
    earningsLevel: null,
    ebit: [],
    band: null,
    review: {
      today: "2026-12-01",
      assessedOn: null,
      before: { payoutLevel: null, growth: null, earningsLevel: null, numberRisk: 0 },
      now: { payoutLevel: null, growth: null, earningsLevel: null, numberRisk: 0 },
      priceBefore: null,
      priceNow: null,
    },
    reviewResult: null,
    trend: [],
    db: null,
    ranking: null,
    run: null,
    formError: null,
    portfolio: null,
    unconfirmed: new Set(),
    recentProfit: null,
    assumedOn: null,
    acknowledged: null,
    historical: null,
  };
};

const database = () => {
  world.db ??= new Database(":memory:");
  return world.db;
};

/** Legt das ruhige Unternehmen (mit den Geschäftsjahren des Szenarios) unter `id` in den Datenbestand, falls es fehlt. */
function quietStock(id: string): Company {
  const db = database();
  const company = { ...world.company, id, name: id };
  db.addStockIfMissing(company);
  db.saveFundamentals(id, world.years, "eodhd");
  return company;
}

/**
 * Bewertet wie „Bewertung speichern“ auf der Aktienseite am Tag `date`: die Werte von Hand aus `updates`, alle übrigen offenen
 * Eingaben mit 0. Die Uhr steht dabei auf `date`, weil die Eingaben von Hand ihr Datum aus der Uhr nehmen.
 */
function assessOn(stock: Company, date: string, updates: InputUpdate[] = []) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${date}T09:00:00Z`));
  try {
    const db = database();
    const open = computeValuation(db, stock, date).valuation.missing.filter((key) => !updates.some((u) => u.key === key));
    assess(db, stock, [...updates, ...open.map((key) => ({ key, value: 0 }))], date);
  } finally {
    vi.useRealTimers();
  }
}

const profile = () => {
  const choice = RUECKFLUSSRENDITE.profiles.find((p) => p.key === world.profileKey);
  if (!choice) throw new Error(`Unbekanntes Profil ${world.profileKey}`);
  return profileFor(RUECKFLUSSRENDITE, choice, world.bondYield);
};

const factorByLabel = (label: string) => {
  const id = RISK_FACTOR_IDS.find((f) => RISK_FACTORS[f].label === label);
  if (!id) throw new Error(`Unbekannter Risikofaktor „${label}“`);
  return id;
};

runScenarios(
  join(import.meta.dirname, "../../../docs/strategien/rueckflussrendite/szenarien"),
  (Step) => {
    // Dividendenniveau (3.4)
    Step("die Dividenden je Aktie der Geschäftsjahre sind:", (_ctx, rows: Rows) => {
      world.dividends = Object.values(rows[0]!).map(parseNumber);
    });
    Step("das Dividendenniveau bestimmt wird", () => {});
    Step("gilt die Dividende als nie gekürzt", () => {
      expect(dividendWasCut(world.dividends)).toBe(false);
    });
    Step("gilt die Dividende als gekürzt", () => {
      expect(dividendWasCut(world.dividends)).toBe(true);
    });
    Step("das Dividendenniveau beträgt {zahl}", (_ctx, level: number) => {
      expect(Math.abs(dividendLevel(world.dividends) - level)).toBeLessThan(0.005);
    });

    // Wachstum und Gewinnniveau (3.2, 3.3)
    Step("der Gewinn je Aktie der Geschäftsjahre ist:", (_ctx, rows: Rows) => {
      world.earnings = Object.values(rows[0]!).map(parseNumber);
    });
    Step("das Gewinnniveau bestimmt wird", () => {});
    Step("beträgt das Wachstum etwa {prozent}", (_ctx, value: number) => {
      expect(Math.abs(historicalGrowth(world.earnings)! - value)).toBeLessThan(ABOUT);
    });
    Step("gibt es kein Wachstum", () => {
      expect(historicalGrowth(world.earnings)).toBeNull();
    });
    Step("es gibt kein Gewinnniveau", () => {
      expect(earningsLevel(world.earnings)).toBeNull();
    });
    Step("ergibt die Hochrechnung aus der ganzen Reihe etwa {zahl}", (_ctx, value: number) => {
      expect(Math.abs(levelFromAverage(world.earnings, 10)! - value)).toBeLessThan(ABOUT_AMOUNT);
    });
    Step("ergibt die Kontrolle über fünf Jahre etwa {zahl}", (_ctx, value: number) => {
      expect(Math.abs(levelFromAverage(world.earnings, 5)! - value)).toBeLessThan(ABOUT_AMOUNT);
    });
    Step("ist der höchste Gewinn der letzten drei Jahre {zahl}", (_ctx, value: number) => {
      expect(Math.max(...world.earnings.slice(-3))).toBe(value);
    });
    Step("das Gewinnniveau beträgt etwa {zahl}", (_ctx, value: number) => {
      expect(Math.abs(earningsLevel(world.earnings)! - value)).toBeLessThan(ABOUT_AMOUNT);
    });
    Step("ist der Gewinn jedes Jahr gestiegen", () => {
      expect(world.earnings.every((v, i) => i === 0 || v > world.earnings[i - 1]!)).toBe(true);
    });
    Step("das Gewinnniveau beträgt {zahl}", (_ctx, value: number) => {
      expect(earningsLevel(world.earnings)).toBe(value);
    });

    // Innere Rendite (5.1, 5.3, 6.5)
    Step(
      "eine Aktie hat ein Rückflussniveau von {zahl} je Aktie, ein Wachstum von {prozent} und einen Risikowert von {prozent}",
      (_ctx, payoutLevel: number, growth: number, riskScore: number) => {
        Object.assign(world, { payoutLevel, growth, riskScore });
      },
    );
    Step("der Kurs ist {zahl}", (_ctx, price: number) => {
      world.price = price;
    });
    Step("die innere Rendite berechnet wird", () => {
      world.result = innerReturn(world.price, {
        payoutLevel: world.payoutLevel,
        growth: world.growth,
        defaultProbability: defaultProbability(world.riskScore),
      });
    });
    Step("beträgt die innere Rendite etwa {prozent}", (_ctx, value: number) => {
      expect(world.result).not.toBeNull();
      expect(Math.abs(world.result! - value)).toBeLessThan(ABOUT);
    });
    Step("gibt es keine innere Rendite", () => {
      expect(world.result).toBeNull();
    });
    Step("gelten diese Ausfallwahrscheinlichkeiten pro Jahr:", (_ctx, rows: Rows) => {
      for (const r of rows)
        expect(defaultProbability(parsePercent(r.Risikowert!))).toBeCloseTo(parsePercent(r.Ausfallwahrscheinlichkeit!), 9);
    });
    Step("eine Aktie hat in ihrer Berichtswährung eine innere Rendite von {prozent}", (_ctx, value: number) => {
      world.localReturn = value;
    });
    Step("die Berichtswährung hat einen Inflationsabstand von {prozent} zum Euro", (_ctx, gap: number) => {
      world.inflationGap = gap;
    });
    Step("die Rendite vergleichbar gemacht wird", () => {
      world.result = comparableReturn(world.localReturn, world.inflationGap);
    });
    Step("beträgt die vergleichbare Rendite etwa {prozent}", (_ctx, value: number) => {
      expect(Math.abs(world.result! - value)).toBeLessThan(ABOUT);
    });

    // Risiko (6.1, 6.5)
    Step("diese Risikofaktoren sind bewertet:", (_ctx, rows: Rows) => {
      for (const r of rows) world.ratings[factorByLabel(r.Faktor!)] = parsePercent(r.Abzug!);
    });
    Step("der Risikowert berechnet wird", () => {
      try {
        world.assessment = assessRisk(world.ratings);
      } catch (error) {
        world.assessment = error as Error;
      }
    });
    const assessment = () => {
      if (!world.assessment || world.assessment instanceof Error) throw new Error(`keine Bewertung: ${world.assessment}`);
      return world.assessment;
    };
    Step("beträgt der Risikowert {prozent}", (_ctx, score: number) => {
      expect(assessment().score).toBeCloseTo(score, 9);
    });
    Step("die Bewertung ist unvollständig", () => {
      expect(assessment().complete).toBe(false);
    });
    Step("wird die Bewertung abgelehnt", () => {
      expect(world.assessment).toBeInstanceOf(Error);
    });
    for (const klasse of ["hervorragend", "durchschnittlich", "riskant", "Spekulation"])
      Step(`die Risikoklasse ist ${klasse}`, () => {
        expect(riskClass(assessment().score)).toBe(klasse);
      });
    Step("gelten diese Risikoklassen:", (_ctx, rows: Rows) => {
      for (const r of rows) expect(riskClass(parsePercent(r.Risikowert!))).toBe(r.Klasse);
    });

    // Kandidaten und Zielportfolio (7.1 bis 7.4)
    Step("die zehnjährige Euro-Staatsanleihe rentiert {prozent}", (_ctx, bondYield: number) => {
      world.bondYield = bondYield;
    });
    Step("es liegt keine Anleiherendite vor", () => {
      world.bondYield = null;
    });
    Step("das Profil ist fokussiert", () => {
      world.profileKey = "fokussiert";
    });
    Step("das Profil ist global", () => {
      world.profileKey = "global";
    });
    Step("die Watchlist enthält:", (_ctx, rows: Rows) => {
      world.stocks = rows.map((r) => ({
        id: r.Titel!,
        innerReturn: parsePercent(r.Rendite!),
        riskScore: parsePercent(r.Risikowert!),
        complete: r.vollständig !== "nein",
        sector: r.Branche ?? r.Titel!,
        region: r.Region ?? r.Titel!,
        heldWeight: r.gehalten ? parsePercent(r.gehalten) : 0,
      }));
    });
    Step("die Kandidaten bestimmt werden", () => {
      world.candidates = world.stocks.filter((s) => isCandidate(s, profile())).map((s) => s.id);
    });
    Step("sind genau diese Titel Kandidaten:", (_ctx, rows: Rows) => {
      expect(world.candidates).toEqual(rows.map((r) => r.Titel));
    });
    // Was die Portfolio-Seite über der Liste als Regel nennt: dieselbe Hürde, mit der gerechnet wurde.
    Step("die Portfolio-Seite nennt als Hürde {prozent} innere Rendite", (_ctx, hurdle: number) => {
      const text = RUECKFLUSSRENDITE.candidateRule(profile());
      expect(text).toContain(`mindestens ${(hurdle * 100).toLocaleString("de-DE", { minimumFractionDigits: 1 })} % innere Rendite`);
      expect(text).toContain("vollständig bewertet");
    });
    Step("{prozent} des Portfolios liegen in Anlagen außerhalb der Strategie", (_ctx, share: number) => {
      world.reserved = share;
    });
    Step("das Zielportfolio berechnet wird", () => {
      world.target = targetPortfolio(world.stocks, profile(), world.reserved);
      world.orders = proposals(world.stocks, world.target);
    });
    // Das ruhige Unternehmen: Datengrundlage, Rückfluss, Eingaben von Hand, Finanzwerte (3.1, 3.5 bis 3.8, 6.4)
    Step("ein ruhiges Unternehmen mit {zahl} Geschäftsjahren", (_ctx, count: number) => {
      world.years = quietYears().slice(-count);
    });
    Step("das Unternehmen ist ein Finanzwert", () => {
      world.company = { ...world.company, sector: "Financial Services", isFinancial: true };
    });
    Step("das Unternehmen ist ein Immobilienwert", () => {
      world.company = { ...world.company, sector: "Real Estate", gicSector: "Real Estate" };
    });
    Step("in den Geschäftsjahren gilt:", (_ctx, rows: Rows) => {
      for (const row of rows) {
        const field = POSTEN[row.Posten!];
        if (!field) throw new Error(`Unbekannter Posten „${row.Posten}“`);
        for (const [column, cell] of Object.entries(row)) {
          if (column === "Posten") continue;
          const year = world.years.find((y) => y.fiscalYear === Number(column));
          if (!year) throw new Error(`Geschäftsjahr ${column} fehlt`);
          (year as unknown as Record<string, number | null>)[field] = parseMaybe(cell);
        }
      }
    });
    Step("die Vorschläge bestimmt werden", () => {
      world.proposals = proposeInputs(world.company, world.years, 1, 2026, undefined, world.inflationGap);
    });
    const proposed = () => {
      if (!world.proposals) throw new Error("Erst die Vorschläge bestimmen");
      return world.proposals;
    };
    Step("gibt es Vorschläge für Rückflussniveau und Wachstum", () => {
      expect(proposed().values.payoutLevel).toBeDefined();
      expect(proposed().values.growth).toBeDefined();
    });
    Step("gibt es keinen Vorschlag für Rückflussniveau und Wachstum", () => {
      expect(proposed().values.payoutLevel).toBeUndefined();
      expect(proposed().values.growth).toBeUndefined();
    });
    Step("weist ein Hinweis auf die kürzere Reihe hin", () => {
      expect(proposed().notes.some((n) => n.includes("statt 10 Geschäftsjahre"))).toBe(true);
    });
    Step("beträgt das Dividendenniveau {zahl}", (_ctx, value: number) => {
      expect(proposed().details.dividendLevel).toBeCloseTo(value, 9);
    });
    Step("betragen die Netto-Rückkäufe etwa {zahl}", (_ctx, value: number) => {
      expect(Math.abs(proposed().details.netBuybacksPerShare! - value)).toBeLessThan(ABOUT_AMOUNT);
    });
    Step("beträgt der Rückflussdeckel etwa {zahl}", (_ctx, value: number) => {
      expect(Math.abs(proposed().details.sustainablePayout! - value)).toBeLessThan(ABOUT_AMOUNT);
    });
    Step("gilt für den Cashflow der Median der ganzen Reihe", () => {
      expect(proposed().details.cashFlowWindow?.usedLong).toBe(true);
    });
    Step("beträgt das Rückflussniveau etwa {zahl}", (_ctx, value: number) => {
      expect(Math.abs(proposed().values.payoutLevel! - value)).toBeLessThan(ABOUT_AMOUNT);
    });
    Step("beträgt das Rückflussniveau {zahl}", (_ctx, value: number) => {
      expect(proposed().values.payoutLevel).toBe(value);
    });
    Step("beträgt die Grenze aus Einbehaltung etwa {prozent}", (_ctx, value: number) => {
      const cap = world.growthProposal ? world.growthProposal.retentionCap : proposed().details.retentionCap;
      expect(Math.abs(cap! - value)).toBeLessThan(ABOUT);
    });
    Step("beträgt das Gewinnwachstum etwa {prozent}", (_ctx, value: number) => {
      expect(Math.abs(proposed().details.historicalGrowth! - value)).toBeLessThan(ABOUT);
    });
    Step("beträgt das Wachstum des Gewinns je Aktie etwa {prozent}", (_ctx, value: number) => {
      expect(Math.abs(proposed().details.earningsGrowthPerShare! - value)).toBeLessThan(ABOUT);
    });
    Step("beträgt der Vorschlag für das Wachstum etwa {prozent}", (_ctx, value: number) => {
      expect(Math.abs(proposed().values.growth! - value)).toBeLessThan(ABOUT);
    });
    Step("schlägt Faktor {zahl} {prozent} vor", (_ctx, n: number, value: number) => {
      expect(proposed().values[`risk.${factorByNumber(n)}`]).toBeCloseTo(value, 9);
    });
    Step("schlägt Faktor {zahl} {prozent} Bonus vor", (_ctx, n: number, value: number) => {
      expect(proposed().values[`risk.${factorByNumber(n)}`]).toBeCloseTo(-value, 9);
    });
    Step("gibt es für Faktor {zahl} keinen Vorschlag", (_ctx, n: number) => {
      expect(proposed().values[`risk.${factorByNumber(n)}`]).toBeUndefined();
    });
    Step("zählt für Faktor {zahl} vorläufig ein Ersatzabzug von {prozent}", (_ctx, n: number, value: number) => {
      expect(proposed().standIns[`risk.${factorByNumber(n)}`]).toBeCloseTo(value, 9);
    });
    Step("kommt der Rückflussdeckel aus dem Gewinnniveau", () => {
      expect(proposed().details.sustainableFrom).toBe("earnings");
      expect(proposed().details.sustainablePayout).toBe(proposed().details.earningsLevel);
    });
    Step("kommt der Rückflussdeckel aus dem operativen Cashflow", () => {
      expect(proposed().details.sustainableFrom).toBe("operatingCashFlow");
    });
    Step("von Hand gesetzt sind:", (_ctx, rows: Rows) => {
      for (const r of rows) world.manual[inputKey(r.Eingabe!)] = r.Wert!.includes("%") ? parsePercent(r.Wert!) : parseNumber(r.Wert!);
    });
    Step("alle Urteilsfaktoren sind mit 0 % bewertet", () => {
      for (const id of RISK_FACTOR_IDS) if (RISK_FACTORS[id].manual) world.manual[`risk.${id}`] = 0;
    });
    Step("die Bewertung gerechnet wird", () => {
      const p = proposed();
      world.valuation = evaluate(
        p.values,
        world.manual,
        world.price || null,
        world.inflationGap,
        p.details.earningsLevel,
        p.details.payoutEarningsLevel ?? null,
        p.standIns,
      );
    });
    const valued = () => {
      if (!world.valuation) throw new Error("Erst die Bewertung rechnen");
      return world.valuation;
    };
    Step("gilt für das Wachstum {prozent}", (_ctx, value: number) => {
      expect(valued().inputs.growth).toBeCloseTo(value, 9);
    });
    Step("gilt für das Rückflussniveau {zahl}", (_ctx, value: number) => {
      expect(valued().inputs.payoutLevel).toBeCloseTo(value, 9);
    });
    Step("gilt für Faktor {zahl} {prozent}", (_ctx, n: number, value: number) => {
      expect(valued().inputs[`risk.${factorByNumber(n)}`]).toBeCloseTo(value, 9);
      expect(valued().manual).toContain(`risk.${factorByNumber(n)}`);
    });
    Step("gilt das Wachstum als Wert von Hand", () => {
      expect(valued().manual).toContain("growth");
    });
    Step("folgt das Wachstum dem Vorschlag", () => {
      expect(valued().manual).not.toContain("growth");
      expect(valued().inputs.growth).toBe(proposed().values.growth);
    });
    Step("beträgt die Ausschüttungsquote heute etwa {prozent}", (_ctx, value: number) => {
      expect(Math.abs(valued().payoutRatio!.now - value)).toBeLessThan(ABOUT);
    });
    Step("beträgt der vorläufige Risikowert {prozent}", (_ctx, value: number) => {
      expect(valued().riskScore).toBeCloseTo(value, 9);
    });
    Step("beträgt der Risikowert ohne Ersatzabzüge {prozent}", (_ctx, value: number) => {
      expect(valued().riskFloor).toBeCloseTo(value, 9);
    });
    Step("ist die Bewertung der Aktie unvollständig", () => {
      expect(valued().complete).toBe(false);
    });
    Step("ist die Bewertung der Aktie vollständig", () => {
      expect(valued().complete).toBe(true);
    });

    // Wachstumsvorschlag (4.1 bis 4.3, 4.6)
    Step("das Gewinnwachstum ist {prozent}", (_ctx, value: number) => {
      world.growthArgs.historicalGrowth = value;
    });
    Step("das Gewinnwachstum ist nicht bestimmbar", () => {
      world.growthArgs.historicalGrowth = null;
    });
    Step("das Umsatzwachstum ist {prozent}", (_ctx, value: number) => {
      world.growthArgs.revenueGrowth = value;
    });
    Step("das Umsatzwachstum ist nicht bestimmbar", () => {
      world.growthArgs.revenueGrowth = null;
    });
    Step(
      "das Ausschüttungsniveau ist {zahl}, das Gewinnniveau {zahl} und das Eigenkapital {zahl} je Aktie",
      (_ctx, payout: number, earnings: number, equity: number) => {
        Object.assign(world.growthArgs, { payoutLevel: payout, earningsLevel: earnings, equityPerShare: equity });
      },
    );
    Step("die Verluste liegen am Ende der Reihe", () => {
      world.growthArgs.lossesAtEnd = true;
    });
    Step("die Berichtswährung hat einen Inflationsabstand von {prozent}", (_ctx, gap: number) => {
      world.inflationGap = gap;
    });
    Step("der Wachstumsvorschlag bestimmt wird", () => {
      world.growthProposal = growthProposal(world.growthArgs, growthParamsFor(world.inflationGap));
    });
    const grown = () => {
      if (!world.growthProposal) throw new Error("Erst den Wachstumsvorschlag bestimmen");
      return world.growthProposal;
    };
    Step("beträgt der Wachstumsvorschlag etwa {prozent}", (_ctx, value: number) => {
      expect(Math.abs(grown().value! - value)).toBeLessThan(ABOUT);
    });
    Step("gibt es keinen Wachstumsvorschlag", () => {
      expect(grown().value).toBeNull();
    });
    Step("gilt der Gewinn als schrumpfend", () => {
      expect(grown().shrinking).toBe(true);
    });
    Step("gilt der Gewinn nicht als schrumpfend", () => {
      expect(grown().shrinking).toBe(false);
    });
    Step("kommt der Vorschlag aus dem Umsatz", () => {
      expect(grown().fromRevenue).toBe(true);
    });
    Step("gibt es keine Grenze aus Einbehaltung", () => {
      expect(grown().retentionCap).toBeNull();
    });
    Step("liegen die Wachstumsgrenzen in der Berichtswährung bei:", (_ctx, rows: Rows) => {
      const params = growthParamsFor(world.inflationGap);
      const local: Record<string, number> = {
        Obergrenze: params.maxGrowth,
        Untergrenze: params.minGrowth,
        Preissteigerung: params.inflationAllowance,
        "Obergrenze aus dem Umsatz": params.maxGrowthFromRevenue,
        Dauerwachstum: returnParamsFor(world.inflationGap).maxTerminalGrowth,
        "Schwelle bei 0": params.inflationGap,
      };
      for (const r of rows) {
        expect(Math.abs(toLocalTerms(parsePercent(r["in Euro-Kaufkraft"]!), world.inflationGap) - local[r.Grenze!]!)).toBeLessThan(1e-12);
        expect(Math.abs(local[r.Grenze!]! - parsePercent(r.lokal!))).toBeLessThan(ABOUT);
      }
    });
    Step(
      "eine Aktie hat einen Rückfluss von {prozent} des Kurses, ein Wachstum von {prozent} in Euro-Kaufkraft und eine Ausfallwahrscheinlichkeit von {prozent}",
      (_ctx, payoutYield: number, growth: number, probability: number) => {
        Object.assign(world, { price: 100, payoutLevel: 100 * payoutYield, growth, riskScore: probability });
      },
    );
    // Mit verschobenen Grenzen ist der Rückfluss des kommenden Jahres in der fremden Währung um die Inflation höher und wächst um
    // das verschobene Wachstum (Spezifikation 7: R0 · (1 + Abstand)); nominal rechnet das Beispiel wie in Euro.
    const returnIn = (gap: number, shifted: boolean) => {
      const inputs = {
        payoutLevel: shifted ? world.payoutLevel * (1 + gap) : world.payoutLevel,
        growth: shifted ? toLocalTerms(world.growth, gap) : world.growth,
        defaultProbability: world.riskScore,
      };
      const local = innerReturn(world.price, inputs, shifted ? returnParamsFor(gap) : DEFAULT_RETURN_PARAMS);
      return comparableReturn(local, gap)!;
    };
    Step("beträgt die vergleichbare Rendite in Euro etwa {prozent}", (_ctx, value: number) => {
      expect(Math.abs(returnIn(0, true) - value)).toBeLessThan(ABOUT);
    });
    Step(
      "beträgt sie bei einem Inflationsabstand von {prozent} mit verschobenen Grenzen etwa {prozent}",
      (_ctx, gap: number, value: number) => {
        expect(Math.abs(returnIn(gap, true) - value)).toBeLessThan(ABOUT);
      },
    );
    Step(
      "beträgt sie bei einem Inflationsabstand von {prozent} mit nominalen Grenzen etwa {prozent}",
      (_ctx, gap: number, value: number) => {
        expect(Math.abs(returnIn(gap, false) - value)).toBeLessThan(ABOUT);
      },
    );

    // Abschmelzen und steigende Ausschüttungsquote (4.4, 4.5)
    Step("schmilzt ein Wachstum von {prozent} so ab:", (_ctx, growth: number, rows: Rows) => {
      for (const r of rows) expect(Math.abs(fadedGrowth(growth, Number(r.Jahr)) - parsePercent(r.Wachstum!))).toBeLessThan(ABOUT);
    });
    Step("das Gewinnniveau ist {zahl}", (_ctx, value: number) => {
      world.earningsLevel = value;
    });
    Step(
      "eine Aktie hat ein Rückflussniveau von {zahl} je Aktie und ein Wachstum von {prozent}",
      (_ctx, payout: number, growth: number) => {
        Object.assign(world, { payoutLevel: payout, growth });
      },
    );
    const ratioInputs = () => ({
      payoutLevel: world.payoutLevel,
      growth: world.growth,
      defaultProbability: defaultProbability(world.riskScore),
      earningsLevel: world.earningsLevel,
    });
    Step("steigt die Ausschüttungsquote bis zum Ende der Abschmelzphase auf etwa {prozent}", (_ctx, value: number) => {
      expect(Math.abs(terminalPayoutRatio(ratioInputs())! - value)).toBeLessThan(ABOUT);
    });
    Step("bleibt die Ausschüttungsquote, wie sie ist", () => {
      const ratio = terminalPayoutRatio(ratioInputs());
      expect(ratio === null || Math.abs(ratio - world.payoutLevel / world.earningsLevel!) < 1e-12).toBe(true);
    });

    // Bandbreite (5.2)
    Step("die Bandbreite berechnet wird", () => {
      world.band = scenarioReturns(world.price, {
        payoutLevel: world.payoutLevel,
        growth: world.growth,
        defaultProbability: defaultProbability(world.riskScore),
        earningsLevel: world.earningsLevel,
      });
    });
    const band = () => {
      if (!world.band) throw new Error("Erst die Bandbreite berechnen");
      return world.band;
    };
    Step("ergeben die drei Fälle etwa:", (_ctx, rows: Rows) => {
      const byCase: Record<string, number | null> = { vorsichtig: band().cautious, Basis: band().base, optimistisch: band().optimistic };
      for (const r of rows) expect(Math.abs(byCase[r.Fall!]! - parsePercent(r.Rendite!))).toBeLessThan(ABOUT);
    });
    Step(
      "rechnet der vorsichtige Fall mit einem Rückflussniveau von {zahl} und einem Wachstum von {prozent}",
      (_ctx, payout: number, growth: number) => {
        const cautious = innerReturn(world.price, {
          payoutLevel: payout,
          growth,
          defaultProbability: defaultProbability(world.riskScore),
          earningsLevel: world.earningsLevel === null ? null : world.earningsLevel * 0.9,
        });
        expect(band().cautious).toBeCloseTo(cautious!, 12);
      },
    );

    // Stufen der Zahlenfaktoren (6.2)
    Step("das EBIT der Geschäftsjahre ist:", (_ctx, rows: Rows) => {
      world.ebit = Object.values(rows[0]!).map(parseMaybe);
    });
    Step("ergibt die Gewinnentwicklung einen Abzug von {prozent}", (_ctx, value: number) => {
      expect(proposeEarnings(world.earnings, world.ebit)).toBeCloseTo(value, 9);
    });
    Step("ergibt die Gewinnentwicklung einen Bonus von {prozent}", (_ctx, value: number) => {
      expect(proposeEarnings(world.earnings, world.ebit)).toBeCloseTo(-value, 9);
    });
    Step("gelten für die Größe diese Abzüge:", (_ctx, rows: Rows) => {
      for (const r of rows) {
        const amount = parseNumber(r["Bilanzsumme in Mio. €"]!) * 1e6;
        expect(Math.abs(proposeSize(amount) - parseDeduction(r.Abzug!))).toBeLessThan(ABOUT);
      }
    });
    Step("gelten für die Existenzdauer diese Abzüge:", (_ctx, rows: Rows) => {
      for (const r of rows) expect(Math.abs(proposeAge(parseNumber(r.Jahre!)) - parseDeduction(r.Abzug!))).toBeLessThan(ABOUT);
    });
    Step("gelten für das Land diese Abzüge:", (_ctx, rows: Rows) => {
      for (const r of rows) expect(proposeCountry(r.Region as Region)).toBeCloseTo(parseDeduction(r.Abzug!), 9);
    });
    Step("gelten für Kapitalrendite und EBIT-Marge diese Abzüge:", (_ctx, rows: Rows) => {
      for (const r of rows) {
        const value = r.Abzug!.startsWith("Bonus") ? -parsePercent(r.Abzug!.replace("Bonus ", "")) : parseDeduction(r.Abzug!);
        expect(Math.abs(proposeProfitability(parsePercent(r.Durchschnitt!)) - value)).toBeLessThan(ABOUT);
      }
    });
    Step("gelten für die Währung diese Abzüge:", (_ctx, rows: Rows) => {
      for (const r of rows) expect(proposeCurrency(r.Berichtswährung!)).toBeCloseTo(parseDeduction(r.Abzug!), 9);
    });
    Step("gelten für Free Cashflow und Ausschüttung diese Abzüge:", (_ctx, rows: Rows) => {
      for (const r of rows) {
        const value = proposeCashFlow({
          positiveFreeCashFlowYears: parseNumber(r["Jahre mit positivem Cashflow"]!),
          years: 10,
          paysOut: r.Ausschüttung === "ja",
          dividendCutInLastTenYears: r.Kürzung === "ja",
        });
        expect(value).toBeCloseTo(parseDeduction(r.Abzug!), 9);
      }
    });
    Step("gelten für die Finanzierung diese Abzüge:", (_ctx, rows: Rows) => {
      for (const r of rows) {
        const stetig: Record<string, number> = { "mit Abzug": 0.25, stetig: 0, "stetig steigend": -0.1 };
        const value = proposeFinancing({
          netDebt: parseNumber(r.Nettoschulden!),
          operatingCashFlow: parseNumber(r["Operativer Cashflow"]!),
          ebit: parseNumber(r.EBIT!),
          interestExpense: parseNumber(r.Zinsaufwand!),
          currentAssets: 100,
          currentLiabilities: r["Kurzfristige über Umlaufvermögen"] === "ja" ? 200 : 50,
          earningsRating: stetig[r["Faktor 1"]!],
        });
        expect(Math.abs(value - parseDeduction(r.Abzug!))).toBeLessThan(ABOUT);
      }
    });

    // Stufen der Urteilsfaktoren (6.3)
    Step("hat der Urteilsfaktor {string} diese Stufen:", (_ctx, label: string, rows: Rows) => {
      const levels = FACTOR_QUESTIONS[JUDGED_BY_LABEL[label]!].levels;
      expect(levels.map((l) => l.value)).toEqual(
        rows.map((r) => (r.Abzug!.startsWith("Bonus") ? -parsePercent(r.Abzug!.replace("Bonus ", "")) : parseDeduction(r.Abzug!))),
      );
    });
    Step("Jev hält für den Faktor {string} diese Stufen für wahrscheinlich:", (_ctx, label: string, rows: Rows) => {
      const probabilities = Object.fromEntries(rows.map((r) => [String(Number(r.Stufe) - 1), parsePercent(r.Wahrscheinlichkeit!)]));
      world.result = proposalFromScore(JUDGED_BY_LABEL[label]!, probabilities, 0.8).value;
    });
    // Stufen der drei Urteile eines Finanzwerts (6.4)
    Step("fragt die Einstufung nach {int} Faktoren", (_ctx, count: number) => {
      expect(Object.keys(questionsFor(world.company.isFinancial))).toHaveLength(count);
    });
    Step("fragt die Einstufung nach dem Faktor {string}", (_ctx, label: string) => {
      expect(Object.keys(questionsFor(world.company.isFinancial))).toContain(JUDGED_BY_LABEL[label]!);
    });
    Step("fragt die Einstufung nicht nach dem Faktor {string}", (_ctx, label: string) => {
      expect(Object.keys(questionsFor(world.company.isFinancial))).not.toContain(JUDGED_BY_LABEL[label]!);
    });
    Step("schlägt Jev einen Abzug von {prozent} vor", (_ctx, value: number) => {
      expect(world.result).toBeCloseTo(value, 9);
    });
    Step("schlägt Jev einen Bonus von {prozent} vor", (_ctx, value: number) => {
      expect(world.result).toBeCloseTo(-value, 9);
    });

    // Prüfung der Bewertungen (7.5)
    Step("eine Bewertung vom {datum}, heute ist der {datum}", (_ctx, assessedOn: string, today: string) => {
      Object.assign(world.review, { assessedOn, today });
    });
    Step("die Vorschläge damals und heute sind:", (_ctx, rows: Rows) => {
      const basis = (column: string): Basis => {
        const cell = (label: string) => rows.find((r) => r.Vorschlag === label)?.[column] ?? "–";
        const value = (label: string) =>
          cell(label) === "–" ? null : cell(label).includes("%") ? parsePercent(cell(label)) : parseNumber(cell(label));
        return {
          payoutLevel: value("Rückflussniveau"),
          earningsLevel: value("Gewinnniveau"),
          growth: value("Wachstum"),
          numberRisk: value("Risiko aus Zahlen") ?? 0,
        };
      };
      world.review.before = basis("damals");
      world.review.now = basis("heute");
    });
    Step("der Kurs lag damals bei {zahl} und liegt heute bei {zahl}", (_ctx, before: number, now: number) => {
      Object.assign(world.review, { priceBefore: before, priceNow: now });
    });
    Step(
      "der Gewinn der letzten vier Quartale bis {datum} ist {zahl}, im letzten Geschäftsjahr war er {zahl}",
      (_ctx, quarter: string, recent: number, lastYear: number) => {
        world.recentProfit = { quarter, reportedOn: null, byQuarters: recent, byMargin: recent, lastYear };
      },
    );
    Step("Umsatz mal Marge ergibt dagegen {zahl}", (_ctx, byMargin: number) => {
      world.recentProfit = { ...world.recentProfit!, byMargin };
    });
    Step("Rückflussniveau oder Wachstum wurde zuletzt am {datum} geändert", (_ctx, date: string) => {
      world.assumedOn = date;
    });
    Step("jemand hat bestätigt, dass die Annahmen nach dem Quartal bis {datum} weiter stimmen", (_ctx, quarter: string) => {
      world.acknowledged = quarter;
    });
    Step("meldet die Prüfung einen Gewinn von etwa {prozent} gegenüber dem letzten Geschäftsjahr", (_ctx, value: number) => {
      expect(Math.abs(reviewed().profitShift!.shift - value)).toBeLessThan(ABOUT);
    });
    Step("die Prüfung läuft", () => {
      const r = world.review;
      const estimate =
        world.trend.length > 0 && r.assessedOn
          ? estimateShiftOf({ assessedOn: r.assessedOn, fetchedOn: r.today, trend: world.trend })
          : null;
      world.reviewResult = reviewOf({
        assessedOn: r.assessedOn,
        today: r.today,
        before: r.before,
        now: r.now,
        priceBefore: r.priceBefore,
        priceNow: r.priceNow,
        estimateShift: estimate,
        profitShift: profitShiftOf({ recent: world.recentProfit, assumedOn: world.assumedOn, acknowledged: world.acknowledged }),
      });
    });
    const reviewed = () => {
      if (!world.reviewResult) throw new Error("Erst prüfen");
      return world.reviewResult;
    };
    Step("ist die Bewertung zu prüfen", () => {
      expect(needsReview(reviewed())).toBe(true);
    });
    Step("ist die Bewertung nicht zu prüfen", () => {
      expect(needsReview(reviewed())).toBe(false);
    });
    Step("gilt sie als überfällig", () => {
      expect(reviewed().overdue).toBe(true);
    });
    Step("nennt die Prüfung diese Verschiebungen:", (_ctx, rows: Rows) => {
      expect(reviewed().changes).toEqual(rows.map((r) => r.Verschiebung));
    });
    Step("meldet die Prüfung einen Kursrückgang um etwa {prozent}", (_ctx, value: number) => {
      expect(Math.abs(reviewed().priceDrop! - value)).toBeLessThan(ABOUT);
    });
    Step("die Gewinnschätzung der Analysten lautet:", (_ctx, rows: Rows) => {
      world.trend = rows.map((r) => ({
        period: r.Geschäftsjahr === "laufendes" ? "0y" : "+1y",
        analysts: parseNumber(r.Analysten!),
        current: parseNumber(r.heute!),
        daysAgo: {
          7: parseMaybe(r["vor 7 Tagen"]!),
          30: parseMaybe(r["vor 30 Tagen"]!),
          60: parseMaybe(r["vor 60 Tagen"]!),
          90: parseMaybe(r["vor 90 Tagen"]!),
        },
      }));
    });
    Step("meldet die Prüfung eine Verschiebung der Schätzung um etwa {prozent} über {zahl} Tage", (_ctx, value: number, days: number) => {
      expect(Math.abs(reviewed().estimateShift!.shift - value)).toBeLessThan(ABOUT);
      expect(reviewed().estimateShift!.days).toBe(days);
    });

    // Rangliste und Bewertungslauf aus dem Datenbestand (7.1, 3.8, 5.3, 7.5): dieselben Funktionen wie Rangliste und Aktienseite.
    Step("in der Watchlist stehen ruhige Unternehmen zu diesen Kursen:", (_ctx, rows: Rows) => {
      for (const r of rows) {
        const stock = quietStock(r.Titel!);
        database().saveRawCloses(stock.id, [{ date: "2026-12-14", close: parseNumber(r.Kurs!) }]);
        if (r["bewertet am"] !== "–") assessOn(stock, parseDate(r["bewertet am"]!));
      }
    });
    Step("die Rangliste am {datum} erstellt wird", (_ctx, date: string) => {
      if (world.bondYield !== null) database().setReferenceRate(BOND_KEY, world.bondYield, date);
      world.ranking = rankWatchlist(database(), date);
      world.candidates = world.ranking.candidates.map((r) => r.stock.id);
    });
    const ranked = () => {
      if (!world.ranking) throw new Error("Erst die Rangliste erstellen");
      return world.ranking;
    };
    Step("steht die Rangliste in dieser Reihenfolge:", (_ctx, rows: Rows) => {
      expect(ranked().rows.map((r) => r.stock.id)).toEqual(rows.map((r) => r.Titel));
      for (const [i, r] of rows.entries()) {
        const row = ranked().rows[i]!;
        expect(Math.abs(row.valuation.returns!.base! - parsePercent(r.Rendite!))).toBeLessThan(ABOUT);
        expect(row.valuation.complete ? "ja" : "nein").toBe(r.vollständig);
        expect(row.doubtful ? "ja" : "nein").toBe(r.zweifelhaft);
      }
    });
    Step("liegt {titel} als erster Titel unter der Hürde von {prozent}", (_ctx, id: string, hurdle: number) => {
      expect(ranked().hurdle).toBeCloseTo(hurdle, 9);
      expect(ranked().rows[ranked().firstBelow]?.stock.id).toBe(id);
    });
    Step("liegt kein Titel unter der Hürde", () => {
      expect(ranked().firstBelow).toBe(-1);
    });
    Step("zählt die Nachricht nach dem Abgleich am {datum} {titel} als fällige Prüfung", (_ctx, date: string, id: string) => {
      expect(RUECKFLUSSRENDITE.dueReviews!(database(), date, new Map(), FIRST_USER_ID)).toEqual([id]);
    });
    Step("ist als Nächstes {titel} zu bewerten", (_ctx, id: string) => {
      expect(ranked().next?.stock.id).toBe(id);
    });
    Step("die Bewertung von {titel} wird am {datum} unverändert gespeichert", (_ctx, id: string, date: string) => {
      const db = database();
      const unchanged = db.manualInputs(id).map((input) => ({ key: input.key as InputKey, value: input.value }));
      assessOn(db.stock(id)!, date, unchanged);
    });
    Step("ist kein Titel zu prüfen", () => {
      expect(ranked().toReview).toEqual([]);
    });
    Step("tragen die Werte von Hand von {titel} weiter den {datum}", (_ctx, id: string, date: string) => {
      const days = new Set(
        database()
          .manualInputs(id)
          .map((input) => input.updatedAt.slice(0, 10)),
      );
      expect([...days]).toEqual([date]);
    });
    Step("sind genau diese Titel zu prüfen:", (_ctx, rows: Rows) => {
      expect(ranked().toReview.map((r) => r.stock.id)).toEqual(rows.map((r) => r.Titel));
    });
    Step("zählt die Navigation {zahl} offene Bewertungen", (_ctx, count: number) => {
      expect(ranked().open).toBe(count);
    });

    Step("das ruhige Unternehmen berichtet in {titel}", (_ctx, currency: string) => {
      world.company = { ...world.company, reportingCurrency: currency, priceCurrency: currency };
      database().saveFxRates("2026-01-02", { [currency]: 1.1 });
    });
    Step("die Inflationsprognose beträgt für {titel} {prozent}", (_ctx, currency: string, value: number) => {
      database().setReferenceRate(`inflation:${currency}`, value, "2026-10-01");
    });
    Step("das ruhige Unternehmen notiert am {datum} zu {zahl}", (_ctx, date: string, price: number) => {
      database().saveRawCloses(quietStock(world.company.id).id, [{ date, close: price }]);
    });
    Step("es wird am {datum} bewertet", (_ctx, date: string) => {
      assessOn(quietStock(world.company.id), date);
    });
    Step("es wird am {datum} mit einem Rückflussniveau von {zahl} bewertet", (_ctx, date: string, level: number) => {
      assessOn(quietStock(world.company.id), date, [{ key: "payoutLevel", value: level }]);
    });
    Step("für Faktor {zahl} ist ein Urteil von {prozent} gespeichert", (_ctx, factor: number, value: number) => {
      database().setManualInput(quietStock(world.company.id).id, `risk.${factorByNumber(factor)}`, value);
    });
    Step("am {datum} teilt es seine Aktien im Verhältnis {zahl} zu 1", (_ctx, date: string, ratio: number) => {
      database().saveSplits(quietStock(world.company.id).id, [{ date, ratio }]);
    });
    Step(
      "der Anbieter kennt das Quartal bis {datum} und einen Börsenwert von {zahl} Aktien, der letzte Abschluss endet am {datum}",
      (_ctx, providerQuarter: string, shares: number, lastReport: string) => {
        const { id } = quietStock(world.company.id);
        const price = database().latestPrice(id)!;
        database().setListing(id, { marketCap: shares * price.close, providerQuarter, lastReport }, price.date);
      },
    );
    Step("am {datum} bestätigt jemand die Zahlen mit dem Geschäftsbericht", (_ctx, date: string) => {
      const { id } = quietStock(world.company.id);
      database().saveFundamentals(id, world.years, "eodhd");
      confirmData(database(), database().stock(id)!, date);
    });
    Step(
      "am {datum} findet Gemini im Geschäftsbericht umgerechnet dieselben Zahlen, je Schein {zahl} Aktien",
      async (_ctx, date: string, perReceipt: number) => {
        const { id } = quietStock(world.company.id);
        database().saveFundamentals(id, world.years, "eodhd");
        const last = world.years.at(-1)!;
        const title = database().stock(id)!;
        await checkWithReport(database(), title, new Date(`${date}T12:00:00Z`), async () => ({
          figures: {
            found: true,
            document: "Geschäftsbericht",
            documentUrl: null,
            sourceType: "annual_report",
            fiscalYearEnd: title.lastReport!,
            currency: title.reportingCurrency,
            netIncomeMillions: null,
            dilutedSharesMillions: (last.shares! * perReceipt) / 1e6,
            basicSharesMillions: null,
            sharesOutstandingMillions: null,
            dilutedEps: last.epsDiluted! / perReceipt,
            dividendDeclaredPerShare: last.dividendPerShare! / perReceipt,
            dividendPaidPerShare: null,
            dividendsPaidMillions: null,
            dividendCurrency: null,
            sharesPerDepositaryReceipt: perReceipt === 1 ? null : perReceipt,
            remarks: null,
          },
          model: "gemini",
          usage: { inputTokens: 0, outputTokens: 0 },
        }));
      },
    );
    Step(
      "der Anbieter meldet je Quartal {zahl} Gewinn bis {datum}, im Geschäftsjahr bis {datum} waren es {zahl}",
      (_ctx, perQuarter: number, newest: string, yearEnd: string, lastYear: number) => {
        const ends = [9, 6, 3, 0].map((months) => {
          const day = new Date(`${newest.slice(0, 7)}-01T00:00:00Z`);
          day.setUTCMonth(day.getUTCMonth() - months + 1, 0);
          return day.toISOString().slice(0, 10);
        });
        const answer = {
          Highlights: { RevenueTTM: 40 * perQuarter, ProfitMargin: 0.1 },
          Financials: {
            Income_Statement: {
              quarterly: Object.fromEntries(ends.map((end) => [end, { netIncome: perQuarter }])),
              yearly: { [yearEnd]: { netIncome: lastYear } },
            },
          },
        };
        database().saveRawDocument(quietStock(world.company.id).id, FUNDAMENTALS_KIND, JSON.stringify(answer));
      },
    );
    Step("die Bewertung am {datum} aus dem Datenbestand gerechnet wird", (_ctx, date: string) => {
      // Neue Abschlüsse aus „in den Geschäftsjahren gilt“ ersetzen die gespeicherten, wie beim Abgleich.
      const stock = quietStock(world.company.id);
      database().saveFundamentals(stock.id, world.years, "eodhd");
      world.run = computeValuation(database(), database().stock(stock.id)!, date);
      world.proposals = world.run.proposals;
      world.valuation = world.run.valuation;
      world.reviewResult = world.run.review;
    });
    const run = () => {
      if (!world.run) throw new Error("Erst die Bewertung aus dem Datenbestand rechnen");
      return world.run;
    };
    Step("nennt ein Hinweis {string}", (_ctx, text: string) => {
      expect(run().proposals.notes.some((n) => n.includes(text))).toBe(true);
    });
    Step("gelten die Zahlen als zweifelhaft", () => {
      expect(doubtfulNumbers(run().valuation, run().proposals)).not.toBeNull();
    });
    Step("gelten die Zahlen nicht als zweifelhaft", () => {
      expect(doubtfulNumbers(run().valuation, run().proposals)).toBeNull();
    });
    Step("beträgt der Inflationsabstand {prozent}", (_ctx, value: number) => {
      expect(run().valuation.inflationGap).toBeCloseTo(value, 9);
    });
    Step("beträgt die innere Rendite in der Berichtswährung etwa {prozent}", (_ctx, value: number) => {
      expect(Math.abs(run().valuation.localReturn! - value)).toBeLessThan(ABOUT);
    });
    Step("beträgt die vergleichbare innere Rendite etwa {prozent}", (_ctx, value: number) => {
      expect(Math.abs(run().valuation.returns!.base! - value)).toBeLessThan(ABOUT);
    });

    Step(
      "das ruhige Unternehmen zahlte von {zahl} bis {zahl} jedes Jahr eine Dividende von {zahl}",
      (_ctx, from: number, to: number, value: number) => {
        const id = quietStock(world.company.id).id;
        const years = Array.from({ length: to - from + 1 }, (_, i) => from + i);
        database().saveDividends(id, [
          ...(database().dividends(id) ?? []),
          ...years.map((year) => ({ date: `${year}-05-15`, value, currency: "EUR", period: "Annual" })),
        ]);
      },
    );
    Step("am {datum} zahlte es eine Sonderdividende von {zahl}", (_ctx, date: string, value: number) => {
      const id = quietStock(world.company.id).id;
      database().saveDividends(id, [...(database().dividends(id) ?? []), { date, value, currency: "EUR", period: "Special" }]);
    });
    Step("gelten die Zahlen als zweifelhaft: {string}", (_ctx, reason: string) => {
      expect(doubtfulNumbers(run().valuation, run().proposals)).toBe(reason);
    });

    // Formular der Aktienseite (3.8, 10.3): dieselbe Prüfung wie Speichern und die Vorschau beim Tippen.
    Step("im Formular eingetragen wird:", (_ctx, rows: Rows) => {
      const p = proposed();
      const fields = Object.fromEntries(rows.map((r) => [inputKey(r.Eingabe!), r.Wert ?? ""]));
      const result = evaluateFields(
        fields,
        p.values,
        world.price || null,
        world.inflationGap,
        p.details.earningsLevel,
        p.details.payoutEarningsLevel ?? null,
        p.standIns,
      );
      if ("error" in result) world.formError = result.error;
      else world.valuation = result;
    });
    Step("wird die Eingabe abgelehnt: {string}", (_ctx, message: string) => {
      expect(world.formError).toBe(message);
    });

    // Portfolio aus dem Datenbestand (7.1, 7.3, 7.4): dieselbe Rechnung wie die Portfolio-Seite.
    let holding: { profile: string; shares: Map<string, number>; cash: number } | null = null;
    Step(
      "ein Portfolio im Profil {string} hält {zahl} Stück {titel} und {zahl} € bar",
      (_ctx, profile: string, count: number, id: string, cash: number) => {
        holding = { profile, shares: new Map([[id, count]]), cash };
      },
    );
    Step("ein Portfolio im Profil {string} hält {zahl} € bar", (_ctx, profile: string, cash: number) => {
      holding = { profile, shares: new Map(), cash };
    });
    Step("die Daten von {titel} hat niemand bestätigt", (_ctx, id: string) => {
      world.unconfirmed.add(id);
    });
    Step("hebt das Portfolio {titel} mit dem Grund {string} nicht an", (_ctx, id: string, reason: string) => {
      expect(loaded().view.rows.find((r) => r.id === id)).toMatchObject({ action: "halten", change: 0, reason });
    });
    Step("nennt das Portfolio als nicht bestätigt: {string}", (_ctx, ids: string) => {
      expect(loaded().view.unconfirmed.join(", ")).toBe(ids);
    });
    Step("das Portfolio am {datum} gerechnet wird", (_ctx, date: string) => {
      if (!holding) throw new Error("Erst ein Portfolio anlegen");
      const db = database();
      const id = db.createPortfolio("Szenario", holding.profile, "hand", {}, "rueckflussrendite", holding.cash);
      db.replaceHoldings(id, { cashEur: holding.cash, otherEur: 0, shares: holding.shares });
      for (const stock of db.stocks({ includeStockpile: true })) if (!world.unconfirmed.has(stock.id)) confirmData(db, stock, date);
      world.portfolio = loadPortfolio(db, db.portfolio(id)!, date);
    });
    const loaded = () => {
      if (!world.portfolio) throw new Error("Erst das Portfolio rechnen");
      return world.portfolio;
    };
    Step("schlägt das Portfolio für {titel} {string} vor", (_ctx, id: string, action: string) => {
      expect(loaded().view.rows.find((r) => r.id === id)?.action).toBe(action);
    });
    Step("kommt {titel} im Portfolio nicht vor", (_ctx, id: string) => {
      expect(loaded().view.rows.some((r) => r.id === id)).toBe(false);
    });
    Step("kosten die vorgeschlagenen Käufe zusammen {zahl} €", (_ctx, euro: number) => {
      const buys = loaded().view.rows.filter((r) => r.action === "kaufen");
      expect(buys.reduce((sum, r) => sum + r.changeEur, 0)).toBeCloseTo(euro, 6);
    });
    Step("rechnet das Portfolio nach dem Profil {string}", (_ctx, key: string) => {
      expect(loaded().choice.profile.key).toBe(key);
    });

    // Rückblick (8.1): die Schnittstelle der Strategie für vergangene Stichtage, ohne Werte von Hand und ohne Urteil.
    Step("der Rückblick es am {datum} zum Kurs {zahl} bewertet", (_ctx, date: string, price: number) => {
      world.historical = RUECKFLUSSRENDITE.scoreAt({
        stock: world.company,
        month: date.slice(0, 7),
        date,
        years: world.years,
        dividends: null,
        splits: [],
        price,
        reportingPrice: price,
        reportingFx: 1,
        inflationGap: world.inflationGap,
      });
    });
    const historical = () => {
      if (!world.historical) throw new Error("Erst im Rückblick bewerten");
      return world.historical;
    };
    Step("beträgt die Kennzahl im Rückblick etwa {prozent}", (_ctx, value: number) => {
      const h = historical();
      if (!("metric" in h)) throw new Error(`Im Rückblick übergangen: ${h.skipped}`);
      expect(Math.abs(h.metric - value)).toBeLessThan(ABOUT);
    });
    Step("beträgt der Risikowert im Rückblick {prozent}", (_ctx, value: number) => {
      const h = historical();
      if (!("metric" in h)) throw new Error(`Im Rückblick übergangen: ${h.skipped}`);
      expect(h.riskScore).toBeCloseTo(value, 9);
    });
    Step("fällt der Titel im Rückblick als unplausibel heraus", () => {
      expect(historical()).toEqual({ skipped: "unplausibel" });
    });

    portfolioSteps(Step, () => ({ target: world.target!, orders: world.orders }));
  },
  reset,
);
