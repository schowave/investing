import { defineConfig } from "vitest/config";

// Abdeckung allein durch die Szenarien (BDD): welcher Code der Strategien und des gemeinsamen Verfahrens läuft, wenn nur die
// Gherkin-Beispiele laufen. `mise run szenarien:abdeckung`; Bericht in coverage-szenarien/.
export default defineConfig({
  test: {
    include: ["src/strategies/*/szenarien.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/strategies/**/*.ts", "src/portfolio/target.ts", "src/data/payments.ts"],
      exclude: [
        "src/**/*.test.ts",
        "src/strategies/rueckflussrendite/judgement/**",
        "src/strategies/rueckflussrendite/valuation/{assessmentFile,dataChecks,forwardLog,forwardReport}.ts",
      ],
      reporter: ["text-summary", "json-summary"],
      reportsDirectory: "coverage-szenarien",
      // Sperrklinke wie KNOWN_GAPS: die Werte von heute; ein neues Szenario hebt sie, gestrichene Szenarien brechen.
      thresholds: {
        statements: 84,
        branches: 77,
        functions: 87,
        lines: 87,
        "src/strategies/rueckflussrendite/calc/**": { statements: 95, branches: 92, functions: 100 },
        "src/strategies/rueckflussrendite/valuation/review.ts": { statements: 95, branches: 80, functions: 100 },
        "src/strategies/rueckflussrendite/valuation/run.ts": { statements: 96, branches: 81, functions: 100 },
        "src/strategies/rueckflussrendite/valuation/valuation.ts": { statements: 86, branches: 72, functions: 85 },
        "src/strategies/rueckflussrendite/index.ts": { statements: 78, branches: 61, functions: 75 },
        "src/strategies/rueckflussrendite/valuation/ranking.ts": { statements: 100, branches: 89, functions: 100 },
        "src/strategies/ranking.ts": { statements: 100, branches: 100, functions: 100, lines: 100 },
        "src/portfolio/target.ts": { statements: 100, branches: 97, functions: 100, lines: 100 },
        // Vier ganz abgedeckte Funktionen zogen nach payments.ts; was hier fehlt, ist dasselbe wie vorher.
        "src/strategies/dividendenrendite/index.ts": { statements: 97, branches: 96, functions: 95 },
        "src/data/payments.ts": { statements: 100, branches: 100, functions: 100 },
      },
    },
  },
});
