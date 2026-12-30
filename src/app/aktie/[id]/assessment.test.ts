import { describe, expect, it } from "vitest";
import type { JudgedFactor } from "../../../strategies/rueckflussrendite/judgement/factors.ts";
import { allSet, factorViews, historyLines, nearestLevel, openBases, researchSection, riskDrivers } from "./assessment.ts";

const LADDER = [
  { value: -0.1, text: "Bonus" },
  { value: 0, text: "erfüllt" },
  { value: 0.15, text: "Abzug" },
];
const levels = { moat: LADDER, management: LADDER, situation: LADDER } as unknown as Record<JudgedFactor, typeof LADDER>;

const RESEARCH = `1. Industry
Slow industry.

2. Competitive position
Strong brand.
Second line.

3. Management
**Nothing found.**`;

describe("nearestLevel", () => {
  it("nimmt die nächste Stufe, bei gleichem Abstand die mildere", () => {
    expect(nearestLevel(LADDER, -0.08)?.text).toBe("Bonus");
    expect(nearestLevel(LADDER, 0.075)?.text).toBe("erfüllt");
    expect(nearestLevel(LADDER, 0.1)?.text).toBe("Abzug");
    expect(nearestLevel([], 0)).toBeNull();
  });
});

describe("researchSection", () => {
  it("findet den Abschnitt des Faktors bis zum nächsten", () => {
    expect(researchSection(RESEARCH, "moat")).toBe("Strong brand.\nSecond line.");
    expect(researchSection(RESEARCH, "management")).toBe("**Nothing found.**");
    expect(researchSection(`## 6. Current situation\nTakeover offer.`, "situation")).toBe("Takeover offer.");
  });

  it("gibt null ohne Recherche, ohne Abschnitt oder bei leerem Abschnitt", () => {
    expect(researchSection(null, "moat")).toBeNull();
    // Ein deutsches Datum am Zeilenanfang ist kein neuer Abschnitt.
    const german =
      "### 6. Aktuelle Lage\nGewinnwarnung.\n**7. Dezember 2026:** Übernahmeangebot.\n\n### 7. Kapital und Effizienz\nCET1 15 %.";
    expect(researchSection(german, "situation")).toBe("Gewinnwarnung.\n**7. Dezember 2026:** Übernahmeangebot.");
    expect(researchSection(german, "financing")).toBe("CET1 15 %.");
    expect(researchSection(RESEARCH, "dependencies")).toBeNull();
    expect(researchSection("1. Industry\n\n2. Competitive position\nx", "sector")).toBeNull();
  });
});

describe("factorViews", () => {
  const views = factorViews({
    factors: ["moat", "management", "situation"],
    values: { moat: 0, situation: 0.1 },
    sources: { moat: { origin: "Opus", note: "Opus-Einschätzung", date: "2026-11-25" } },
    proposals: {
      moat: { value: -0.075, confidence: 0.9, probabilities: { "0": 0.75, "1": 0.25, "2": 0 }, reason: "Starke Marke." },
      management: { value: 0, confidence: 0.5, probabilities: {} },
      situation: { value: 0.1, confidence: 0.8, probabilities: {} },
    },
    levels,
    research: RESEARCH,
  });

  it("stellt offene unsichere zuerst, dann Abzüge, sichere zuletzt", () => {
    expect(views.map((v) => v.factor)).toEqual(["management", "situation", "moat"]);
    expect(views.map((v) => v.safe)).toEqual([false, false, true]);
  });

  it("nennt Herkunft, Stufe in Worten, Abweichung und den Abschnitt der Recherche", () => {
    const moat = views.find((v) => v.factor === "moat")!;
    expect(moat).toMatchObject({ value: 0, origin: "Opus", setOn: "2026-11-25", level: { text: "erfüllt" }, deviates: true });
    expect(moat.proposal).toMatchObject({ reason: "Starke Marke.", level: { text: "Bonus" } });
    expect(moat.ladder.map((step) => step.probability)).toEqual([0.75, 0.25, 0]);
    expect(moat.research).toBe("Strong brand.\nSecond line.");
    const situation = views.find((v) => v.factor === "situation")!;
    expect(situation).toMatchObject({ origin: "Zahlen", note: null, deviates: false });
    expect(situation.ladder.every((step) => step.probability === null)).toBe(true);
    const management = views.find((v) => v.factor === "management")!;
    expect(management).toMatchObject({ value: undefined, origin: null, level: null, research: "**Nothing found.**" });
  });

  it("kommt ohne Vorschlag aus", () => {
    const [view] = factorViews({ factors: ["moat"], values: {}, sources: {}, proposals: {}, levels, research: null });
    expect(view).toMatchObject({ proposal: null, safe: false, deviates: false, research: null });
    // Die Stufen stehen trotzdem da, ohne Wahrscheinlichkeiten.
    expect(view!.ladder).toEqual(levels.moat.map((level) => ({ ...level, probability: null })));
  });
});

