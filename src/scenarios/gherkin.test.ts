import { readFileSync } from "node:fs";
import { join } from "node:path";
import { loadFeatureFromText } from "@amiceli/vitest-cucumber";
import { describe, expect, it } from "vitest";
import { STRATEGIES } from "../strategies/index.ts";
import { featureFiles } from "../test/scenarios.ts";
import { allScenarios, parseFeature } from "./gherkin.ts";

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

  Regel: Erste Regel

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
    const [scenario] = feature.rules[0]!.scenarios;
    expect(scenario!.steps.map((s) => s.keyword)).toEqual(["Angenommen", "Wenn", "Dann", "Aber"]);
    expect(scenario!.steps[0]!.table).toEqual([
      ["a", "b"],
      ["1", "2,5"],
    ]);
    expect(allScenarios(feature).map((s) => s.name)).toEqual(["Ohne Regel", "Mit Tabelle"]);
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
    expect(() => parseFeature("Funktionalität: a\nSzenario: s\nirgendwas")).toThrow(/unerwartete Zeile/);
    expect(() => parseFeature("# nur ein Kommentar")).toThrow(/Keine Funktionalität/);
  });
});

describe.each(STRATEGIES.map((s) => [s.name, s] as const))("Szenarien der Strategie %s", (_name, strategy) => {
  const dir = join(ROOT, "docs", "strategien", strategy.id, "szenarien");
  const files = featureFiles(dir);
  const headings = new Set(
    [...readFileSync(join(ROOT, "docs", strategy.document), "utf8").matchAll(/^#{2,3} (\d+(?:\.\d+)?)[. ]/gm)].map((m) => m[1]),
  );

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
      // Die Oberfläche zeigt dieselben Szenarien und Schritte, die vitest-cucumber ausführt.
      const executed = loadFeatureFromText(text, { language: "de" });
      expect(feature.name).toBe(executed.name);
      const executedScenarios = [...executed.scenarii, ...executed.rules.flatMap((r) => r.scenarii)];
      expect(allScenarios(feature).map((s) => [s.name, s.steps.map((st) => st.text)])).toEqual(
        executedScenarios.map((s) => [s.description, s.steps.map((st) => st.details)]),
      );
    },
  );
});
