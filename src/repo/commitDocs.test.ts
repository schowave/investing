import { describe, expect, it } from "vitest";
import {
  type CommitInput,
  commitProblems,
  isSharedCode,
  isToolCode,
  NO_EFFECT_TRAILER,
  newStrategyVersions,
  strategyOf,
  strategyVersionsFromDiff,
} from "./commitDocs.ts";

const m = (path: string) => ({ path, status: "M" });
const a = (path: string) => ({ path, status: "A" });
const d = (path: string) => ({ path, status: "D" });
const commit = (input: Partial<CommitInput>): string[] => commitProblems({ files: [], message: "Titel\n", ...input });
const FIGURES = "Median der Fenster +70 %, in 72 % der Fenster besser, Güte 0,8, Umschlag 60 %, größter Rückgang −30 %";
const NO_EFFECT = `Umbau\n\n${NO_EFFECT_TRAILER}\n`;

const RF = "src/strategies/rueckflussrendite";
const rfDoc = "docs/strategien/rueckflussrendite/STRATEGIE.md";
const rfLog = "docs/strategien/rueckflussrendite/AENDERUNGEN.md";
const rfScenario = m("docs/strategien/rueckflussrendite/szenarien/6-tausch.feature");
const code = "src/strategies/dividendenrendite/index.ts";
const doc = "docs/strategien/dividendenrendite/STRATEGIE.md";
const log = "docs/strategien/dividendenrendite/AENDERUNGEN.md";
const imprint = (v: string, id = "dividendenrendite") => `src/strategies/${id}/imprints/strategie-${v}.json`;
const scenario = m("docs/strategien/dividendenrendite/szenarien/2-sonderdividenden.feature");

describe("Einordnung der Pfade", () => {
  it("ordnet Code im Ordner seiner Strategie zu; Tests, Abdrücke, Werkzeuge und gemeinsame Dateien nicht", () => {
    expect(strategyOf(code)).toBe("dividendenrendite");
    expect(strategyOf(`${RF}/calc/risk.ts`)).toBe("rueckflussrendite");
    expect(strategyOf(`${RF}/valuation/run.ts`)).toBe("rueckflussrendite");
    expect(strategyOf(`${RF}/judgement/factors.ts`)).toBe("rueckflussrendite");
    expect(strategyOf("src/strategies/momentum/rules/score.ts")).toBe("momentum");
    for (const path of [
      "src/strategies/dividendenrendite/index.test.ts",
      imprint("1.1"),
      imprint("1.0", "rueckflussrendite"),
      "src/strategies/index.ts",
      `${RF}/judgement/jev.ts`,
      `${RF}/valuation/forwardLog.ts`,
      "src/portfolio/target.ts",
    ])
      expect(strategyOf(path), path).toBeNull();
  });

  it("kennt Werkzeuge und gemeinsamen Code", () => {
    for (const path of [
      "src/backtest/simulate.ts",
      "scripts/backtest.ts",
      `${RF}/valuation/forwardLog.ts`,
      `${RF}/judgement/research.ts`,
      "src/portfolio/universe.ts",
      "src/portfolio/musterportfolio.ts",
    ])
      expect(isToolCode(path), path).toBe(true);
    for (const path of [
      "src/strategies/index.ts",
      "src/strategies/ranking.ts",
      "src/portfolio/target.ts",
      "src/portfolio/portfolioView.ts",
      "src/data/basis.ts",
      "src/data/currency.ts",
    ])
      expect(isSharedCode(path), path).toBe(true);
    for (const path of ["src/data/db.ts", "src/strategies/document.ts", "src/app/page.tsx", "src/portfolio/target.test.ts"]) {
      expect(isSharedCode(path), path).toBe(false);
      expect(isToolCode(path), path).toBe(false);
    }
  });
});

