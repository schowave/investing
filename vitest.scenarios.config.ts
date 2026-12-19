import { defineConfig } from "vitest/config";

// Abdeckung allein durch die Szenarien (BDD): welcher Code der Strategien und des gemeinsamen Verfahrens läuft, wenn nur die
// Gherkin-Beispiele laufen. `mise run szenarien:abdeckung`; Bericht in coverage-szenarien/.
export default defineConfig({
  test: {
    include: ["src/strategies/*/szenarien.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/strategies/**/*.ts", "src/portfolio/target.ts"],
      exclude: [
        "src/**/*.test.ts",
        "src/strategies/rueckflussrendite/judgement/**",
        "src/strategies/rueckflussrendite/valuation/{assessmentFile,dataChecks,forwardLog,forwardReport}.ts",
      ],
      reporter: ["text-summary", "json-summary"],
      reportsDirectory: "coverage-szenarien",
      // Sperrklinke wie KNOWN_GAPS: die Werte von heute; ein neues Szenario hebt sie, gestrichene Szenarien brechen.
      thresholds: {
        statements: 60,
        branches: 54,
        functions: 58,
        lines: 61,
        "src/strategies/rueckflussrendite/calc/**": { statements: 95, branches: 90, functions: 100 },
        "src/strategies/rueckflussrendite/valuation/review.ts": { statements: 90, branches: 72, functions: 85 },
        "src/portfolio/target.ts": { statements: 100, branches: 97, functions: 100, lines: 100 },
        "src/strategies/dividendenrendite/index.ts": { statements: 70, branches: 61, functions: 83 },
      },
    },
  },
});
