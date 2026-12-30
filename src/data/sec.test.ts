import { afterEach, describe, expect, it, vi } from "vitest";
import { fakeEodhd } from "../test/eodhd.ts";
import { steadyYears, stock } from "../test/fixtures.ts";
import { Database } from "./db.ts";
import { FUNDAMENTALS_KIND } from "./eodhdSnapshot.ts";
import { checkWithSec, compareWithSec, parseCompanyFacts, runSecChecks } from "./sec.ts";

const NOW = new Date("2026-12-15T01:00:00Z");
const later = (days: number) => new Date(NOW.getTime() + days * 86_400_000);
const title = { lastReport: "2025-12-31", providerShares: 100, reportingCurrency: "EUR" };
const years = steadyYears();

/** Meldungen zu den ruhigen Jahren 2023 bis 2025; `change` verfälscht einzelne Werte. */
function facts(change: Partial<Record<string, (year: number, value: number) => number | null>> = {}, factor = 1) {
  const concept = (tag: string, unit: string, value: (i: number) => number, duration = true) => ({
    [tag]: {
      units: {
        [unit]: [
          "kein Eintrag",
          // Ein Quartal mit demselben Stichtag zählt nicht.
          { start: "2025-10-01", end: "2025-12-31", val: 1 },
          ...[7, 8, 9].flatMap((i) => {
            const year = 2016 + i;
            const val = change[tag] ? change[tag](year, value(i)) : value(i);
            return val === null ? [] : [{ ...(duration ? { start: `${year}-01-02` } : {}), end: `${year}-12-29`, val }];
          }),
        ].slice(duration ? 0 : 2),
      },
    },
  });
  return {
    facts: {
      dei: {},
      "us-gaap": {
        ...concept("NetIncomeLoss", "EUR", (i) => years[i]!.epsDiluted! * 100),
        ...concept("StockholdersEquity", "EUR", () => 18e9, false),
        ...concept("Assets", "EUR", () => 30e9, false),
        ...concept("WeightedAverageNumberOfDilutedSharesOutstanding", "shares", () => 102 * factor),
        ...concept("PaymentsOfDividends", "EUR", () => 210),
      },
    },
  };
}
const compare = (answer: unknown, change: Partial<typeof title> = {}) =>
  compareWithSec({ ...title, ...change }, years, parseCompanyFacts(answer));

describe("compareWithSec", () => {
  it("bestätigt, wenn Gewinn, Bilanz, Aktienzahl und Dividenden passen", () => {
    expect(compare(facts())).toEqual({ state: "bestätigt", problems: [] });
  });

  it("nennt, was abweicht, mit beiden Werten", () => {
    const result = compare(facts({ NetIncomeLoss: (year, value) => (year === 2024 ? value * 2 : value) }));
    expect(result.state).toBe("widersprüchlich");
    expect(result.problems).toEqual([expect.stringMatching(/^Gewinn 2024 .* statt .* Mio\. EUR$/)]);
    expect(compare(facts({ PaymentsOfDividends: (_, value) => value / 6 })).problems).toHaveLength(3);
  });

  it("nimmt bei einem Hinterlegungsschein ein festes Verhältnis der Aktienzahl hin, wenn sie zur Notiz passt", () => {
    expect(compare(facts({}, 5)).state).toBe("bestätigt");
    expect(compare(facts({}, 5), { providerShares: 500 }).state).toBe("widersprüchlich");
    const once = facts({ WeightedAverageNumberOfDilutedSharesOutstanding: (year, value) => (year === 2025 ? value * 6 : value) });
    expect(compare(once).problems).toEqual([expect.stringMatching(/^Aktienzahl 2025/)]);
  });

  it("lässt offen, was die SEC nicht hergibt", () => {
    const missing = facts({ NetIncomeLoss: (year, value) => (year === 2025 ? null : value) });
    expect(compare(missing)).toEqual({ state: "offen", problems: [] });
    expect(compare({ error: "nichts" }).state).toBe("offen");
    expect(compare(facts(), { reportingCurrency: "USD" }).state).toBe("offen");
    expect(compare(facts(), { lastReport: "2024-12-31" }).state).toBe("offen");
  });
});

describe("Vergleich im Abgleich", () => {
  afterEach(() => vi.unstubAllEnvs());
  const PATH = "/api/xbrl/companyfacts/CIK0000012345.json".replace(/^\/api\//, "");

  function prepared() {
    const db = new Database(":memory:");
    for (const id of ["TEST.US", "OHNE.DE", "LEER.US"]) {
      db.addStockIfMissing({ ...stock, id });
      db.setListing(id, { marketCap: 4000, providerQuarter: null, lastReport: "2025-12-31" }, "2026-12-15");
      if (id !== "LEER.US") db.saveFundamentals(id, years, "eodhd");
    }
    db.saveRawDocument("TEST.US", FUNDAMENTALS_KIND, JSON.stringify({ General: { CIK: "12345" } }));
    db.saveRawDocument("OHNE.DE", FUNDAMENTALS_KIND, JSON.stringify({ General: { CIK: "0" } }));
    return db;
  }

  it("fragt nur Titel mit CIK und danach erst wieder, wenn sich die Zahlen ändern", async () => {
    const db = prepared();
    const fetchFn = fakeEodhd({ [PATH]: facts() });
    const run = (now = NOW) => runSecChecks(db, db.stocks(), now, fetchFn);
    expect(await run()).toEqual({ checked: 1, confirmed: 1, errors: [] });
    expect(db.dataChecks("TEST.US").sec).toMatchObject({ state: "bestätigt", period: "2025", shares: 100, dividend: 2 });
    expect(await run(later(30))).toMatchObject({ checked: 0 });
    db.saveFundamentals("TEST.US", [{ ...years[9]!, shares: 50 }], "eodhd");
    expect(await run(later(31))).toMatchObject({ checked: 1, confirmed: 0 });
    // Solange nichts bestätigt ist, nach einer Woche wieder.
    expect(await run(later(33))).toMatchObject({ checked: 0 });
    expect(await run(later(39))).toMatchObject({ checked: 1 });
  });

  it("hält einen Ausfall fest, ohne den letzten Stand zu verlieren, und merkt sich eine unbekannte CIK", async () => {
    const db = prepared();
    const broken = fakeEodhd({ [PATH]: () => new Response("", { status: 503 }) });
    expect((await runSecChecks(db, db.stocks(), NOW, broken)).errors).toEqual([{ id: "TEST.US", error: "SEC antwortet mit 503" }]);
    expect(db.dataChecks("TEST.US").sec).toBeUndefined();
    expect(await checkWithSec(db, "TEST.US", NOW, fakeEodhd({}))).toBe("offen");
    expect(await checkWithSec(db, "FEHLT.US", NOW, fakeEodhd({}))).toBeNull();
  });
});
