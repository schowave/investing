import { describe, expect, it } from "vitest";
import { Database } from "../data/db.ts";
import { stock } from "../test/fixtures.ts";
import { BENCHMARK, loadHistoryData } from "./historyData.ts";

const ECB_HISTORY = `<gesmes:Envelope><Cube>
<Cube time="2026-11-18"><Cube currency="USD" rate="1.16"/></Cube>
<Cube time="2010-03-31"><Cube currency="USD" rate="1.35"/></Cube>
<Cube time="1999-01-04"><Cube currency="USD" rate="1.18"/></Cube>
</Cube></gesmes:Envelope>`;

const chart = (days: { date: string; close: number }[]) => ({
  chart: {
    result: [
      {
        timestamp: days.map((d) => Date.parse(`${d.date}T12:00:00Z`) / 1000),
        indicators: { quote: [{ close: days.map((d) => d.close) }] },
      },
    ],
  },
});

function fake(status = 200) {
  const calls: string[] = [];
  const fetchFn = (async (input: string | URL) => {
    const url = new URL(String(input));
    calls.push(url.hostname.includes("ecb") ? "ezb" : `index ${url.searchParams.get("period1")}`);
    if (status !== 200) return new Response("", { status });
    if (url.hostname.includes("ecb")) return new Response(ECB_HISTORY);
    return Response.json(
      chart([
        { date: "2026-11-17", close: 30 },
        { date: "2026-11-18", close: 31 },
      ]),
    );
  }) as typeof fetch;
  return { fetchFn, calls };
}

describe("loadHistoryData", () => {
  it("lädt die Historie der EZB einmal ab 2006 und den Vergleichsindex bis heute", async () => {
    const db = new Database(":memory:");
    db.addStockIfMissing({ ...stock, id: "A.US", priceCurrency: "USD" });
    const first = fake();
    expect(await loadHistoryData(db, "2026-11-18", first.fetchFn)).toEqual([]);
    expect(db.oldestFxDate()).toBe("2010-03-31");
    expect(db.fxRateOn("USD", "2010-06-30")).toBe(1.35);
    expect(db.benchmarkPrices(BENCHMARK)).toEqual([
      { date: "2026-11-17", close: 30 },
      { date: "2026-11-18", close: 31 },
    ]);
    // Am nächsten Tag nur der Index ab dem Monat des letzten Kurses; die EZB-Historie gilt als geladen.
    db.saveFxRates("2005-12-30", { USD: 1.18 });
    const second = fake();
    await loadHistoryData(db, "2026-11-19", second.fetchFn);
    expect(second.calls).toEqual([`index ${Date.parse("2026-11-01") / 1000 - 40 * 86400}`]);
    // Aktuell: nichts zu tun.
    const third = fake();
    db.saveBenchmarkPrices(BENCHMARK, [{ date: "2026-11-19", close: 32 }]);
    await loadHistoryData(db, "2026-11-19", third.fetchFn);
    expect(third.calls).toEqual([]);
  });

  it("meldet Ausfälle, ohne zu werfen", async () => {
    const db = new Database(":memory:");
    const errors = await loadHistoryData(db, "2026-11-18", fake(503).fetchFn);
    expect(errors).toEqual(["EZB-Historie: HTTP 503", "Vergleichsindex SPYI.DE: HTTP 503"]);
    expect(db.benchmarkPrices(BENCHMARK)).toEqual([]);
  });
});

describe("Einstandswerte", () => {
  it("setzt, ersetzt und nimmt sie zurück, unabhängig vom Bestand", () => {
    const db = new Database(":memory:");
    db.addStockIfMissing({ ...stock, id: "A.US" });
    db.addStockIfMissing({ ...stock, id: "B.US" });
    const id = db.createPortfolio("Depot", "fokussiert");
    db.setHoldingCost(id, "A.US", 1000);
    db.setHoldingCost(id, "A.US", 1200);
    db.setHoldingCost(id, "B.US", 50);
    db.replaceHoldings(id, { cashEur: 0, otherEur: 0, shares: new Map([["A.US", 3]]) });
    expect(db.holdingCosts(id)).toEqual(
      new Map([
        ["A.US", 1200],
        ["B.US", 50],
      ]),
    );
    db.setHoldingCost(id, "B.US", null);
    expect(db.holdingCosts(id)).toEqual(new Map([["A.US", 1200]]));
    db.replaceHoldingCosts(id, new Map([["B.US", 70]]));
    expect(db.holdingCosts(id)).toEqual(new Map([["B.US", 70]]));
  });
});
