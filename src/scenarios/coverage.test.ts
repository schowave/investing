import { describe, expect, it } from "vitest";
import { ruleSections, uncoveredRules } from "./coverage.ts";
import { parseFeature } from "./gherkin.ts";

const doc = `# Strategie

## 1. Kurzfassung

Text ohne Regel.

## 2. Regeln

### 2.1 Rendite

**Regel.** Eins.

**Regel.** Noch eine im selben Abschnitt.

### 2.2 Ziel

**Begründung.** keine Regel

## 3. Grenzen

**Regel.** Drei.
`;

describe("Abdeckung der Regeln durch Szenarien", () => {
  it("findet Abschnitte mit „**Regel.**“ je einmal", () => {
    expect(ruleSections(doc)).toEqual([
      { number: "2.1", title: "Rendite" },
      { number: "3", title: "Grenzen" },
    ]);
  });

  it("zählt einen Abschnitt als belegt, wenn er oder sein Oberabschnitt genannt ist", () => {
    const feature = (sections: string) => parseFeature(`Funktionalität: f\nAbschnitte: ${sections}\nSzenario: s\nDann x`);
    expect(uncoveredRules(doc, [feature("2.1")]).map((s) => s.number)).toEqual(["3"]);
    expect(uncoveredRules(doc, [feature("2"), feature("3")])).toEqual([]);
    expect(uncoveredRules(doc, []).map((s) => s.number)).toEqual(["2.1", "3"]);
  });
});
