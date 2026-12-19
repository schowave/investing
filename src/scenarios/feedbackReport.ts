// Offene Rückmeldungen zu Szenarien als Text für den Skill `szenario-rueckmeldungen`: je Rückmeldung das Szenario, wie es heute
// in der Datei steht, damit das Einarbeiten ohne die Oberfläche auskommt.

import type { ScenarioFeedback } from "../data/db.ts";
import type { Feature } from "./gherkin.ts";
import { allScenarios } from "./gherkin.ts";

/** Thema einer Strategie mit seinem Dateinamen-Kürzel, wie es `readScenarios` liefert. */
interface FeatureFile {
  slug: string;
  feature: Feature;
}

function scenarioText(file: FeatureFile | undefined, name: string | null): string[] {
  if (!file) return ["  (Thema gibt es nicht mehr)"];
  if (name === null) return [`  Thema „${file.feature.name}“, Abschnitte ${file.feature.sections.join(", ")}`];
  const scenario = allScenarios(file.feature).find((s) => s.name === name);
  if (!scenario) return [`  (Szenario „${name}“ gibt es nicht mehr; umbenannt oder entfernt)`];
  return scenario.steps.flatMap((step) => [`    ${step.keyword} ${step.text}`, ...step.table.map((row) => `      | ${row.join(" | ")} |`)]);
}

/** Rückmeldungen mit Kopf (Nummer, Strategie, Thema, Urteil, Verfasser, Version) und dem Szenario dazu. */
export function feedbackReport(items: readonly ScenarioFeedback[], filesOf: (strategy: string) => readonly FeatureFile[]): string {
  if (items.length === 0) return "Keine Rückmeldungen.";
  return items
    .map((item) => {
      const file = filesOf(item.strategy).find((f) => f.slug === item.feature);
      return [
        `#${item.id} · ${item.strategy}/${item.feature}${item.scenario ? ` · „${item.scenario}“` : " · ganzes Thema"} · ${item.verdict} · ${item.author}, ${item.createdAt.slice(0, 10)}, Version ${item.version} · ${item.status}`,
        ...(item.text ? [`  Rückmeldung: ${item.text}`] : []),
        ...scenarioText(file, item.scenario),
        ...(item.answer ? [`  Antwort: ${item.answer}`] : []),
      ].join("\n");
    })
    .join("\n\n");
}
