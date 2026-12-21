// Die Oberfläche zeigt nur Daten des Nutzers (ADR 0003). Watchlists, Portfolios, Bestand und Depots lesen die Methoden der
// Datenbank ohne Angabe für alle Nutzer, wie Abgleich und Neurechnen es brauchen; in `src/app` muss deshalb jeder Aufruf den
// Nutzer nennen, und ein Portfolio nach Kennung kommt über `ownPortfolio` (src/app/session.ts), das den Besitzer prüft.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(import.meta.dirname, "../..");

const withoutComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

function appSources(): { path: string; text: string }[] {
  return readdirSync(join(ROOT, "src/app"), { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file))
    .map((file) => ({ path: join("src/app", file), text: withoutComments(readFileSync(join(ROOT, "src/app", file), "utf8")) }));
}

/** Aufrufe, die ohne Nutzer alle Nutzer meinen; erlaubte Stellen mit Grund. */
const RULES: { name: string; pattern: RegExp; allowed?: Record<string, string> }[] = [
  { name: "portfolios() ohne Nutzer", pattern: /\.portfolios\(\s*\)/ },
  { name: "watchlistIds ohne Nutzer", pattern: /\.watchlistIds\(\s*[^,()]*\)/ },
  { name: "searchStocks ohne Nutzer", pattern: /\.searchStocks\([^,()]*,[^,()]*\)/ },
  {
    name: "heldStockIds() ohne Nutzer",
    pattern: /\.heldStockIds\(\s*\)/,
    allowed: { "src/app/abgleich/page.tsx": "Betrieb: wie viele Titel der Abgleich für alle Nutzer aktuell hält" },
  },
  { name: "stocks({ watchlist }) ohne Nutzer", pattern: /\.stocks\(\{(?![^}]*\buser\b)[^}]*\bwatchlist\b[^}]*\}\)/ },
  { name: "strategyRanking ohne Nutzer", pattern: /strategyRanking\((?![^;\n]*\buser\b)[^;\n]*\)/ },
  {
    name: "rankWatchlist außerhalb von server.ts",
    pattern: /rankWatchlist\(/,
    allowed: { "src/app/server.ts": "für den Nutzer der Sitzung" },
  },
  {
    name: "portfolio(id) ohne Prüfung des Besitzers",
    pattern: /\.portfolio\(/,
    allowed: {
      "src/app/session.ts": "ownPortfolio und ownPortfolioName prüfen den Besitzer",
      "src/app/actions.ts": "nur mit der Kennung, die createPortfolio oder ownPortfolio gerade geliefert hat",
    },
  },
];

describe("Die Oberfläche nennt bei Daten eines Nutzers immer den Nutzer", () => {
  const files = appSources();
  for (const rule of RULES)
    it(rule.name, () => {
      const found = files.filter(({ path, text }) => !(path in (rule.allowed ?? {})) && rule.pattern.test(text)).map(({ path }) => path);
      expect(found).toEqual([]);
    });

  it("erkennt die verbotenen Aufrufe", () => {
    const hits = (code: string) => RULES.filter((rule) => rule.pattern.test(code)).map((rule) => rule.name);
    expect(hits("db.watchlistIds(strategy.id)")).toEqual(["watchlistIds ohne Nutzer"]);
    expect(hits("db.watchlistIds(strategy.id, user.id)")).toEqual([]);
    expect(hits("db.stocks({ watchlist: s.id })")).toEqual(["stocks({ watchlist }) ohne Nutzer"]);
    expect(hits("db.stocks({ watchlist: s.id, user: p.userId })")).toEqual([]);
    expect(hits("strategyRanking(db, strategy, today())")).toEqual(["strategyRanking ohne Nutzer"]);
    expect(hits("strategyRanking(db, strategy, day, undefined, user.id)")).toEqual([]);
    expect(hits("db.searchStocks(query, 40)")).toEqual(["searchStocks ohne Nutzer"]);
  });
});
