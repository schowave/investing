import { readFileSync } from "node:fs";
import { join } from "node:path";
import { loadFeatureFromText } from "@amiceli/vitest-cucumber";
import { describe, expect, it } from "vitest";
import { STRATEGIES } from "../strategies/index.ts";
import { featureFiles } from "../test/scenarios.ts";
import { uncoveredRules } from "./coverage.ts";
import { allScenarios, byFileNumber, parseFeature } from "./gherkin.ts";

const ROOT = join(import.meta.dirname, "../..");

describe("parseFeature", () => {
  it("liest Funktionalität, Abschnitte, Beschreibung, Regeln, Szenarien, Schritte und Tabellen", () => {
    const feature = parseFeature(`# language: de
Funktionalität: Probe
  Abschnitte: 2.1, 2.3 und 7.4
  Freitext darunter.

  Szenario: Ohne Regel
    Angenommen etwas
    Dann gilt es

  Regel: Erste Regel (2.1, 7.4)

    Beispiel: Mit Tabelle
      Angenommen diese Zahlen:
        | a | b   |
        | 1 | 2,5 |
      Wenn gerechnet wird
      Dann stimmt es
      Aber nicht mehr
`);
    expect(feature.name).toBe("Probe");
    expect(feature.sections).toEqual(["2.1", "2.3", "7.4"]);
    expect(feature.description).toEqual(["Freitext darunter."]);
    expect(feature.scenarios.map((s) => s.name)).toEqual(["Ohne Regel"]);
    expect(feature.rules).toHaveLength(1);
    expect(feature.rules[0]).toMatchObject({ name: "Erste Regel", sections: ["2.1", "7.4"] });
    const [scenario] = feature.rules[0]!.scenarios;
    expect(scenario!.steps.map((s) => s.keyword)).toEqual(["Angenommen", "Wenn", "Dann", "Aber"]);
    expect(scenario!.steps[0]!.table).toEqual([
      ["a", "b"],
      ["1", "2,5"],
    ]);
    expect(allScenarios(feature).map((s) => s.name)).toEqual(["Ohne Regel", "Mit Tabelle"]);
  });

  it("liest Freitext unter Regel und Szenario als Beschreibung", () => {
    const feature = parseFeature(
      "Funktionalität: a\nRegel: r\n  Warum es die Regel gibt.\n  Szenario: s\n    Was das Beispiel zeigt.\n    Dann x\n",
    );
    expect(feature.rules[0]!.description).toEqual(["Warum es die Regel gibt."]);
    expect(feature.rules[0]!.scenarios[0]!.description).toEqual(["Was das Beispiel zeigt."]);
  });

  it.each([
    ["Szenariogrundriss: x", /Szenariogrundrisse/],
    ["Hintergrund:", /Hintergrund/],
    ["@markiert", /Markierungen/],
  ])("lehnt %s ab", (line, message) => {
    expect(() => parseFeature(`Funktionalität: x\n${line}`)).toThrow(message);
  });

  it("meldet Aufbaufehler mit Zeile", () => {
    expect(() => parseFeature("Szenario: zu früh")).toThrow(/Zeile 1: erwartet „Funktionalität:“/);
    expect(() => parseFeature("Funktionalität: a\nFunktionalität: b")).toThrow(/Zeile 2: nur eine/);
    expect(() => parseFeature("Funktionalität: a\nDann etwas")).toThrow(/Schritt außerhalb/);
    expect(() => parseFeature("Funktionalität: a\n| x |")).toThrow(/Tabelle ohne Schritt/);
    expect(() => parseFeature("Funktionalität: a\nSzenario: s\nDann x\nirgendwas")).toThrow(
      /unerwartete Zeile „irgendwas“ nach den Schritten/,
    );
    expect(() => parseFeature("Funktionalität: a\nRegel: r\nSzenario: s\nDann x\n\n")).not.toThrow();
    expect(() => parseFeature("# nur ein Kommentar")).toThrow(/Keine Funktionalität/);
  });
});

