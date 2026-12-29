// Yahoo Finance als zweite Quelle für Titel, die EODHD nicht führt (Tokio, Hongkong, Indien …; Spezifikation 4.1): Suche
// nach der ISIN, Kurse, Dividenden und Splits. Beide Schnittstellen sind inoffiziell und ohne Zusage; jede Antwort wird mit
// zod geprüft, ein Fehler zählt wie ein gescheiterter Kursabruf. Yahoo liefert Kurse und Dividenden splitbereinigt.
// Abschlüsse gibt es von hier nicht; ein Titel von Yahoo bekommt sie nur über den CSV-Import.

import { z } from "zod";
import { MINOR_UNIT } from "./currency.ts";
import type { Database, NewStock, Stock } from "./db.ts";
import { regionOf } from "./eodhdFundamentals.ts";

const USER_AGENT = "Mozilla/5.0 (compatible; investing)";

/** Endung der Kennung eines Titels von Yahoo, damit er nie mit einer EODHD-Kennung zusammenfällt (beide kennen `0700.HK`). */
const YAHOO_SUFFIX = ".YAHOO";
export const yahooStockId = (symbol: string) => `${symbol}${YAHOO_SUFFIX}`;

/** Kürzel bei Yahoo: Buchstaben, Ziffern, Punkt, Bindestrich, Gleichheitszeichen und `^`, höchstens 20 Zeichen. */
export const YahooSymbol = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9.^=-]{1,20}$/, "Kein gültiges Kürzel bei Yahoo (z. B. 7203.T).");

class YahooError extends Error {}

async function getJson(url: string, fetchFn: typeof fetch): Promise<unknown> {
  const response = await fetchFn(url, { headers: { "User-Agent": USER_AGENT } });
  if (!response.ok) throw new YahooError(`Yahoo: HTTP ${response.status}`);
  return response.json();
}

export interface YahooQuote {
  symbol: string;
  name: string;
  sector: string | null;
}

const SearchAnswer = z.object({
  quotes: z
    .array(
      z.looseObject({
        symbol: z.string(),
        quoteType: z.string().optional(),
        longname: z.string().optional(),
        shortname: z.string().optional(),
        sector: z.string().optional(),
      }),
    )
    .default([]),
});

/** Aktien zur ISIN laut Yahoo-Suche; Fonds, Anleihen und Optionsscheine fallen weg. */
export function parseYahooSearch(json: unknown): YahooQuote[] {
  return SearchAnswer.parse(json).quotes.flatMap((q) =>
    q.quoteType === "EQUITY" ? [{ symbol: q.symbol, name: q.longname ?? q.shortname ?? q.symbol, sector: q.sector ?? null }] : [],
  );
}

export async function searchYahoo(isin: string, fetchFn: typeof fetch = fetch): Promise<YahooQuote[]> {
  const url = `https://query2.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(isin)}&quotesCount=10&newsCount=0`;
  return parseYahooSearch(await getJson(url, fetchFn));
}

/** Endungen der Börsen bei Yahoo nach Land der ISIN, die Heimatbörse zuerst; US-Kürzel haben keine Endung. */
const SUFFIXES: Record<string, readonly string[]> = {
  JP: [".T"],
  HK: [".HK"],
  CN: [".SS", ".SZ", ".HK"],
  IN: [".NS", ".BO"],
  IL: [".TA"],
  KR: [".KS", ".KQ"],
  TW: [".TW", ".TWO"],
  SG: [".SI"],
  MY: [".KL"],
  TH: [".BK"],
  ID: [".JK"],
  PH: [".PS"],
  VN: [".VN"],
  AU: [".AX"],
  NZ: [".NZ"],
  GB: [".L"],
  DE: [".DE", ".F"],
  FR: [".PA"],
  IT: [".MI"],
  ES: [".MC"],
  NL: [".AS"],
  BE: [".BR"],
  CH: [".SW"],
  AT: [".VI"],
  SE: [".ST"],
  NO: [".OL"],
  DK: [".CO"],
  FI: [".HE"],
  PL: [".WA"],
  PT: [".LS"],
  GR: [".AT"],
  IE: [".IR"],
  CA: [".TO", ".V"],
  BR: [".SA"],
  MX: [".MX"],
  ZA: [".JO"],
  TR: [".IS"],
  SA: [".SR"],
};

const suffixOf = (symbol: string) => (symbol.includes(".") ? symbol.slice(symbol.lastIndexOf(".")) : "");

