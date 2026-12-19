import { describe, expect, it } from "vitest";
import {
  type CommitInput,
  commitProblems,
  isStrategyCode,
  isToolCode,
  NO_EFFECT_TRAILER,
  newVersionFromDiff,
  ownStrategyOf,
  strategyVersionsFromDiff,
} from "./commitDocs.ts";

const m = (path: string) => ({ path, status: "M" });
const a = (path: string) => ({ path, status: "A" });
const d = (path: string) => ({ path, status: "D" });
const commit = (input: Partial<CommitInput>): string[] => commitProblems({ files: [], message: "Titel\n", newVersion: null, ...input });
const rfScenario = m("docs/strategien/rueckflussrendite/szenarien/6-tausch.feature");
const FIGURES = "Median der Fenster +70 %, in 72 % der Fenster besser, Güte 0,8, Umschlag 60 %, größter Rückgang −30 %";

describe("Einordnung der Pfade", () => {
  it("trennt Regel-Code, Werkzeuge und den Rest; Tests zählen nicht", () => {
    for (const path of ["src/calc/portfolio.ts", "src/valuation/run.ts", "src/valuation/portfolioView.ts", "src/judgement/factors.ts"])
      expect(isStrategyCode(path), path).toBe(true);
    for (const path of ["src/backtest/simulate.ts", "src/valuation/forwardLog.ts", "scripts/backtest.ts"])
      expect(isToolCode(path), path).toBe(true);
    for (const path of ["src/calc/calc.test.ts", "src/valuation/strategyDocument.ts", "src/app/page.tsx"]) {
      expect(isStrategyCode(path), path).toBe(false);
      expect(isToolCode(path), path).toBe(false);
    }
  });
});

describe("commitProblems", () => {
  it("lässt Commits ohne Regel-Code durch", () => {
    expect(commit({ files: [m("src/app/page.tsx"), m("README.md")] })).toEqual([]);
  });

  it("verlangt bei Regel-Code die Strategie, die Spezifikation allein genügt nicht", () => {
    expect(commit({ files: [m("src/calc/risk.ts")] })[0]).toContain("src/calc/risk.ts");
    expect(commit({ files: [m("src/calc/risk.ts"), m("docs/SPEZIFIKATION.md"), rfScenario] })).toHaveLength(1);
    expect(commit({ files: [m("src/calc/risk.ts"), m("docs/STRATEGIE.md"), rfScenario] })).toEqual([]);
  });

  it("verlangt bei Werkzeugen eines der beiden Dokumente", () => {
    expect(commit({ files: [m("scripts/forward.ts")] })[0]).toContain("Werkzeug");
    expect(commit({ files: [m("scripts/forward.ts"), m("docs/SPEZIFIKATION.md")] })).toEqual([]);
    expect(commit({ files: [m("src/backtest/run.ts"), m("docs/STRATEGIE.md")] })).toEqual([]);
  });

  it("nimmt die Kennzeichnung ohne Wirkung an, aber nicht in einer Kommentarzeile", () => {
    const files = [m("src/calc/risk.ts"), m("docs/STRATEGIE.md")];
    expect(commit({ files, message: `Umbau\n\n${NO_EFFECT_TRAILER}: nur umbenannt\n` })).toEqual([]);
    expect(commit({ files, message: `Umbau\n# ${NO_EFFECT_TRAILER}\n` })).toHaveLength(1);
    expect(commit({ files, message: `Umbau\n; ${NO_EFFECT_TRAILER}\n`, commentChar: ";" })).toHaveLength(1);
    const scissors = `Umbau\n# ------------------------ >8 ------------------------\n${NO_EFFECT_TRAILER}\n`;
    expect(commit({ files, message: scissors })).toHaveLength(1);
  });

  it("lässt Merges und fixup/squash durch, prüft aber Reverts", () => {
    const files = [m("src/calc/risk.ts"), rfScenario];
    expect(commit({ files, merge: true })).toEqual([]);
    for (const message of ["fixup! z", "squash! z"]) expect(commit({ files, message })).toEqual([]);
    expect(commit({ files, message: 'Revert "y"' })).toHaveLength(1);
  });

  it("verlangt bei neuer Version Strategie, Protokoll, den Abdruck genau dieser Version und alle Kennzahlen", () => {
    const problems = commit({
      files: [m("src/valuation/run.ts"), m("docs/STRATEGIE.md"), a("src/valuation/imprints/strategie-1.2.json")],
      newVersion: "1.1",
    }).join(" ");
    expect(problems).toContain("STRATEGIE-AENDERUNGEN.md");
    expect(problems).toContain("strategie-1.1.json ist nicht neu");
    expect(problems).toContain("Median, besser, Güte, Umschlag, Rückgang");
    expect(
      commit({
        files: [
          m("src/valuation/run.ts"),
          m("docs/STRATEGIE.md"),
          m("docs/STRATEGIE-AENDERUNGEN.md"),
          a("src/valuation/imprints/strategie-1.1.json"),
          rfScenario,
        ],
        message: `Neue Regel\n\n${FIGURES}\n`,
        newVersion: "1.1",
      }),
    ).toEqual([]);
  });

  it("verlangt für einen neu geschriebenen Abdruck ohne neue Version die Kennzeichnung", () => {
    const files = [m("src/valuation/imprints/strategie-1.0.json"), m("src/valuation/valuation.ts"), m("docs/STRATEGIE.md"), rfScenario];
    expect(commit({ files })[0]).toContain("ohne dass die Version steigt");
    expect(commit({ files, message: `Fix\n\n${NO_EFFECT_TRAILER}\n` })).toEqual([]);
  });

  it("lehnt gelöschte Abdrücke ab", () => {
    expect(commit({ files: [d("src/valuation/imprints/strategie-1.0.json")], message: `x\n\n${NO_EFFECT_TRAILER}\n` })[0]).toContain(
      "gelöscht",
    );
  });
});

