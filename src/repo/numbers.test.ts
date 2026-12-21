// Zahlen für Menschen laufen über `src/numbers.ts` (oder `src/app/format.ts`, das darauf aufbaut): deutsch, mit echtem
// Minuszeichen. `toFixed` und `toLocaleString` schreiben „2.85“ oder „-3,6 %“; erlaubt sind sie nur, wo eine Maschine liest.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "../..");

/** Erlaubte Stellen mit Grund. */
const ALLOWED: Record<string, string> = {
  "src/numbers.ts": "die Formatierung selbst",
  "src/app/aktie/charts.tsx": "Koordinaten der SVG-Pfade",
};

function sources(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
    .map((file) => join(dir, file));
}

describe("Zahlen für Menschen", () => {
  it("formatiert nur über src/numbers.ts", () => {
    const found = sources("src")
      .filter((path) => !(path in ALLOWED))
      .flatMap((path) =>
        readFileSync(join(ROOT, path), "utf8")
          .split("\n")
          .flatMap((line, i) => (/\.(toFixed|toLocaleString)\(/.test(line) ? [`${path}:${i + 1}`] : [])),
      );
    expect(found).toEqual([]);
  });
});
