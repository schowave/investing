import { describe, expect, it } from "vitest";
import { fakeEodhd } from "../test/eodhd.ts";
import { Database } from "./db.ts";
import {
  addFromYahoo,
  loadYahooHistory,
  monthlyFromChart,
  parseYahooChart,
  parseYahooSearch,
  pickYahooQuote,
  rangeForGap,
  stockFromYahoo,
  YahooSymbol,
  yahooStockId,
} from "./yahoo.ts";

// 2026-03-02 00:00 Uhr in Tokio (UTC+9) ist 2026-03-01 15:00 UTC.
const MARCH_2_TOKYO = Date.UTC(2026, 2, 1, 15) / 1000;
const DAY = 86_400;

/** Antwort der Chart-Schnittstelle wie von Yahoo, mit Tokioter Zeitversatz. */
function chart(
  options: { currency?: string; closes?: (number | null)[]; start?: number; dividends?: number[]; splits?: [number, number][] } = {},
) {
  const start = options.start ?? MARCH_2_TOKYO;
  const closes = options.closes ?? [3000, null, 3100];
  return {
    chart: {
      result: [
        {
          meta: { currency: options.currency ?? "JPY", longName: "Toyota Motor Corporation", gmtoffset: 32_400 },
          timestamp: closes.map((_, i) => start + i * DAY),
          indicators: { quote: [{ close: closes }], adjclose: [{ adjclose: closes.map((c) => (c === null ? null : c - 100)) }] },
          events: {
            dividends: Object.fromEntries((options.dividends ?? [50]).map((amount, i) => [String(i), { amount, date: start + i * DAY }])),
            splits: Object.fromEntries(
              (options.splits ?? []).map(([numerator, denominator], i) => [String(i), { date: start, numerator, denominator }]),
            ),
          },
        },
      ],
    },
  };
}

const SEARCH = {
  quotes: [
    { symbol: "TOM.F", quoteType: "EQUITY", shortname: "TOYOTA MOTOR" },
    { symbol: "7203.T", quoteType: "EQUITY", longname: "Toyota Motor Corporation", sector: "Consumer Cyclical" },
    { symbol: "TM", quoteType: "EQUITY", longname: "Toyota Motor Corporation ADR" },
    { symbol: "7203-FUND", quoteType: "MUTUALFUND", longname: "Fonds" },
  ],
};