/** Die Notiz an der Heimatbörse laut Land der ISIN, sonst die erste Aktie der Suche; `null` ohne Treffer. */
export function pickYahooQuote(isin: string, quotes: readonly YahooQuote[]): YahooQuote | null {
  const home = SUFFIXES[isin.slice(0, 2)] ?? (isin.startsWith("US") ? [""] : []);
  for (const suffix of home) {
    const hit = quotes.find((q) => suffixOf(q.symbol) === suffix);
    if (hit) return hit;
  }
  return quotes[0] ?? null;
}

/** Börsen, die bei EODHD anders heißen als bei Yahoo; die übrigen Endungen (`.AT`, `.IL`, `.PA` …) sind gleich. */
const EODHD_EXCHANGE: Record<string, string> = { "": ".US", ".L": ".LSE", ".DE": ".XETRA", ".SG": ".STU", ".WA": ".WAR", ".JO": ".JSE" };

/** Kennung derselben Notiz bei EODHD, z. B. `KBH` → `KBH.US`, `IMB.L` → `IMB.LSE`, `NLB.IL` → `NLB.IL`. */
export function eodhdIdOf(yahooSymbol: string): string {
  const suffix = suffixOf(yahooSymbol);
  return `${yahooSymbol.slice(0, yahooSymbol.length - suffix.length)}${EODHD_EXCHANGE[suffix] ?? suffix}`;
}

const nullableNumbers = z.array(z.number().nullable());
const Chart = z.object({
  chart: z.object({
    result: z
      .array(
        z.object({
          meta: z.looseObject({
            currency: z.string().nullish(),
            longName: z.string().nullish(),
            shortName: z.string().nullish(),
            gmtoffset: z.number().nullish(),
          }),
          timestamp: z.array(z.number()).optional(),
          indicators: z.object({
            quote: z.array(z.object({ close: nullableNumbers.optional() })).default([]),
            adjclose: z.array(z.object({ adjclose: nullableNumbers.optional() })).optional(),
          }),
          events: z
            .object({
              dividends: z.record(z.string(), z.object({ amount: z.number(), date: z.number() })).optional(),
              splits: z.record(z.string(), z.object({ date: z.number(), numerator: z.number(), denominator: z.number() })).optional(),
            })
            .optional(),
        }),
      )
      .min(1),
  }),
});

/** Yahoo nennt Unterwährungen anders als EODHD (GBp statt GBX); dieser Code passt zu `MINOR_UNIT`. */
const YAHOO_MINOR: Record<string, string> = { GBp: "GBX", ZAc: "ZAC", ILA: "ILA" };

export interface YahooChart {
  /** Währung der Kurse und Dividenden, mit Unterwährung wie bei EODHD (GBX für Pence). */
  currency: string;
  name: string | null;
  /** Schlusskurse, ältester zuerst; `adjustedClose` zusätzlich um Dividenden bereinigt. */
  closes: { date: string; close: number; adjustedClose: number }[];
  dividends: { date: string; value: number }[];
  splits: { date: string; ratio: number }[];
}

