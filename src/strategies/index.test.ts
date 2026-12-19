// Was jede Strategie im Verzeichnis mitbringen muss (docs/strategien/README.md), und ihr Abdruck je Version: feste Beispieltitel
// laufen durch `scoreAt` und das Zielportfolio jedes Profils; das Ergebnis liegt in `src/strategies/<id>/imprints/`. Ändert sich
// die Rechnung, ohne dass die Version steigt, bricht der Test. Neue Version oder bewusst ohne Wirkung: `mise run strategy:imprint`.
// Die Rückflussrendite hat ihren ausführlicheren Abdruck in rueckflussrendite/valuation/strategyImprint.test.ts (gleicher Ordner imprints/).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import type { FundamentalsYear } from "../data/db.ts";
import { targetPortfolio } from "../portfolio/target.ts";
import { steadyYears, stock } from "../test/fixtures.ts";
import { strategyHead } from "./document.ts";
import { STRATEGY_IDS } from "./ids.ts";
import {
  allChoices,
  choiceByKey,
  choiceKey,
  choiceLabel,
  profileFor,
  STRATEGIES,
  type Strategy,
  strategyById,
  strategyOf,
} from "./index.ts";
import type { PointInTime } from "./strategy.ts";

const ROOT = join(import.meta.dirname, "../..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

describe("Verzeichnis der Strategien", () => {
  it("nennt dem Proxy dieselben Kennungen in derselben Reihenfolge (ids.ts)", () => {
    expect(STRATEGY_IDS).toEqual(STRATEGIES.map((s) => s.id));
  });

  it("fällt bei unbekannter Strategie oder fremdem Profil auf das erste zurück", () => {
    expect(STRATEGIES[0]!.id).toBe("rueckflussrendite");
    expect(strategyById("erfunden").id).toBe("rueckflussrendite");
    expect(strategyById(undefined).id).toBe("rueckflussrendite");
    expect(strategyOf({ strategy: "dividendenrendite", profile: "global" }).profile.key).toBe("top10");
    expect(strategyOf({ strategy: "rueckflussrendite", profile: "global" }).profile.key).toBe("global");
  });

  it("kennt Paare aus Strategie und Profil als „strategie:profil“", () => {
    const keys = allChoices().map(choiceKey);
    expect(keys).toEqual(["rueckflussrendite:fokussiert", "rueckflussrendite:global", "dividendenrendite:top10"]);
    expect(choiceByKey("dividendenrendite")?.profile.key).toBe("top10");
    expect(choiceByKey("rueckflussrendite:top10")).toBeNull();
    expect(choiceByKey("erfunden:x")).toBeNull();
    expect(choiceByKey(null)).toBeNull();
    expect(choiceByKey(["dividendenrendite:top10", "x"])).toBeNull();
    expect(allChoices().map(choiceLabel)).toEqual([
      "Rückflussrendite · fokussiert",
      "Rückflussrendite · global",
      "Höchste Dividendenrendite",
    ]);
  });

  it("setzt die Hürde nur bei Strategien, die sie kennen", () => {
    for (const { strategy, profile } of allChoices()) {
      const rule = profileFor(strategy, profile, 0.07);
      if (strategy.hurdle) expect(rule.minReturn).toBeGreaterThanOrEqual(0.07);
      else expect(rule).toEqual(profile.values);
    }
  });
});

describe.each(STRATEGIES.map((s) => [s.name, s] as const))("Strategie %s bringt alles mit", (_, strategy) => {
  it("Kennung, Profile und Texte", () => {
    expect(strategy.id).toMatch(/^[a-z0-9-]+$/);
    expect(STRATEGIES.filter((s) => s.id === strategy.id)).toHaveLength(1);
    expect(strategy.profiles.length).toBeGreaterThan(0);
    expect(new Set(strategy.profiles.map((p) => p.key)).size).toBe(strategy.profiles.length);
    for (const text of [strategy.name, strategy.summary, strategy.metricLabel, strategy.metricNote, strategy.belowMinimum])
      expect(text.trim()).not.toBe("");
    expect(strategy.candidateRule(strategy.profiles[0]!.values)).not.toBe("");
  });

  it("Dokument mit derselben Version im Kopf und ein Änderungsprotokoll", () => {
    expect(strategyHead(read(`docs/${strategy.document}`))?.version).toBe(strategy.version);
    expect(existsSync(join(ROOT, "docs", strategy.changelog))).toBe(true);
  });

  it("eigener Ordner: Code, Dokument unter docs/strategien/<id>/ und VERSION für den Hook", () => {
    expect(strategy.document).toBe(`strategien/${strategy.id}/STRATEGIE.md`);
    expect(strategy.changelog).toBe(`strategien/${strategy.id}/AENDERUNGEN.md`);
    expect(read(`src/strategies/${strategy.id}/index.ts`)).toMatch(new RegExp(`^export const VERSION = "${strategy.version}";$`, "m"));
  });
});

/** Beispieltitel für den Abdruck: je eine Dividendenreihe, die eine Regel berührt. */
interface Example {
  id: string;
  price: number;
  dividends: { date: string; value: number; currency: string; period: string }[];
  currency?: string;
  years?: FundamentalsYear[];
  sector?: string;
  region?: string;
}

const quarterly = (from: number, to: number, value: (year: number, quarter: number) => number, currency = "EUR") =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i).flatMap((year) =>
    [3, 6, 9, 12].map((month, q) => ({
      date: `${year}-${String(month).padStart(2, "0")}-15`,
      value: value(year, q),
      currency,
      period: "Quarterly",
    })),
  );

