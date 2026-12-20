// Liest die Szenarien einer Strategie (Gherkin auf Deutsch, `docs/strategien/<id>/szenarien/*.feature`) für die Oberfläche.
// Ausgeführt werden sie in den Tests (`src/strategies/<id>/szenarien.test.ts`); hier geht es nur ums Zeigen. Unterstützt ist,
// was die Szenarien brauchen: Funktionalität, Regeln und Szenarien je mit Beschreibung, Schritte und Tabellen. Szenariogrundrisse
// lehnt der Leser ab, weil die gemeinsamen Schritte sie nicht ausführen können; Beispiele stehen als Tabelle im Schritt.

export interface Step {
  keyword: "Angenommen" | "Wenn" | "Dann" | "Und" | "Aber";
  text: string;
  /** Tabelle unter dem Schritt, erste Zeile ist die Kopfzeile; leer ohne Tabelle. */
  table: string[][];
}

export interface Scenario {
  name: string;
  /** Freitext unter dem Namen, vor dem ersten Schritt. */
  description: string[];
  steps: Step[];
}

interface Rule {
  /** Kurze Überschrift ohne den Regeltext; der steht im Dokument. */
  name: string;
  /** Abschnitte des Dokuments, die die Regel belegt, aus der Klammer am Ende („Regel: Nach einer Kürzung (3.4)“). */
  sections: string[];
  /** Freitext unter dem Namen der Regel, vor dem ersten Szenario. */
  description: string[];
  scenarios: Scenario[];
}

export interface Feature {
  name: string;
  /** Freitext unter der Überschrift, ohne die Zeile „Abschnitte:“. */
  description: string[];
  /** Abschnitte des Strategie-Dokuments, auf die sich die Szenarien beziehen (Zeile „Abschnitte: 2.1, 2.3“). */
  sections: string[];
  /** Szenarien ohne Regel. */
  scenarios: Scenario[];
  rules: Rule[];
}

const STEP = /^(Angenommen|Wenn|Dann|Und|Aber) (.+)$/;
const SECTIONS = /^Abschnitte?: (.+)$/;
const RULE_SECTIONS = /^(.*?)\s*\((\d{1,2}(?:\.\d{1,2})?(?:,\s*\d{1,2}(?:\.\d{1,2})?)*)\)$/;

function header(line: string, keywords: readonly string[]): string | null {
  for (const keyword of keywords) {
    if (line.startsWith(`${keyword}:`)) return line.slice(keyword.length + 1).trim();
  }
  return null;
}

export function parseFeature(text: string): Feature {
  let feature: Feature | null = null;
  let rule: Rule | null = null;
  let scenario: Scenario | null = null;
  let step: Step | null = null;

  text.split(/\r?\n/).forEach((raw, index) => {
    const line = raw.trim();
    const fail = (message: string) => new Error(`Zeile ${index + 1}: ${message}`);
    if (line === "" || line.startsWith("#")) return;
    if (/^(Szenariogrundriss|Szenarien|Beispiele):/.test(line))
      throw fail("Szenariogrundrisse werden nicht unterstützt; Beispiele als Tabelle im Schritt");
    if (/^(Hintergrund|Grundlage|Voraussetzungen|Vorbedingungen):/.test(line)) throw fail("Hintergrund wird nicht unterstützt");
    if (line.startsWith("@")) throw fail("Markierungen werden nicht unterstützt");

    const featureName = header(line, ["Funktionalität", "Funktion"]);
    if (featureName !== null) {
      if (feature) throw fail("nur eine Funktionalität je Datei");
      feature = { name: featureName, description: [], sections: [], scenarios: [], rules: [] };
      return;
    }
    if (!feature) throw fail("erwartet „Funktionalität:“");
    const current: Feature = feature;

    const ruleName = header(line, ["Regel"]);
    if (ruleName !== null) {
      const numbered = RULE_SECTIONS.exec(ruleName);
      rule = numbered
        ? { name: numbered[1]!, sections: numbered[2]!.split(/,\s*/), description: [], scenarios: [] }
        : { name: ruleName, sections: [], description: [], scenarios: [] };
      current.rules.push(rule);
      scenario = null;
      step = null;
      return;
    }
    const scenarioName = header(line, ["Szenario", "Beispiel"]);
    if (scenarioName !== null) {
      scenario = { name: scenarioName, description: [], steps: [] };
      (rule ? rule.scenarios : current.scenarios).push(scenario);
      step = null;
      return;
    }
    const stepMatch = STEP.exec(line);
    if (stepMatch) {
      if (!scenario) throw fail("Schritt außerhalb eines Szenarios");
      step = { keyword: stepMatch[1] as Step["keyword"], text: stepMatch[2]!, table: [] };
      scenario.steps.push(step);
      return;
    }
    if (line.startsWith("|")) {
      if (!step) throw fail("Tabelle ohne Schritt");
      step.table.push(
        line
          .slice(1, line.endsWith("|") ? -1 : undefined)
          .split("|")
          .map((cell) => cell.trim()),
      );
      return;
    }
    // Freitext unter Szenario oder Regel ist eine Beschreibung, solange noch kein Schritt oder Szenario folgt.
    if (scenario) {
      if (scenario.steps.length > 0) throw fail(`unerwartete Zeile „${line}“ nach den Schritten`);
      scenario.description.push(line);
      return;
    }
    if (rule) {
      if (rule.scenarios.length > 0) throw fail(`unerwartete Zeile „${line}“`);
      rule.description.push(line);
      return;
    }
    const sections = SECTIONS.exec(line);
    if (sections) current.sections.push(...sections[1]!.split(/,\s*|\s+und\s+/).map((s) => s.trim()));
    else current.description.push(line);
  });

  if (!feature) throw new Error("Keine Funktionalität gefunden");
  return feature;
}

/** Alle Szenarien einer Funktionalität, mit und ohne Regel. */
export function allScenarios(feature: Feature): Scenario[] {
  return [...feature.scenarios, ...feature.rules.flatMap((r) => r.scenarios)];
}

/** Anker eines Szenarios auf der Seite seines Themas, z. B. „Genau 15 % gilt noch“ → `szenario-genau-15-gilt-noch`. */
export function scenarioAnchor(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/ä/g, "ae")
    .replace(/ö/g, "oe")
    .replace(/ü/g, "ue")
    .replace(/ß/g, "ss")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `szenario-${slug}`;
}

/** Reihenfolge der Szenario-Dateien nach ihrer Nummer vorn („2-…“ vor „10-…“). */
export const byFileNumber = (a: string, b: string): number => a.localeCompare(b, "de", { numeric: true });
