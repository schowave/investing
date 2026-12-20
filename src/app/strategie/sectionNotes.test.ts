import { describe, expect, it } from "vitest";
import { STRATEGIES } from "../../strategies/index.ts";
import { readDocument, readScenarios } from "../documents.ts";
import { renderMarkdown, splitAtHeadings } from "../markdown.ts";
import { ruleSections, sectionNotes } from "./sectionNotes.ts";

describe("Abschnitte aus der Zeile „Regel:“", () => {
  it("liest Nummern bis zur nächsten fetten Angabe, ohne Prozente und Dezimalzahlen", () => {
    expect(ruleSections("- **Regel:** Strategie 3.4 und 3.5, offene Frage 11.25.")).toEqual(["3.4", "3.5", "11.25"]);
    expect(ruleSections("- **Regel:** Abschnitt 2.2. **Vorher:** Umschichtung 4 mal")).toEqual(["2.2"]);
    expect(ruleSections("- **Regel:** Abschnitte 1 und 2: zehn Titel, je 10 %, Kurs 3,09 GBP")).toEqual(["1", "2"]);
    expect(ruleSections("- **Regel:** alle.")).toEqual([]);
    expect(ruleSections("ohne Regel")).toEqual([]);
  });
});

describe("Beispiele und Änderungen je Abschnitt", () => {
  const changelog = [
    "# Protokoll",
    "",
    "## 25.11.2026 · verworfen · Basislimits",
    "",
    "- **Regel:** Strategie 7.3, offene Frage 11.4.",
    "",
    "## 22.11.2026 · Version 1.0 · Ausgangsfassung",
    "",
    "- **Regel:** Strategie 7.3.",
  ].join("\n");
  const feature = {
    name: "Profile",
    description: [],
    sections: ["7.3"],
    scenarios: [{ name: "Fokussiert", description: [], steps: [] }],
    rules: [],
  };

  it("ordnet Szenarien und Einträge den Ankern zu, jüngste Änderung zuerst", () => {
    const notes = sectionNotes([{ slug: "profile", feature }], changelog);
    expect(notes.get("abschnitt-7-3")).toEqual({
      examples: [{ slug: "profile", feature: "Profile", scenarios: ["Fokussiert"] }],
      changes: [
        { id: "25-11-2026-verworfen-basislimits", date: "25.11.2026", title: "verworfen · Basislimits" },
        { id: "22-11-2026-version-1-0-ausgangsfassung", date: "22.11.2026", title: "Version 1.0 · Ausgangsfassung" },
      ],
    });
    expect(notes.get("abschnitt-11-4")?.examples).toEqual([]);
  });

  it("verweist nur auf Anker, die es im Dokument und im Protokoll gibt", () => {
    for (const strategy of STRATEGIES) {
      const doc = renderMarkdown(readDocument(strategy.document));
      const sections = new Set(doc.headings.map((h) => h.id));
      const changes = new Set(renderMarkdown(readDocument(strategy.changelog)).headings.map((h) => h.id));
      const notes = sectionNotes(readScenarios(strategy), readDocument(strategy.changelog));
      for (const [id, note] of notes) {
        if (note.examples.length > 0) expect(sections, `${strategy.id}: ${id}`).toContain(id);
        for (const change of note.changes) expect(changes).toContain(change.id);
      }
    }
  });
});

describe("HTML in Abschnitte teilen", () => {
  it("beginnt jedes Stück mit seiner Überschrift und verliert nichts", () => {
    const html = renderMarkdown("Vorwort\n\n## 1. Eins\n\nText\n\n### 1.1 Teil\n\nMehr\n\n## Ohne Nummer\n").html;
    const parts = splitAtHeadings(html);
    expect(parts.map((p) => p.id)).toEqual([null, "abschnitt-1", "abschnitt-1-1", "ohne-nummer"]);
    expect(parts.map((p) => p.html).join("")).toBe(html);
  });
});

describe("Beispiele je Regel", () => {
  it("ordnet die Szenarien einer Regel nur ihren Abschnitten zu", () => {
    const scenario = (name: string) => ({ name, description: [], steps: [] });
    const feature = {
      name: "Wachstum",
      description: [],
      sections: ["4.1", "4.2"],
      scenarios: [],
      rules: [
        { name: "Wachsender Gewinn", sections: ["4.1"], description: [], scenarios: [scenario("A")] },
        { name: "Schrumpfender Gewinn", sections: ["4.2"], description: [], scenarios: [scenario("B")] },
        { name: "Ohne Abschnitt", sections: [], description: [], scenarios: [scenario("C")] },
      ],
    };
    const notes = sectionNotes([{ slug: "wachstum", feature }], "");
    expect(notes.get("abschnitt-4-1")?.examples[0]?.scenarios).toEqual(["A", "C"]);
    expect(notes.get("abschnitt-4-2")?.examples[0]?.scenarios).toEqual(["B", "C"]);
  });
});
