// Welche Regeln eines Strategie-Dokuments Szenarien haben. Eine Regel ist ein Abschnitt mit „**Regel.**“; belegt ist er, wenn
// eine Funktionalität ihn in der Zeile „Abschnitte:“ nennt (oder seinen übergeordneten Abschnitt, z. B. „5“ für 5.1).

import type { Feature } from "./gherkin.ts";

export interface RuleSection {
  number: string;
  title: string;
}

/** Abschnitte mit einer Regel, in der Reihenfolge des Dokuments. */
export function ruleSections(markdown: string): RuleSection[] {
  const result: RuleSection[] = [];
  let current: RuleSection | null = null;
  for (const line of markdown.split("\n")) {
    const heading = /^#{2,3} (\d+(?:\.\d+)?)\.? (.+)$/.exec(line);
    if (heading) current = { number: heading[1]!, title: heading[2]!.trim() };
    else if (current && line.startsWith("**Regel.**") && result.at(-1) !== current) result.push(current);
  }
  return result;
}

/** Regeln ohne Szenario. */
export function uncoveredRules(markdown: string, features: readonly Feature[]): RuleSection[] {
  const named = new Set(features.flatMap((f) => f.sections));
  return ruleSections(markdown).filter((s) => !named.has(s.number) && !named.has(s.number.split(".")[0]!));
}
