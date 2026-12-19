// Wie gut die Szenarien (BDD) die Strategien abdecken, in zwei Maßen:
//   1. Regeln: welche Abschnitte mit „**Regel.**“ im Strategie-Dokument eine Funktionalität nennt (wie src/scenarios/gherkin.test.ts).
//   2. Code: welcher Anteil des Strategie-Codes allein durch die Szenarien läuft (vitest.scenarios.config.ts, ohne Unit-Tests).
// Aufruf: mise run szenarien:abdeckung (rechnet die Abdeckung und ruft dieses Skript)

import { existsSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { z } from "zod";
import { ruleSections, uncoveredRules } from "../src/scenarios/coverage.ts";
import { allScenarios, parseFeature } from "../src/scenarios/gherkin.ts";
import { STRATEGIES } from "../src/strategies/index.ts";
import { featureFiles } from "../src/test/scenarios.ts";

const ROOT = join(import.meta.dirname, "..");
const pct = (n: number) => `${n.toFixed(1).replace(".", ",")} %`.padStart(7);

console.log("Regeln mit Szenario (Strategie-Dokument, Zeile „Abschnitte:“ der Funktionalitäten)\n");
for (const strategy of STRATEGIES) {
  const markdown = readFileSync(join(ROOT, "docs", strategy.document), "utf8");
  const features = featureFiles(join(ROOT, "docs", "strategien", strategy.id, "szenarien")).map((f) =>
    parseFeature(readFileSync(f, "utf8")),
  );
  const rules = ruleSections(markdown);
  const gaps = uncoveredRules(markdown, features);
  const scenarios = features.reduce((n, f) => n + allScenarios(f).length, 0);
  const covered = rules.length - gaps.length;
  console.log(
    `${strategy.name}: ${covered}/${rules.length} Regeln (${pct((100 * covered) / Math.max(rules.length, 1)).trim()}), ${scenarios} Szenarien`,
  );
  for (const gap of gaps) console.log(`  ohne Szenario: ${gap.number} ${gap.title}`);
}

const SUMMARY = join(ROOT, "coverage-szenarien", "coverage-summary.json");
if (!existsSync(SUMMARY)) {
  console.log("\nKein Code-Bericht: erst `mise run szenarien:abdeckung` (rechnet die Abdeckung der Szenarien).");
  process.exit(0);
}
const Metric = z.object({ total: z.number(), covered: z.number(), pct: z.number() });
const Entry = z.object({ statements: Metric, branches: Metric, functions: Metric });
const summary = z.record(z.string(), Entry).parse(JSON.parse(readFileSync(SUMMARY, "utf8")));

console.log("\nCode, der allein durch die Szenarien läuft (Anweisungen, Zweige, Funktionen)\n");
const rows = Object.entries(summary)
  .filter(([file]) => file !== "total")
  .map(([file, e]) => [relative(join(ROOT, "src"), file), e] as const)
  .sort((a, b) => a[1].statements.pct - b[1].statements.pct);
const width = Math.max(...rows.map(([f]) => f.length));
for (const [file, e] of rows) {
  console.log(`  ${file.padEnd(width)}  ${pct(e.statements.pct)}  ${pct(e.branches.pct)}  ${pct(e.functions.pct)}`);
}
const total = summary.total!;
console.log(`  ${"gesamt".padEnd(width)}  ${pct(total.statements.pct)}  ${pct(total.branches.pct)}  ${pct(total.functions.pct)}`);
