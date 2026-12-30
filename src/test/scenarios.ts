// Führt die Szenarien einer Strategie (`docs/<strategy.scenarios>/*.feature`) mit vitest-cucumber aus. Jede Strategie
// liefert ihre Schritte; Zahlen, Prozente und Daten schreiben die Szenarien deutsch („2,5 %“, „15.12.2026“).

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { defineParameterExpression, describeFeature, loadFeatureFromText } from "@amiceli/vitest-cucumber";
import { expect } from "vitest";
import type { Proposal, TargetPortfolio } from "../portfolio/target.ts";
import { byFileNumber, parseFeature } from "../scenarios/gherkin.ts";

export type StepFn = (name: string, fn: (ctx: unknown, ...params: never[]) => void) => void;

/** Eine Zahl mit Komma: „2,5“, „-0,3“, „100 000“ (Leerzeichen als Tausendertrenner). */
export const parseNumber = (value: string): number => Number(value.replace(/\s/g, "").replace(",", "."));
/** Prozent als Anteil: „2,5 %“ → 0.025. */
export const parsePercent = (value: string): number => parseNumber(value.replace("%", "")) / 100;
/** Datum „15.12.2026“ → „2026-12-15“. */
export const parseDate = (value: string): string => value.split(".").reverse().join("-");

let registered = false;
function registerExpressions() {
  if (registered) return;
  registered = true;
  defineParameterExpression({ name: "prozent", regexp: /-?\d+(?:,\d+)? ?%/, transformer: parsePercent });
  defineParameterExpression({ name: "zahl", regexp: /-?\d+(?:,\d+)?/, transformer: parseNumber });
  defineParameterExpression({ name: "datum", regexp: /\d{2}\.\d{2}\.\d{4}/, transformer: parseDate });
  defineParameterExpression({ name: "titel", regexp: /[A-ZÄÖÜ][\w.-]*/, transformer: (v: string) => v });
}

export function featureFiles(dir: string): string[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".feature"))
    .sort(byFileNumber)
    .map((f) => join(dir, f));
}

/**
 * Registriert jede Datei als Funktionalität. `steps` definiert die Schritte (Schlüsselwort egal: `Step`), `reset` setzt den
 * Zustand vor jedem Szenario zurück.
 */
export function runScenarios(dir: string, steps: (Step: StepFn) => void, reset: () => void): void {
  registerExpressions();
  for (const file of featureFiles(dir)) {
    const text = readFileSync(file, "utf8");
    parseFeature(text); // dieselben Grenzen wie die Oberfläche: bricht bei Grundrissen, Hintergrund, Markierungen
    const feature = loadFeatureFromText(text, { language: "de" });
    describeFeature(feature, ({ defineSteps, Scenario, Rule, BeforeEachScenario }) => {
      BeforeEachScenario(reset);
      defineSteps(({ Step }) => steps(Step as StepFn));
      for (const scenario of feature.scenarii) Scenario(scenario.description, () => {});
      for (const rule of feature.rules) {
        Rule(rule.name, ({ RuleScenario }) => {
          for (const scenario of rule.scenarii) RuleScenario(scenario.description, () => {});
        });
      }
    });
  }
}

/** Tabellenzeilen eines Schritts als Objekte mit den Spalten der Kopfzeile. */
export type Rows = Record<string, string>[];

/** Zielportfolio und Aufträge, die die gemeinsamen Schritte prüfen. */
export interface PortfolioOutcome {
  target: TargetPortfolio;
  orders: Proposal[];
}

/** Schritte zum Zielportfolio, gleich für jede Strategie; `outcome` liefert das Ergebnis des Szenarios. */
export function portfolioSteps(Step: StepFn, outcome: () => PortfolioOutcome): void {
  const weightOf = (id: string) => outcome().target.positions.find((p) => p.id === id)?.weight;
  const orderOf = (id: string) => outcome().orders.find((o) => o.id === id);
  Step("enthält das Zielportfolio:", (_ctx, rows: Rows) => {
    expect(outcome().target.positions.map((p) => p.id)).toEqual(rows.map((r) => r.Titel));
    for (const r of rows) expect(weightOf(r.Titel!)).toBeCloseTo(parsePercent(r.Gewicht!), 9);
  });
  Step("es bleiben {prozent} Bargeld", (_ctx, cash: number) => {
    expect(outcome().target.cash).toBeCloseTo(cash, 9);
  });
  Step("ist {titel} nicht im Zielportfolio", (_ctx, id: string) => {
    expect(weightOf(id)).toBeUndefined();
  });
  const sold = (_ctx: unknown, id: string) => {
    expect(orderOf(id)?.action).toBe("verkaufen");
  };
  Step("{titel} wird verkauft", sold);
  Step("wird {titel} verkauft", sold);
  const bought = (_ctx: unknown, id: string, change: number) => {
    expect(orderOf(id)?.action).toBe("kaufen");
    expect(orderOf(id)?.change).toBeCloseTo(change, 9);
  };
  Step("{titel} wird um {prozent} aufgestockt", bought);
  Step("wird {titel} um {prozent} aufgestockt", bought);
  const reduced = (_ctx: unknown, id: string, change: number) => {
    expect(orderOf(id)?.action).toBe("verkaufen");
    expect(orderOf(id)?.change).toBeCloseTo(-change, 9);
  };
  Step("{titel} wird um {prozent} verringert", reduced);
  Step("wird {titel} um {prozent} verringert", reduced);
  Step("für {titel} gibt es keinen Auftrag", (_ctx, id: string) => {
    expect(orderOf(id)).toBeUndefined();
  });
}