describe("commitProblems", () => {
  it("lässt Commits ohne Regel-Code durch", () => {
    expect(commit({ files: [m("src/app/page.tsx"), m("README.md")] })).toEqual([]);
  });

  it("verlangt bei Regel-Code das eigene Dokument; Spezifikation oder fremdes Dokument genügen nicht", () => {
    expect(commit({ files: [m(code)] })[0]).toContain(doc);
    expect(commit({ files: [m(`${RF}/calc/risk.ts`), m("docs/SPEZIFIKATION.md"), rfScenario] })).toHaveLength(1);
    expect(commit({ files: [m(code), m(rfDoc), scenario] })).toHaveLength(1);
    expect(commit({ files: [m(code), m(doc), scenario] })).toEqual([]);
    expect(commit({ files: [m(`${RF}/calc/risk.ts`), m(rfDoc), rfScenario] })).toEqual([]);
    expect(commit({ files: [m(code)], message: NO_EFFECT })).toEqual([]);
  });

  it("verlangt bei Werkzeugen die Spezifikation oder ein Strategie-Dokument", () => {
    expect(commit({ files: [m("scripts/forward.ts")] })[0]).toContain("Werkzeug");
    expect(commit({ files: [m("scripts/forward.ts"), m("docs/SPEZIFIKATION.md")] })).toEqual([]);
    expect(commit({ files: [m("src/backtest/run.ts"), m(rfDoc)] })).toEqual([]);
    expect(commit({ files: [m(`${RF}/judgement/jev.ts`), m("docs/SPEZIFIKATION.md")] })).toEqual([]);
  });

  it("nimmt die Kennzeichnung ohne Wirkung an, aber nicht in einer Kommentarzeile", () => {
    const files = [m(`${RF}/calc/risk.ts`), m(rfDoc)];
    expect(commit({ files, message: `Umbau\n\n${NO_EFFECT_TRAILER}: nur umbenannt\n` })).toEqual([]);
    expect(commit({ files, message: `Umbau\n# ${NO_EFFECT_TRAILER}\n` })).toHaveLength(1);
    expect(commit({ files, message: `Umbau\n; ${NO_EFFECT_TRAILER}\n`, commentChar: ";" })).toHaveLength(1);
    const scissors = `Umbau\n# ------------------------ >8 ------------------------\n${NO_EFFECT_TRAILER}\n`;
    expect(commit({ files, message: scissors })).toHaveLength(1);
  });

  it("lässt Merges und fixup/squash durch, prüft aber Reverts", () => {
    const files = [m(`${RF}/calc/risk.ts`), rfScenario];
    expect(commit({ files, merge: true })).toEqual([]);
    for (const message of ["fixup! z", "squash! z"]) expect(commit({ files, message })).toEqual([]);
    expect(commit({ files, message: 'Revert "y"' })).toHaveLength(1);
  });

  it("verlangt bei neuer VERSION Dokument, Protokoll, den Abdruck genau dieser Version und alle Kennzahlen", () => {
    const versions = { rueckflussrendite: "1.1" };
    const problems = commit({
      files: [m(`${RF}/index.ts`), m(rfDoc), a(imprint("1.2", "rueckflussrendite"))],
      strategyVersions: versions,
    }).join(" ");
    expect(problems).toContain(rfLog);
    expect(problems).toContain("strategie-1.1.json ist nicht neu");
    expect(problems).toContain("Median, besser, Güte, Umschlag, Rückgang");
    expect(
      commit({
        files: [m(`${RF}/index.ts`), m(rfDoc), m(rfLog), a(imprint("1.1", "rueckflussrendite")), rfScenario],
        message: `Neue Regel\n\n${FIGURES}\n`,
        strategyVersions: versions,
      }),
    ).toEqual([]);
    expect(
      commit({
        files: [m(code), m(doc), m(log), a(imprint("1.2")), scenario],
        strategyVersions: { dividendenrendite: "1.2" },
        message: `Neu\n\n${FIGURES}\n`,
      }),
    ).toEqual([]);
  });

  it("lehnt gelöschte Abdrücke ab und verlangt bei neu geschriebenem Abdruck eine neue Version oder die Kennzeichnung", () => {
    expect(commit({ files: [d(imprint("1.0", "rueckflussrendite"))], message: NO_EFFECT })[0]).toContain("gelöscht");
    expect(commit({ files: [m(imprint("1.1"))] })[0]).toContain("ohne dass die Version steigt");
    expect(commit({ files: [m(imprint("1.1"))], message: NO_EFFECT })).toEqual([]);
  });

  it("verlangt bei Regeländerung mit Wirkung oder neuer Version ein Szenario der Strategie", () => {
    const missing = (problems: string[]) => problems.filter((p) => p.includes("kein Szenario"));
    expect(missing(commit({ files: [m(code), m(doc)] }))[0]).toContain("docs/strategien/dividendenrendite/szenarien/");
    expect(missing(commit({ files: [m(`${RF}/calc/risk.ts`), m(rfDoc)] }))[0]).toContain("docs/strategien/rueckflussrendite/szenarien/");
    // Neue Version auch ohne Code im Ordner, und auch mit Kennzeichnung: Eine neue Version hat immer Wirkung.
    expect(missing(commit({ files: [m(log)], strategyVersions: { dividendenrendite: "1.2" }, message: NO_EFFECT }))).toHaveLength(1);
    // Ein Szenario einer anderen Strategie oder eine andere Datei im Ordner genügt nicht.
    expect(missing(commit({ files: [m(code), m(doc), rfScenario] }))).toHaveLength(1);
    expect(missing(commit({ files: [m(code), m(doc), m("docs/strategien/dividendenrendite/szenarien/LIESMICH.md")] }))).toHaveLength(1);
    expect(commit({ files: [m(code), m(doc), a("docs/strategien/dividendenrendite/szenarien/4-neu.feature")] })).toEqual([]);
    // Ohne Wirkung, nur Szenarien oder nur Schritte: kein Zwang.
    expect(commit({ files: [m(code)], message: NO_EFFECT })).toEqual([]);
    expect(commit({ files: [scenario, m("src/strategies/dividendenrendite/szenarien.test.ts")] })).toEqual([]);
  });

  it("verlangt bei gemeinsamem Code der Strategien ein Dokument und ein Szenario irgendeiner Strategie", () => {
    for (const shared of [m("src/strategies/index.ts"), m("src/portfolio/target.ts")]) {
      const problems = commit({ files: [shared] });
      expect(problems).toHaveLength(2);
      expect(problems.join(" ")).toContain("Gemeinsamer Code");
      expect(commit({ files: [shared, m(doc), scenario] })).toEqual([]);
      expect(commit({ files: [shared, m(rfDoc), rfScenario] })).toEqual([]);
      expect(commit({ files: [shared], message: NO_EFFECT })).toEqual([]);
    }
    expect(commit({ files: [m("src/strategies/index.test.ts")] })).toEqual([]);
  });
});