/**
 * Regeln ohne Szenario, festgeschrieben: Eine neue Regel im Dokument bringt ihr Szenario mit (die Liste wächst nicht), und eine
 * geschlossene Lücke wird hier gestrichen (die Liste schrumpft nur). Die Seite „Szenarien“ zeigt dieselbe Liste.
 */
const KNOWN_GAPS: Record<string, string[]> = {};

describe.each(STRATEGIES.map((s) => [s.name, s] as const))("Szenarien der Strategie %s", (_name, strategy) => {
  const dir = join(ROOT, "docs", "strategien", strategy.id, "szenarien");
  const files = featureFiles(dir);
  const headings = new Set(
    [...readFileSync(join(ROOT, "docs", strategy.document), "utf8").matchAll(/^#{2,3} (\d+(?:\.\d+)?)[. ]/gm)].map((m) => m[1]),
  );

  it("hat für jede Regel des Dokuments ein Szenario, bis auf die festgeschriebenen Lücken", () => {
    const markdown = readFileSync(join(ROOT, "docs", strategy.document), "utf8");
    const uncovered = uncoveredRules(
      markdown,
      files.map((f) => parseFeature(readFileSync(f, "utf8"))),
    ).map((r) => r.number);
    expect(uncovered, "neue Regel ohne Szenario oder Lücke geschlossen: KNOWN_GAPS anpassen").toEqual(KNOWN_GAPS[strategy.id] ?? []);
  });

  it("hat Szenarien und Schritte dazu", () => {
    expect(files.length).toBeGreaterThan(0);
    expect(() => readFileSync(join(ROOT, "src", "strategies", strategy.id, "szenarien.test.ts"))).not.toThrow();
  });

  it.each(files.map((f) => [f.slice(dir.length + 1), f]))(
    "%s: verweist auf Abschnitte des Dokuments und liest sich wie im Test",
    (_file, path) => {
      const text = readFileSync(path, "utf8");
      const feature = parseFeature(text);
      expect(feature.sections.length).toBeGreaterThan(0);
      for (const section of feature.sections) expect(headings, `Abschnitt ${section}`).toContain(section);
      // Regeln sind kurze Überschriften mit ihren Abschnitten; der Regeltext und seine Werte stehen im Dokument.
      for (const rule of feature.rules) {
        expect(rule.sections, `Regel „${rule.name}“ ohne Abschnitt in Klammern`).not.toEqual([]);
        for (const section of rule.sections) expect(feature.sections, `Regel „${rule.name}“`).toContain(section);
        expect(rule.name, `Regel „${rule.name}“ nennt einen Wert`).not.toMatch(/\d\s*%/);
        expect(rule.name.length, `Regel „${rule.name}“ ist länger als eine Überschrift`).toBeLessThanOrEqual(60);
      }
      // Ohne Szenarien außerhalb von Regeln nennt die Funktionalität genau die Abschnitte ihrer Regeln.
      if (feature.scenarios.length === 0) {
        expect(new Set(feature.rules.flatMap((r) => r.sections))).toEqual(new Set(feature.sections));
      }
      // Die Oberfläche zeigt dieselben Szenarien und Schritte, die vitest-cucumber ausführt.
      const executed = loadFeatureFromText(text, { language: "de" });
      expect(feature.name).toBe(executed.name);
      const executedScenarios = [...executed.scenarii, ...executed.rules.flatMap((r) => r.scenarii)];
      expect(allScenarios(feature).map((s) => [s.name, s.steps.map((st) => st.text)])).toEqual(
        executedScenarios.map((s) => [s.description, s.steps.map((st) => st.details)]),
      );
      // Rückmeldungen und Anker hängen am Namen eines Szenarios: Er muss in seiner Funktionalität eindeutig sein.
      const names = allScenarios(feature).map((s) => s.name);
      expect(
        names.filter((name, i) => names.indexOf(name) !== i),
        "doppelte Namen von Szenarien",
      ).toEqual([]);
    },
  );
});

describe("byFileNumber", () => {
  it("ordnet Szenario-Dateien nach ihrer Nummer, nicht als Text", () => {
    expect(["10-neu.feature", "2-b.feature", "1-a.feature"].sort(byFileNumber)).toEqual(["1-a.feature", "2-b.feature", "10-neu.feature"]);
  });
});