describe("riskDrivers", () => {
  it("ordnet die Beiträge absteigend, lässt Nullen weg und markiert Ersatzabzüge", () => {
    expect(riskDrivers(["a", "b", "c", "d"], { a: 0.05, b: 0, d: -0.1 }, { c: 0.2 })).toEqual([
      { id: "c", value: 0.2, standIn: true },
      { id: "a", value: 0.05, standIn: false },
      { id: "d", value: -0.1, standIn: false },
    ]);
  });
});

describe("openBases", () => {
  const build = (values: Partial<Record<JudgedFactor, number>>, confidence: number) =>
    factorViews({
      factors: ["moat", "management", "situation"],
      values,
      sources: {},
      proposals: {
        moat: { value: 0.15, confidence, probabilities: {} },
        management: { value: 0.15, confidence, probabilities: {} },
        situation: { value: -0.1, confidence: 0.9, probabilities: {} },
      },
      levels,
      research: null,
    });
  const attention = (view: { safe: boolean }) => !view.safe;

  it("klappt die offenen mit unsicherem Vorschlag auf", () => {
    expect([...openBases(build({}, 0.5), attention)].sort()).toEqual(["management", "moat"]);
  });

  it("klappt ohne unsicheren Vorschlag nur den ersten offenen auf, der Aufmerksamkeit braucht", () => {
    expect([...openBases(build({}, 0.9), attention)]).toEqual(["moat"]);
    expect([...openBases(build({ moat: 0.15 }, 0.9), attention)]).toEqual(["management"]);
  });

  it("klappt nichts auf, wenn alles gesetzt ist; dann gilt die Liste zum Prüfen", () => {
    const views = build({ moat: 0.15, management: 0, situation: 0 }, 0.5);
    expect(allSet(views)).toBe(true);
    expect(openBases(views, attention).size).toBe(0);
    expect(allSet(build({ moat: 0 }, 0.5))).toBe(false);
  });
});

describe("historyLines", () => {
  const base = factorViews({
    factors: ["moat"],
    values: { moat: -0.035 },
    sources: { moat: { origin: "von Hand", note: "eigene", date: "2026-12-20" } },
    proposals: { moat: { value: -0.035, confidence: 0.8, probabilities: {} } },
    levels,
    research: null,
    history: {
      moat: [
        { value: -0.035, origin: "von Hand", note: "eigene", date: "2026-12-20" },
        { value: null, origin: "von Hand", note: "", date: "2026-12-01" },
        { value: 0, origin: "Opus", note: "Opus-Einschätzung", date: "2026-11-25" },
      ],
    },
  })[0]!;

  it("ordnet Werte von Hand und Vorschlag nach dem Tag, am selben Tag den Wert von Hand oben", () => {
    expect(historyLines(base, "2026-12-20").map((line) => [line.kind, line.date, line.value])).toEqual([
      ["input", "2026-12-20", -0.035],
      ["proposal", "2026-12-20", -0.035],
      ["input", "2026-12-01", null],
      ["input", "2026-11-25", 0],
    ]);
  });

  it("zeigt ohne Verlauf den geltenden Wert und ohne alles nichts", () => {
    const legacy = { ...base, history: [], proposal: null };
    expect(historyLines(legacy, null)).toEqual([{ kind: "input", value: -0.035, origin: "von Hand", note: "eigene", date: "2026-12-20" }]);
    expect(historyLines({ ...legacy, value: undefined }, null)).toEqual([]);
  });
});
