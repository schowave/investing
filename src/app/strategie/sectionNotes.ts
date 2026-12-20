// Was das Dokument einer Strategie unter jedem Abschnitt verlinkt: die Szenarien, die sich auf ihn beziehen (Zeile
// „Abschnitte:“ der Funktionalität), und die Einträge des Änderungsprotokolls, deren Zeile „Regel:“ ihn nennt.

import type { ScenarioFile } from "../documents.ts";
import { renderMarkdown } from "../markdown.ts";

/** Szenarien einer Funktionalität, die einen Abschnitt belegen. */
interface SectionExamples {
  slug: string;
  feature: string;
  scenarios: string[];
}

/** Ein Eintrag des Änderungsprotokolls; `id` ist sein Anker auf der Seite „Änderungen“. */
interface SectionChange {
  id: string;
  date: string;
  title: string;
}

export interface SectionNote {
  examples: SectionExamples[];
  changes: SectionChange[];
}

/** Anker eines Abschnitts wie in `headingId`: „6.1“ → `abschnitt-6-1`, „7“ → `abschnitt-7`. */
const anchor = (section: string): string => `abschnitt-${section.replace(".", "-")}`;

/**
 * Abschnittsnummern aus der Zeile „Regel:“ eines Protokolleintrags, bis zur nächsten fetten Angabe („**Vorher:**“).
 * „Strategie 3.4 und 3.5, offene Frage 11.25“ → 3.4, 3.5, 11.25; „alle“ nennt keinen. Prozentwerte zählen nicht.
 */
export function ruleSections(entry: string): string[] {
  const rule = /\*\*Regel:\*\*([^*]*)/.exec(entry);
  if (!rule) return [];
  const numbers = rule[1]!.matchAll(/(?<![\d.,])(\d{1,2}(?:\.\d{1,2})?)(?!\d|[.,]\d|\s*%)/g);
  return [...new Set([...numbers].map((m) => m[1]!))];
}

function noteFor(notes: Map<string, SectionNote>, id: string): SectionNote {
  let note = notes.get(id);
  if (!note) {
    note = { examples: [], changes: [] };
    notes.set(id, note);
  }
  return note;
}

/** Beispiele und Änderungen je Abschnitt, nach Anker; das Protokoll bleibt in seiner Reihenfolge (jüngste zuerst). */
export function sectionNotes(scenarios: readonly ScenarioFile[], changelog: string): Map<string, SectionNote> {
  const notes = new Map<string, SectionNote>();
  for (const { slug, feature } of scenarios) {
    // Eine Regel mit Abschnitten belegt nur diese; Szenarien ohne solche Regel gelten für alle Abschnitte der Funktionalität.
    const bySection = new Map<string, string[]>();
    const add = (sections: readonly string[], names: string[]) => {
      for (const section of sections) bySection.set(section, [...(bySection.get(section) ?? []), ...names]);
    };
    add(
      feature.sections,
      feature.scenarios.map((s) => s.name),
    );
    for (const rule of feature.rules) {
      add(
        rule.sections.length > 0 ? rule.sections : feature.sections,
        rule.scenarios.map((s) => s.name),
      );
    }
    for (const [section, names] of bySection) {
      if (names.length > 0) noteFor(notes, anchor(section)).examples.push({ slug, feature: feature.name, scenarios: names });
    }
  }
  // Überschriften zweiter Ordnung sind die Einträge; ihre Anker vergibt `renderMarkdown` wie auf der Seite „Änderungen“.
  const headings = renderMarkdown(changelog).headings.filter((h) => h.level === 2);
  const entries = changelog.split(/^## /m).slice(1);
  entries.forEach((entry, i) => {
    const heading = headings[i];
    if (!heading) return;
    const [date = "", ...rest] = heading.text.split(" · ");
    const change = { id: heading.id, date, title: rest.join(" · ") || heading.text };
    for (const section of ruleSections(entry)) noteFor(notes, anchor(section)).changes.push(change);
  });
  return notes;
}
