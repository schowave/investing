// Gemeinsamer Code behandelt jede Strategie gleich (docs/strategien/README.md): keine Kennung einer Strategie als fester Text und
// keine Abfrage wie `strategy.id === "…"`. Was eine Strategie mehr zeigt, trägt sie als Erweiterung ein (Schlüssel ohne
// Anführungszeichen in `watchlistView.tsx`, `vorrat/stockpileView.tsx`, `vorrat/source.ts`). Dazu greifen `src/portfolio/`,
// `src/notify/` und die gemeinsamen Dateien in `src/strategies/` auf eine Strategie nur über das Verzeichnis (`src/strategies/index.ts`) zu.

import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { STRATEGY_IDS } from "../strategies/ids.ts";

const ROOT = join(import.meta.dirname, "../..");

/** Erlaubte Stellen mit Grund. */
const ALLOWED: Record<string, string> = {
  "src/strategies/ids.ts": "die Liste der Kennungen selbst",
  "src/data/schema.ts": "Vorgabewert älterer Zeilen; ändern hieße die Tabelle neu aufbauen",
};

function sources(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
    .map((file) => join(dir, file));
}

const strategyFolder = (path: string) => STRATEGY_IDS.some((id) => path.startsWith(`src/strategies/${id}/`));
const withoutComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

describe("Gemeinsamer Code und die Strategien", () => {
  it("nennt keine Kennung einer Strategie als festen Text", () => {
    const literal = new RegExp(`["'\`](${STRATEGY_IDS.join("|")})["'\`]`);
    const found = [...sources("src"), ...sources("scripts")]
      .filter((path) => !strategyFolder(path) && !path.startsWith("src/test/") && !(path in ALLOWED))
      .filter((path) => literal.test(withoutComments(readFileSync(join(ROOT, path), "utf8"))));
    expect(found).toEqual([]);
  });

  it("greift aus src/portfolio, src/notify und den gemeinsamen Dateien in src/strategies nur über das Verzeichnis zu", () => {
    const folder = new RegExp(`from "(\\.{1,2}/)*(strategies/)?(${STRATEGY_IDS.join("|")})/`);
    const shared = [
      ...sources("src/portfolio"),
      ...sources("src/notify"),
      ...readdirSync(join(ROOT, "src/strategies"))
        .filter((file) => /\.ts$/.test(file) && !/\.test\.ts$/.test(file))
        .map((file) => `src/strategies/${file}`),
    ].filter((path) => path !== "src/strategies/index.ts");
    const found = shared.filter((path) => folder.test(readFileSync(join(ROOT, path), "utf8")));
    expect(found.map((path) => relative(ROOT, join(ROOT, path)))).toEqual([]);
  });
});