describe("Yahoo Finance", () => {
  it("findet die Notiz an der Heimatbörse laut ISIN", () => {
    const quotes = parseYahooSearch(SEARCH);
    expect(quotes.map((q) => q.symbol)).toEqual(["TOM.F", "7203.T", "TM"]);
    expect(pickYahooQuote("JP3633400001", quotes)).toEqual({
      symbol: "7203.T",
      name: "Toyota Motor Corporation",
      sector: "Consumer Cyclical",
    });
    expect(pickYahooQuote("US8923313071", quotes)?.symbol).toBe("TM");
    // Ohne Notiz an der Heimatbörse die erste Aktie, ohne Aktie nichts.
    expect(pickYahooQuote("KY0000000001", quotes)?.symbol).toBe("TOM.F");
    expect(pickYahooQuote("JP3633400001", [])).toBeNull();
    expect(parseYahooSearch({})).toEqual([]);
  });

  it("liest Kurse, Dividenden und Splits nach dem Tag an der Börse", () => {
    const parsed = parseYahooChart("7203.T", chart({ splits: [[3, 1]] }));
    expect(parsed.currency).toBe("JPY");
    expect(parsed.name).toBe("Toyota Motor Corporation");
    expect(parsed.closes).toEqual([
      { date: "2026-03-02", close: 3000, adjustedClose: 2900 },
      { date: "2026-03-04", close: 3100, adjustedClose: 3000 },
    ]);
    expect(parsed.dividends).toEqual([{ date: "2026-03-02", value: 50 }]);
    expect(parsed.splits).toEqual([{ date: "2026-03-02", ratio: 3 }]);
    // Pence heißen bei Yahoo GBp, bei EODHD GBX.
    expect(parseYahooChart("VOD.L", chart({ currency: "GBp" })).currency).toBe("GBX");
    expect(() => parseYahooChart("X", { chart: { result: [{ meta: {}, indicators: {} }] } })).toThrow(/keine Währung/);
    expect(() => parseYahooChart("X", { chart: { result: [] } })).toThrow();
    // Ohne Kurse im Zeitraum fehlt `timestamp`.
    expect(parseYahooChart("X", { chart: { result: [{ meta: { currency: "USD" }, indicators: { quote: [{}] } }] } }).closes).toEqual([]);
  });

  it("leitet Stammdaten, Monatskurse und Zeitraum ab", () => {
    const quote = { symbol: "VOD.L", name: "Vodafone", sector: "Financial Services" };
    const stock = stockFromYahoo("GB00BH4HKS39", quote, parseYahooChart("VOD.L", chart({ currency: "GBp" })));
    expect(stock).toMatchObject({
      id: "VOD.L.YAHOO",
      name: "Toyota Motor Corporation",
      country: "GB",
      region: "Europa",
      priceCurrency: "GBP",
      reportingCurrency: "GBP",
      priceDivisor: 100,
      isFinancial: true,
      source: "yahoo",
      yahooSymbol: "VOD.L",
      isin: "GB00BH4HKS39",
    });
    expect(stockFromYahoo("MY0000000001", { symbol: "1155.KL", name: "Maybank", sector: null }, parseYahooChart("x", chart())).region).toBe(
      "Asien",
    );
    // Briefkastenland: das Land der Börse, an der der Titel notiert; ohne bekannte Börse das der ISIN.
    const tencent = stockFromYahoo("KYG875721634", { symbol: "0700.HK", name: "Tencent", sector: null }, parseYahooChart("x", chart()));
    expect([tencent.country, tencent.region]).toEqual(["HK", "Asien"]);
    expect(stockFromYahoo("BMG000000001", { symbol: "ABC", name: "Abc", sector: null }, parseYahooChart("x", chart())).country).toBe("US");
    expect(stockFromYahoo("VGG000000001", { symbol: "ABC.XX", name: "Abc", sector: null }, parseYahooChart("x", chart())).country).toBe(
      "VG",
    );
    expect(yahooStockId("7203.T")).toBe("7203.T.YAHOO");
    expect(
      monthlyFromChart(
        {
          currency: "JPY",
          name: null,
          closes: [
            { date: "2026-01-01", close: 1, adjustedClose: 1 },
            { date: "2026-03-01", close: 2, adjustedClose: 2 },
          ],
          dividends: [],
          splits: [],
        },
        "2026-03-15",
      ).map((c) => c.date),
    ).toEqual(["2026-01-31", "2026-03-15"]);
    expect([3, 20, 60, 400].map(rangeForGap)).toEqual(["5d", "1mo", "3mo", "1y"]);
    expect(YahooSymbol.parse(" 7203.t ")).toBe("7203.T");
    expect(YahooSymbol.safeParse("7203 T").success).toBe(false);
  });

  it("nimmt einen Titel mit Historie über die ISIN auf", async () => {
    const db = new Database(":memory:");
    const fetchFn = fakeEodhd({
      "/v1/finance/search": SEARCH,
      "/v8/finance/chart/7203.T": (url: URL) =>
        Response.json(url.searchParams.get("interval") === "1mo" ? chart({ dividends: [45, 50], splits: [[5, 1]] }) : chart()),
    });
    expect(await addFromYahoo(db, "JP3633400001", "2026-03-15", fetchFn)).toBe("7203.T.YAHOO");
    const stock = db.stock("7203.T.YAHOO")!;
    expect(stock).toMatchObject({ source: "yahoo", yahooSymbol: "7203.T", priceCurrency: "JPY", region: "Japan" });
    expect(db.latestPrice(stock.id)).toEqual({ date: "2026-03-04", close: 3100 });
    expect(db.dividends(stock.id)).toEqual([
      { date: "2026-03-02", value: 45, currency: "JPY", period: "" },
      { date: "2026-03-03", value: 50, currency: "JPY", period: "" },
    ]);
    expect(db.splits(stock.id)).toEqual([{ date: "2026-03-02", ratio: 5 }]);
    // Drei Tage im selben Monat ergeben einen Monatskurs.
    expect(db.monthlyPrices(stock.id)).toHaveLength(1);
    expect(fetchFn.calls).toEqual([
      "/v1/finance/search",
      "/v8/finance/chart/7203.T",
      "/v8/finance/chart/7203.T",
      "/v8/finance/chart/7203.T",
    ]);

    // Keine Aktie zur ISIN, kein Kürzel, kein Abruf.
    expect(await addFromYahoo(db, "DE0000000001", "2026-03-15", fakeEodhd({ "/v1/finance/search": { quotes: [] } }))).toBeNull();
    await expect(loadYahooHistory(db, { ...stock, yahooSymbol: null }, "2026-03-15", fetchFn)).rejects.toThrow(/kein Kürzel/);
    await expect(addFromYahoo(db, "JP3633400001", "2026-03-15", fakeEodhd({}))).rejects.toThrow(/HTTP 404/);
    // Das Kürzel lässt sich nur bei Titeln von Yahoo ändern.
    db.setYahooSymbol(stock.id, "7203.TO");
    expect(db.stock(stock.id)!.yahooSymbol).toBe("7203.TO");
  });
});
