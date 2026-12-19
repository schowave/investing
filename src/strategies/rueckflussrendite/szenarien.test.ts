// Schritte zu den Szenarien der Rückflussrendite (docs/strategien/rueckflussrendite/szenarien/). Sie rufen dieselben
// Rechenfunktionen wie die Bewertung (src/strategies/rueckflussrendite/calc) und das Profil wie der tägliche Lauf (`profileFor` mit Hürde).

import { join } from "node:path";
import { expect } from "vitest";
import { isCandidate, type Proposal, proposals, type Stock, type TargetPortfolio, targetPortfolio } from "../../portfolio/target.ts";
import { parseNumber, parsePercent, portfolioSteps, type Rows, runScenarios } from "../../test/scenarios.ts";
import { profileFor } from "../index.ts";
import {
  assessRisk,
  comparableReturn,
  defaultProbability,
  dividendLevel,
  dividendWasCut,
  earningsLevel,
  historicalGrowth,
  innerReturn,
  levelFromAverage,
  RISK_FACTOR_IDS,
  RISK_FACTORS,
  type RiskAssessment,
  type RiskRatings,
  riskClass,
} from "./calc/index.ts";
import { RUECKFLUSSRENDITE } from "./index.ts";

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
  candidates: string[];
  target: TargetPortfolio | null;
  orders: Proposal[];
};

const reset = () => {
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
    candidates: [],
    target: null,
    orders: [],
  };
};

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
    Step("das Zielportfolio berechnet wird", () => {
      world.target = targetPortfolio(world.stocks, profile());
      world.orders = proposals(world.stocks, world.target);
    });
    portfolioSteps(Step, () => ({ target: world.target!, orders: world.orders }));
  },
  reset,
);