describe("strategyVersionsFromDiff", () => {
  it("liest neue Versionen je Strategie aus dem Diff", () => {
    const diff = [
      "diff --git a/src/strategies/dividendenrendite/index.ts b/src/strategies/dividendenrendite/index.ts",
      '-export const VERSION = "1.1";',
      '+export const VERSION = "1.2";',
      "diff --git a/src/strategies/momentum/index.ts b/src/strategies/momentum/index.ts",
      "+// nur ein Kommentar",
      "diff --git a/src/strategies/rueckflussrendite/index.ts b/src/strategies/rueckflussrendite/index.ts",
      '+export const VERSION = "1.1";',
    ].join("\n");
    expect(strategyVersionsFromDiff(diff)).toEqual({ dividendenrendite: "1.2", rueckflussrendite: "1.1" });
    expect(strategyVersionsFromDiff("")).toEqual({});
  });
});

describe("newStrategyVersions", () => {
  it("lässt Versionen weg, deren Abdruck es schon gab", () => {
    const existed = (path: string) => path === "src/strategies/rueckflussrendite/imprints/strategie-1.0.json";
    expect(newStrategyVersions({ rueckflussrendite: "1.0", dividendenrendite: "1.2" }, existed)).toEqual({ dividendenrendite: "1.2" });
    expect(newStrategyVersions({ rueckflussrendite: "1.1" }, existed)).toEqual({ rueckflussrendite: "1.1" });
  });
});
