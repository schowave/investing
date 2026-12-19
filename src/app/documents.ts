// Dokumente aus `docs/`, die die Oberfläche zeigt. Im Image liegen sie unter /app/docs (siehe Dockerfile).

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { byFileNumber, type Feature, parseFeature } from "../scenarios/gherkin.ts";
import { STRATEGIES, type Strategy } from "../strategies/index.ts";

/** Dokument oder Änderungsprotokoll einer Strategie; andere Dateien aus `docs/` zeigt die Oberfläche nicht. */
export type DocumentName = Strategy["document"] | Strategy["changelog"];

const SHOWN = new Set<string>(STRATEGIES.flatMap((s) => [s.document, s.changelog]));

export function readDocument(name: DocumentName, root: string = process.cwd()): string {
  if (!SHOWN.has(name)) throw new Error(`Kein Dokument einer Strategie: ${name}`);
  return readFileSync(join(root, "docs", name), "utf8");
}

/** Eine Funktionalität aus den Szenarien einer Strategie; `slug` ist der Dateiname ohne Nummer und Endung. */
export interface ScenarioFile {
  slug: string;
  feature: Feature;
}

/** Szenarien einer Strategie aus `docs/strategien/<id>/szenarien/`, in der Reihenfolge der Dateinamen. */
export function readScenarios(strategy: Strategy, root: string = process.cwd()): ScenarioFile[] {
  const dir = join(root, "docs", "strategien", strategy.id, "szenarien");
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".feature"))
    .sort(byFileNumber)
    .map((f) => ({ slug: f.replace(/^\d+-/, "").replace(/\.feature$/, ""), feature: parseFeature(readFileSync(join(dir, f), "utf8")) }));
}
