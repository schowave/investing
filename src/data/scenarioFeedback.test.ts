import { describe, expect, it } from "vitest";
import { Database } from "./db.ts";

const entry = {
  strategy: "dividendenrendite",
  feature: "sonderdividenden",
  scenario: "Genau 15 % gilt noch",
  version: "1.1",
  author: "Kollege",
  verdict: "passt-nicht" as const,
  text: "Ab 12 % würde ich schon zweifeln.",
};

describe("Rückmeldungen zu Szenarien", () => {
  it("speichert offen, filtert nach Strategie, Thema und Status und beantwortet", () => {
    const db = new Database(":memory:");
    const first = db.addScenarioFeedback(entry, "2026-12-19T10:00:00Z");
    const second = db.addScenarioFeedback({ ...entry, feature: "zielportfolio", scenario: null, verdict: "fehlt" }, "2026-12-19T11:00:00Z");
    db.addScenarioFeedback({ ...entry, strategy: "rueckflussrendite", feature: "tausch" }, "2026-12-19T12:00:00Z");

    expect(db.scenarioFeedback({ strategy: "dividendenrendite" }).map((f) => f.id)).toEqual([second, first]);
    expect(db.scenarioFeedback({ strategy: "dividendenrendite", feature: "sonderdividenden" })).toMatchObject([
      { id: first, status: "offen", answer: null, scenario: "Genau 15 % gilt noch" },
    ]);
    expect(db.scenarioFeedback()).toHaveLength(3);

    expect(db.answerScenarioFeedback(first, "uebernommen", "Obergrenze auf 12 % gesenkt (Version 1.2).", "2026-12-20T09:00:00Z")).toBe(
      true,
    );
    expect(db.answerScenarioFeedback(999, "abgelehnt", "gibt es nicht")).toBe(false);
    expect(db.scenarioFeedback({ status: "offen" }).map((f) => f.id)).not.toContain(first);
    expect(db.scenarioFeedback({ status: "uebernommen" })).toMatchObject([
      { id: first, answer: "Obergrenze auf 12 % gesenkt (Version 1.2).", answeredAt: "2026-12-20T09:00:00Z" },
    ]);
    db.close();
  });
});