describe("newVersionFromDiff", () => {
  it("liest die neue Version aus der hinzugefügten Zeile", () => {
    expect(newVersionFromDiff('-export const STRATEGY_VERSION = "1.0";\n+export const STRATEGY_VERSION = "1.1";\n')).toBe("1.1");
    expect(newVersionFromDiff("+export const CALC_VERSION = 10;\n")).toBeNull();
    expect(newVersionFromDiff("")).toBeNull();
  });
});

describe("weitere Strategien in eigenen Ordnern", () => {
  const code = "src/strategies/dividendenrendite/index.ts";
  const doc = "docs/strategien/dividendenrendite/STRATEGIE.md";
  const log = "docs/strategien/dividendenrendite/AENDERUNGEN.md";
  const imprint = (v: string) => `src/strategies/dividendenrendite/imprints/strategie-${v}.json`;
  const scenario = m("docs/strategien/dividendenrendite/szenarien/2-sonderdividenden.feature");

  it("ordnet Pfade ihrer Strategie zu; Tests, Abdrücke, gemeinsame Dateien und die Rückflussrendite nicht", () => {
    expect(ownStrategyOf(code)).toBe("dividendenrendite");
    expect(ownStrategyOf("src/strategies/momentum/rules/score.ts")).toBe("momentum");
    for (const path of [
      "src/strategies/dividendenrendite/index.test.ts",
      imprint("1.1"),
      "src/strategies/index.ts",
      "src/strategies/rueckflussrendite/index.ts",
    ])
      expect(ownStrategyOf(path), path).toBeNull();
    expect(isStrategyCode("src/strategies/rueckflussrendite/index.ts")).toBe(true);
  });

  it("verlangt bei Regel-Code das eigene Dokument, nicht STRATEGIE.md der Rückflussrendite", () => {
    expect(commit({ files: [m(code)] })[0]).toContain(doc);
    expect(commit({ files: [m(code), m("docs/STRATEGIE.md"), scenario] })).toHaveLength(1);
    expect(commit({ files: [m(code), m(doc), scenario] })).toEqual([]);
    expect(commit({ files: [m(code)], message: `Umbau\n\n${NO_EFFECT_TRAILER}\n` })).toEqual([]);
  });

  it("verlangt bei neuer VERSION Dokument, Protokoll, den neuen Abdruck und die Kennzahlen", () => {
    const versions = { dividendenrendite: "1.2" };
    const problems = commit({ files: [m(code), m(doc)], strategyVersions: versions }).join(" ");
    expect(problems).toContain(log);
    expect(problems).toContain(imprint("1.2"));
    expect(problems).toContain("Kennzahlen");
    expect(
      commit({ files: [m(code), m(doc), m(log), a(imprint("1.2")), scenario], strategyVersions: versions, message: `Neu\n\n${FIGURES}\n` }),
    ).toEqual([]);
  });

  it("lehnt gelöschte Abdrücke ab und verlangt bei neu geschriebenem Abdruck eine neue Version oder die Kennzeichnung", () => {
    expect(commit({ files: [d(imprint("1.0"))] })[0]).toContain("gelöscht");
    expect(commit({ files: [m(imprint("1.1"))] })[0]).toContain("ohne dass die Version steigt");
    expect(commit({ files: [m(imprint("1.1"))], message: `Umbau\n\n${NO_EFFECT_TRAILER}\n` })).toEqual([]);
  });

  it("verlangt bei Regeländerung mit Wirkung oder neuer Version ein Szenario der Strategie", () => {
    const missing = (problems: string[]) => problems.filter((p) => p.includes("kein Szenario"));
    expect(missing(commit({ files: [m(code), m(doc)] }))[0]).toContain("docs/strategien/dividendenrendite/szenarien/");
    expect(missing(commit({ files: [m("src/calc/risk.ts"), m("docs/STRATEGIE.md")] }))[0]).toContain(
      "docs/strategien/rueckflussrendite/szenarien/",
    );
    expect(missing(commit({ files: [m("src/valuation/run.ts")], newVersion: "1.1" }))).toHaveLength(1);
    // Neue Version auch ohne Code im Ordner, und auch mit Kennzeichnung: Eine neue Version hat immer Wirkung.
    expect(
      missing(commit({ files: [m(log)], strategyVersions: { dividendenrendite: "1.2" }, message: `x\n\n${NO_EFFECT_TRAILER}\n` })),
    ).toHaveLength(1);
    // Ein Szenario einer anderen Strategie oder eine andere Datei im Ordner genügt nicht.
    expect(missing(commit({ files: [m(code), m(doc), rfScenario] }))).toHaveLength(1);
    expect(missing(commit({ files: [m(code), m(doc), m("docs/strategien/dividendenrendite/szenarien/LIESMICH.md")] }))).toHaveLength(1);
    expect(commit({ files: [m(code), m(doc), a("docs/strategien/dividendenrendite/szenarien/4-neu.feature")] })).toEqual([]);
    // Ohne Wirkung, nur Szenarien oder nur Schritte: kein Zwang.
    expect(commit({ files: [m(code)], message: `Umbau\n\n${NO_EFFECT_TRAILER}\n` })).toEqual([]);
    expect(commit({ files: [scenario, m("src/strategies/dividendenrendite/szenarien.test.ts")] })).toEqual([]);
  });

  it("verlangt bei gemeinsamem Code der Strategien ein Dokument und ein Szenario irgendeiner Strategie", () => {
    const shared = m("src/strategies/index.ts");
    const problems = commit({ files: [shared] });
    expect(problems).toHaveLength(2);
    expect(problems.join(" ")).toContain("Gemeinsamer Code");
    expect(commit({ files: [shared, m(doc), scenario] })).toEqual([]);
    expect(commit({ files: [shared, m("docs/STRATEGIE.md"), rfScenario] })).toEqual([]);
    expect(commit({ files: [shared], message: `Umbau\n\n${NO_EFFECT_TRAILER}\n` })).toEqual([]);
    expect(commit({ files: [m("src/strategies/index.test.ts")] })).toEqual([]);
  });

  it("liest neue Versionen je Strategie aus dem Diff, die Rückflussrendite nicht", () => {
    const diff = [
      "diff --git a/src/strategies/dividendenrendite/index.ts b/src/strategies/dividendenrendite/index.ts",
      '-export const VERSION = "1.1";',
      '+export const VERSION = "1.2";',
      "diff --git a/src/strategies/momentum/index.ts b/src/strategies/momentum/index.ts",
      "+// nur ein Kommentar",
      "diff --git a/src/strategies/rueckflussrendite/index.ts b/src/strategies/rueckflussrendite/index.ts",
      '+export const VERSION = "9.9";',
    ].join("\n");
    expect(strategyVersionsFromDiff(diff)).toEqual({ dividendenrendite: "1.2" });
    expect(strategyVersionsFromDiff("")).toEqual({});
  });
});