const EXAMPLES: Example[] = [
  { id: "RUHIG", price: 40, dividends: quarterly(2020, 2026, () => 0.5) },
  { id: "WACHSTUM", price: 60, dividends: quarterly(2020, 2026, (y) => 0.3 * 1.1 ** (y - 2020)) },
  {
    id: "SONDER.MARKIERT",
    price: 50,
    dividends: [...quarterly(2020, 2026, () => 0.6), { date: "2026-07-01", value: 5, currency: "EUR", period: "Special" }],
  },
  {
    id: "SONDER.HOCH",
    price: 50,
    dividends: [...quarterly(2020, 2025, () => 0.4), { date: "2026-05-02", value: 4, currency: "EUR", period: "" }],
  },
  { id: "KUERZUNG", price: 30, dividends: quarterly(2020, 2026, (y) => (y < 2026 ? 0.8 : 0.2)), sector: "Telekom" },
  { id: "PENCE", price: 12, currency: "GBP", dividends: quarterly(2020, 2026, () => 15, "GBX"), region: "Europa" },
  { id: "FREMD", price: 25, dividends: quarterly(2020, 2026, () => 0.4, "USD") },
  { id: "EXTREM", price: 10, dividends: quarterly(2020, 2026, () => 0.6) },
  { id: "OHNE", price: 45, dividends: [] },
  { id: "EINGESTELLT", price: 20, dividends: quarterly(2018, 2024, () => 0.5) },
];

function pointInTime(example: Example): PointInTime {
  const currency = example.currency ?? "EUR";
  return {
    stock: {
      ...stock,
      id: example.id,
      priceCurrency: currency,
      reportingCurrency: currency,
      sector: example.sector ?? stock.sector,
      region: example.region ?? stock.region,
    },
    month: "2026-11",
    date: "2026-11-30",
    years: example.years ?? steadyYears(),
    dividends: example.dividends,
    splits: [],
    price: example.price,
    reportingPrice: example.price,
    reportingFx: 1,
    inflationGap: 0,
  };
}

/** Zwölf gültige Ziffern: genug, um jede Regeländerung zu sehen, und unempfindlich gegen Rundung der Plattform. */
function round(value: unknown): unknown {
  if (typeof value === "number") return Number.isFinite(value) ? Number(value.toPrecision(12)) : String(value);
  if (Array.isArray(value)) return value.map(round);
  if (value !== null && typeof value === "object")
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, round(v)]));
  return value;
}

function imprint(strategy: Strategy) {
  const scored = EXAMPLES.map((example) => {
    const input = pointInTime(example);
    return { example, input, score: strategy.scoreAt(input) };
  });
  const candidates = scored.flatMap(({ input, score }) =>
    "skipped" in score
      ? []
      : [
          {
            id: input.stock.id,
            innerReturn: score.metric,
            riskScore: score.riskScore,
            complete: true,
            sector: input.stock.sector,
            region: input.stock.region,
            heldWeight: input.stock.id === "RUHIG" ? 0.05 : 0,
          },
        ],
  );
  const portfolios = Object.fromEntries(
    strategy.profiles.flatMap((profile) =>
      [null, 0.05].map((bond) => [
        `${profile.key} bei Anleiherendite ${bond ?? "unbekannt"}`,
        targetPortfolio(candidates, profileFor(strategy, profile, bond)),
      ]),
    ),
  );
  return round({
    version: strategy.version,
    profiles: Object.fromEntries(strategy.profiles.map((p) => [p.key, p.values])),
    examples: Object.fromEntries(scored.map(({ example, score }) => [example.id, score])),
    portfolios,
  });
}

describe.each(STRATEGIES.filter((s) => s.id !== "rueckflussrendite").map((s) => [s.name, s] as const))("Abdruck %s", (_, strategy) => {
  const file = join(import.meta.dirname, strategy.id, "imprints", `strategie-${strategy.version}.json`);

  it(`Rechnung und Profile entsprechen dem Abdruck der Version ${strategy.version}`, () => {
    const current = imprint(strategy);
    if (process.env.STRATEGY_IMPRINT === "schreiben") {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, `${JSON.stringify(current, null, 2)}\n`);
    }
    expect(existsSync(file), `Kein Abdruck für Version ${strategy.version}: \`mise run strategy:imprint\` und die Datei committen.`).toBe(
      true,
    );
    expect(
      current,
      `Die Rechnung weicht vom Abdruck der Version ${strategy.version} ab. Regeländerung: VERSION erhöhen, Dokument und ` +
        "Änderungsprotokoll nachziehen. Ohne Wirkung: `mise run strategy:imprint` und im Commit „Strategie: ohne Wirkung“.",
    ).toEqual(JSON.parse(readFileSync(file, "utf8")));
  });

  it("die Beispiele landen teils im Portfolio, teils nicht", () => {
    const { examples, portfolios } = imprint(strategy) as {
      examples: Record<string, object>;
      portfolios: Record<string, { positions: unknown[] }>;
    };
    expect(Object.values(examples).some((e) => "skipped" in e)).toBe(true);
    for (const portfolio of Object.values(portfolios)) expect(portfolio.positions.length).toBeGreaterThan(1);
  });
});
