import { describe, expect, it } from "vitest";
import type { ScenarioFeedback } from "../data/db.ts";
import { feedbackReport } from "./feedbackReport.ts";
import { parseFeature } from "./gherkin.ts";

const feature = parseFeature(`Funktionalität: Obergrenze
  Abschnitte: 2.3
  Szenario: Genau 15 % gilt noch
    Angenommen eine Aktie notiert zu 10 EUR
    Und sie hat diese Dividenden gezahlt:
      | Zahltag    | Betrag |
      | 01.06.2026 | 1,50   |
    Dann beträgt die Dividendenrendite 15 %
`);
const files = (strategy: string) => (strategy === "dividendenrendite" ? [{ slug: "sonderdividenden", feature }] : []);
const item = (patch: Partial<ScenarioFeedback>): ScenarioFeedback => ({
  id: 1,
  strategy: "dividendenrendite",
  feature: "sonderdividenden",
  scenario: "Genau 15 % gilt noch",
  version: "1.1",
  author: "Kollege",
  verdict: "passt-nicht",
  text: "Eher 12 %.",
  createdAt: "2026-12-19T10:00:00Z",
  status: "offen",
  answer: null,
  answeredAt: null,
  ...patch,
});

describe("Bericht der Rückmeldungen", () => {
  it("zeigt Kopf, Rückmeldung und das Szenario mit Tabelle", () => {
    expect(feedbackReport([item({})], files)).toBe(
      [
        "#1 · dividendenrendite/sonderdividenden · „Genau 15 % gilt noch“ · passt-nicht · Kollege, 2026-12-19, Version 1.1 · offen",
        "  Rückmeldung: Eher 12 %.",
        "    Angenommen eine Aktie notiert zu 10 EUR",
        "    Und sie hat diese Dividenden gezahlt:",
        "      | Zahltag | Betrag |",
        "      | 01.06.2026 | 1,50 |",
        "    Dann beträgt die Dividendenrendite 15 %",
      ].join("\n"),
    );
  });

  it("nennt ganze Themen, verschwundene Szenarien und Themen und Antworten", () => {
    const report = feedbackReport(
      [
        item({ id: 2, scenario: null, verdict: "fehlt", text: "Rückkäufe?" }),
        item({ id: 3, scenario: "Alt" }),
        item({ id: 4, feature: "weg", text: "", status: "uebernommen", answer: "erledigt in abc123" }),
      ],
      files,
    );
    expect(report).toContain("#2 · dividendenrendite/sonderdividenden · ganzes Thema · fehlt");
    expect(report).toContain("Thema „Obergrenze“, Abschnitte 2.3");
    expect(report).toContain("(Szenario „Alt“ gibt es nicht mehr; umbenannt oder entfernt)");
    expect(report).toContain("(Thema gibt es nicht mehr)");
    expect(report).toContain("  Antwort: erledigt in abc123");
    expect(report).not.toContain("Rückmeldung: \n");
    expect(feedbackReport([], files)).toBe("Keine Rückmeldungen.");
  });
});