/** Liest eine Antwort der Chart-Schnittstelle. Tage nach der Ortszeit der Börse (`gmtoffset`), nicht nach UTC. */
export function parseYahooChart(symbol: string, json: unknown): YahooChart {
  const result = Chart.parse(json).chart.result[0]!;
  const offset = result.meta.gmtoffset ?? 0;
  const day = (seconds: number) => new Date((seconds + offset) * 1000).toISOString().slice(0, 10);
  const raw = result.meta.currency;
  if (!raw) throw new YahooError(`Yahoo ${symbol}: keine Währung`);
  const closes = result.indicators.quote[0]?.close ?? [];
  const adjusted = result.indicators.adjclose?.[0]?.adjclose ?? [];
  return {
    currency: YAHOO_MINOR[raw] ?? raw.toUpperCase(),
    name: result.meta.longName ?? result.meta.shortName ?? null,
    closes: (result.timestamp ?? []).flatMap((t, i) => {
      const close = closes[i];
      return close != null && close > 0 ? [{ date: day(t), close, adjustedClose: adjusted[i] ?? close }] : [];
    }),
    dividends: Object.values(result.events?.dividends ?? {})
      .filter((d) => d.amount > 0)
      .map((d) => ({ date: day(d.date), value: d.amount }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    splits: Object.values(result.events?.splits ?? {})
      .filter((s) => s.numerator > 0 && s.denominator > 0)
      .map((s) => ({ date: day(s.date), ratio: s.numerator / s.denominator }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  };
}

export async function fetchYahooChart(
  symbol: string,
  range: "5d" | "1mo" | "3mo" | "1y" | "max",
  interval: "1d" | "1mo",
  fetchFn: typeof fetch = fetch,
): Promise<YahooChart> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=${range}&interval=${interval}&events=div%2Csplits`;
  return parseYahooChart(symbol, await getJson(url, fetchFn));
}

/** Zeitraum für die täglichen Kurse: so kurz wie möglich, aber über die Lücke seit dem letzten gespeicherten Kurs. */
export function rangeForGap(days: number): "5d" | "1mo" | "3mo" | "1y" {
  if (days <= 5) return "5d";
  if (days <= 28) return "1mo";
  if (days <= 90) return "3mo";
  return "1y";
}

/**
 * Land eines Titels: das der ISIN, wenn es ein Börsenland ist; bei Briefkastenländern (Cayman, Bermuda, Jungferninseln) das der
 * Börse, an der er notiert (Tencent: KY, Hongkong). Ohne bekannte Börse bleibt das Land der ISIN.
 */
function countryOf(isin: string, symbol: string): string {
  const fromIsin = isin.slice(0, 2);
  if (SUFFIXES[fromIsin] || fromIsin === "US") return fromIsin;
  const suffix = suffixOf(symbol);
  if (suffix === "") return "US";
  return Object.entries(SUFFIXES).find(([, suffixes]) => suffixes[0] === suffix)?.[0] ?? fromIsin;
}

/** Stammdaten eines Titels von Yahoo: Land nach `countryOf`, Berichtswährung wie die Kurswährung (Abschlüsse fehlen ohnehin). */
export function stockFromYahoo(isin: string, quote: YahooQuote, chart: YahooChart): NewStock {
  const minor = MINOR_UNIT[chart.currency];
  const country = countryOf(isin, quote.symbol);
  const currency = minor?.currency ?? chart.currency;
  return {
    id: yahooStockId(quote.symbol),
    name: chart.name ?? quote.name,
    sector: quote.sector ?? "Unbekannt",
    region: regionOf(country),
    country,
    reportingCurrency: currency,
    priceCurrency: currency,
    priceDivisor: minor?.divisor ?? 1,
    foundedYear: null,
    isFinancial: quote.sector === "Financial Services",
    securityType: "Common Stock",
    isin,
    source: "yahoo",
    yahooSymbol: quote.symbol,
  };
}

/** Monatsschlusskurse mit dem Tag des Monatsendes (höchstens heute), wie EODHD sie liefert. */
export function monthlyFromChart(chart: YahooChart, today: string): { date: string; close: number; adjustedClose: number }[] {
  return chart.closes.map((c) => {
    const [year, month] = c.date.split("-").map(Number) as [number, number];
    const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
    return { ...c, date: end < today ? end : today };
  });
}

/**
 * Lädt Monatskurse, Dividenden und Splits (ganze Historie) und die Tageskurse eines Jahres für einen Titel von Yahoo: beim
 * Aufnehmen, bei „Daten aktualisieren“ und im Lauf „Dividenden und Splits laden“. Zwei Abrufe.
 */
export async function loadYahooHistory(db: Database, stock: Stock, today: string, fetchFn: typeof fetch = fetch): Promise<void> {
  const symbol = stock.yahooSymbol;
  if (!symbol) throw new YahooError(`${stock.id}: kein Kürzel bei Yahoo`);
  const history = await fetchYahooChart(symbol, "max", "1mo", fetchFn);
  const daily = await fetchYahooChart(symbol, "1y", "1d", fetchFn);
  db.saveMonthlyPrices(stock.id, monthlyFromChart(history, today));
  db.saveDividends(
    stock.id,
    history.dividends.map((d) => ({ ...d, currency: history.currency, period: "" })),
  );
  db.saveSplits(stock.id, history.splits);
  db.saveRawCloses(
    stock.id,
    daily.closes.map(({ date, close }) => ({ date, close })),
  );
}

/**
 * Nimmt einen Titel über Yahoo auf, wenn EODHD ihn nicht führt: Suche nach der ISIN, Notiz an der Heimatbörse, Stammdaten und
 * Historie. Gibt die Kennung zurück oder `null`, wenn Yahoo keine Aktie zur ISIN kennt.
 */
export async function addFromYahoo(db: Database, isin: string, today: string, fetchFn: typeof fetch = fetch): Promise<string | null> {
  const quote = pickYahooQuote(isin, await searchYahoo(isin, fetchFn));
  if (!quote) return null;
  const chart = await fetchYahooChart(quote.symbol, "5d", "1d", fetchFn);
  const stock = stockFromYahoo(isin, quote, chart);
  db.addStockIfMissing(stock);
  await loadYahooHistory(db, db.stock(stock.id)!, today, fetchFn);
  return stock.id;
}
