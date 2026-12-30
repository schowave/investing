import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DIVIDENDENRENDITE } from "../strategies/dividendenrendite/index.ts";
import { strategyHead } from "../strategies/document.ts";
import { readDocument, readScenarios } from "./documents.ts";
import { headingId, renderMarkdown, renderResearch, researchLanguage } from "./markdown.ts";

describe("Markdown der Dokumente", () => {
  it("nimmt die erste Überschrift als Titel und verankert die Abschnitte", () => {
    const doc = renderMarkdown("# Titel\n\nText\n\n## 1. Kurzfassung\n\n### 4.5 Quote\n\n## Ohne Nummer\n\n## Ohne Nummer\n");
    expect(doc.title).toBe("Titel");
    expect(doc.html).not.toContain("<h1");
    expect(doc.html).toContain('<h2 id="abschnitt-1">1. Kurzfassung</h2>');
    expect(doc.html).toContain('<h3 id="abschnitt-4-5">4.5 Quote</h3>');
    expect(doc.headings).toEqual([
      { level: 2, text: "1. Kurzfassung", id: "abschnitt-1" },
      { level: 3, text: "4.5 Quote", id: "abschnitt-4-5" },
      { level: 2, text: "Ohne Nummer", id: "ohne-nummer" },
      { level: 2, text: "Ohne Nummer", id: "ohne-nummer-2" },
    ]);
  });

  it("gibt Überschriften im Inhaltsverzeichnis ohne Markdown-Zeichen aus", () => {
    const doc = renderMarkdown("## 3. Rückfluss `R0` und **Deckel**\n");
    expect(doc.headings).toEqual([{ level: 2, text: "3. Rückfluss R0 und Deckel", id: "abschnitt-3" }]);
    expect(doc.html).toContain("<code>R0</code>");
  });

  it("bildet Anker aus Datumsüberschriften ohne sie für Abschnittsnummern zu halten", () => {
    expect(headingId("22.11.2026 · Version 1.0 · Ausgangsfassung")).toBe("22-11-2026-version-1-0-ausgangsfassung");
    expect(headingId("Änderungen für Größe")).toBe("aenderungen-fuer-groesse");
    expect(headingId("···")).toBe("abschnitt");
  });

  it("gibt rohes HTML als Text aus und lässt keine gefährlichen Links durch", () => {
    const doc = renderMarkdown('<script>alert(1)</script>\n\n[Klick](javascript:alert(1)) <b onclick="x">fett</b>');
    expect(doc.html).not.toContain("<script>");
    expect(doc.html).toContain("&lt;script&gt;");
    expect(doc.html).not.toContain('href="javascript:');
    expect(doc.html).not.toContain("<b ");
    expect(doc.title).toBeNull();
  });

  it("setzt Tabellen in einen scrollbaren Rahmen und Formeln in Formelblöcke", () => {
    const doc = renderMarkdown("| A | B |\n| - | - |\n| 1 | 2 |\n\n```\nr = a < b\n```\n");
    expect(doc.html).toContain('<div class="scroll"><table>');
    expect(doc.html).toContain("</table></div>");
    expect(doc.html).toContain('<pre class="formula"><code>r = a &lt; b\n</code></pre>');
  });

  it("liest die Strategie aus docs/ und rendert sie mit Titel, Version und Inhaltsverzeichnis", () => {
    const markdown = readDocument("strategien/rueckflussrendite/STRATEGIE.md", join(import.meta.dirname, "..", ".."));
    const doc = renderMarkdown(markdown);
    expect(doc.title).toContain("Rückflussrendite");
    expect(strategyHead(markdown)).not.toBeNull();
    expect(doc.headings.filter((h) => h.level === 2).map((h) => h.id)).toEqual(Array.from({ length: 11 }, (_, i) => `abschnitt-${i + 1}`));
  });

  it("liest die Szenarien einer Strategie in der Reihenfolge der Dateien, ohne Ordner keine", () => {
    const root = join(import.meta.dirname, "..", "..");
    const files = readScenarios(DIVIDENDENRENDITE, root);
    expect(files.map((f) => f.slug)).toEqual(["dividendenrendite", "sonderdividenden", "zielportfolio", "rangliste", "rueckblick"]);
    expect(files[1]!.feature.sections).toEqual(["2.3"]);
    expect(readScenarios({ ...DIVIDENDENRENDITE, id: "gibt-es-nicht" }, root)).toEqual([]);
  });
});

describe("Recherche eines Einstufers", () => {
  it("erkennt die Abschnitte in jeder Schreibweise und zeigt keine Markdown-Zeichen", () => {
    for (const heading of ["### 1. Industry", "**1. Industry**  ", "1. Industry"]) {
      const html = renderResearch(
        `${heading}\n* **Pace:** Fast.\n* **State:** None.\n\n${heading.replace("1. Industry", "2. Competitive Position")}\nStrong.`,
      );
      expect(html).toContain("<h3>1. Industry</h3>");
      expect(html).toContain("<h3>2. Competitive Position</h3>");
      expect(html).toContain("<li><strong>Pace:</strong> Fast.</li>");
      expect(html).not.toMatch(/\*\*|###/);
    }
  });

  it("lässt nummerierte Aufzählungen und einfachen Text stehen", () => {
    expect(renderResearch("1. The first finding ends here.\n2. The second one too.")).toContain("<ol>");
    expect(renderResearch("Industry: Iron ore.\nPosition: Strong.")).toBe("<p>Industry: Iron ore.<br>\nPosition: Strong.</p>\n");
  });

  it("gibt rohes HTML als Text aus, lädt keine Bilder und öffnet Links in einem neuen Tab", () => {
    const html = renderResearch("<script>x</script> ![a](https://example.org/a.png) [b](https://example.org) [c](javascript:x)");
    expect(html).not.toMatch(/<script|<img|href="javascript/);
    expect(html).toContain('<a href="https://example.org" target="_blank" rel="noreferrer">b</a>');
  });

  it("hält ein deutsches Datum am Zeilenanfang nicht für einen Abschnitt und erkennt die Sprache", () => {
    const german = "### 1. Branche\nDer Markt wächst.\n\n7. Dezember 2026\nDie Aktie fiel.";
    expect(renderResearch(german).match(/<h3>/g)).toHaveLength(1);
    expect(researchLanguage(german)).toBe("de");
    expect(researchLanguage("### 1. Industry\nThe pace of change is slow.")).toBe("en");
  });
});
