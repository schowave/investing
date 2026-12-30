import { describe, expect, it } from "vitest";
import type { FundamentalsYear, NewStock } from "../data/db.ts";
import { Database } from "../data/db.ts";
import { computeValuation } from "../strategies/rueckflussrendite/valuation/run.ts";
import { looksImplausible } from "../strategies/rueckflussrendite/valuation/valuation.ts";
import { fundamentalsAnswer } from "../test/eodhd.ts";
import { failingYahooStocks, planFundamentals, planPrices, runDailySync, syncSucceeded } from "./dailySync.ts";

const ECB = `<Cube><Cube time="2026-11-19"><Cube currency="USD" rate="1.25"/><Cube currency="GBP" rate="0.8"/></Cube></Cube>`;
const NOW = new Date("2026-11-19T22:15:00Z");

const stock = (id: string, change: Partial<NewStock> = {}): NewStock => ({
  id,
  name: id,
  sector: "Chemie",
  region: "Europa",
  country: "DE",
  reportingCurrency: "EUR",
  priceCurrency: "EUR",
  priceDivisor: 1,
  foundedYear: 1950,
  isFinancial: false,
  watched: true,
  ...change,
});

const years: FundamentalsYear[] = Array.from({ length: 10 }, (_, i) => ({
  fiscalYear: 2016 + i,
  epsDiluted: 5 + i * 0.1,
  dividendPerShare: 2,
  shares: 100,
  repurchases: 0,
  issuance: 0,
  stockBasedCompensation: 0,
  revenue: 5000 * 1.03 ** i,
  ebit: 750,
  totalAssets: 30e9,
  equity: 18e9,
  currentAssets: 2000,
  currentLiabilities: 1000,
  longTermDebt: 0,
  cash: 0,
  operatingCashFlow: 600,
  freeCashFlow: 400,
  netDebt: 0,
  interestExpense: 0,
  ebitda: 900,
}));

interface Fake {
  closes?: Record<string, { date: string; close: number }[] | number>;
  /** Antworten der Symbolsuche: letzter Schlusskurs je Symbol. */
  search?: Record<string, number>;
  ecbOk?: boolean;
  /** Antworten des Sammelabrufs je Symbol; ohne Angabe ist er gesperrt. */
  bulk?: Record<string, number>;
  /** Tageslimit und bisheriger Verbrauch laut Konto. */
  account?: { limit: number; used: number };
  extraRates?: Record<string, number>;
  /** Rendite der zehnjährigen Anleihe in Prozent. */
  bondYield?: number;
  /** Inflationsprognose in Prozent je IWF-Ländercode. */
  inflation?: Record<string, number>;
  /** Splits je Symbol im Format von EODHD ("8.000000/1.000000"); ohne Angabe ist der Abruf gesperrt. */
  splits?: Record<string, { date: string; split: string }[]>;
  /** Dividenden je Symbol, `404` als Fehler; ohne Angabe ist der Abruf gesperrt. */
  dividends?: Record<string, { date: string; value: number; currency: string }[] | number>;
  /** Fundamentaldaten je Symbol, eine Zahl als Fehler, fehlende sind unbekannt (404); ohne Angabe ist der Abruf gesperrt. */
  fundamentals?: Record<string, object | number>;
}

/** Abrufe von Kursen, ohne Dividenden, Splits und Abschlüsse danach. */
const priceCalls = (calls: string[]) => calls.filter((c) => !/^(dividenden|splits|abschluss) /.test(c));

/** Stellt EZB, Zusatzkurse und EODHD nach und merkt sich die abgefragten Adressen (ohne Token). */
function fakeFetch(fake: Fake) {
  const calls: string[] = [];
  const fetchFn = (async (input: string | URL) => {
    const url = new URL(String(input));
    if (url.hostname.includes("data-api.ecb")) {
      return new Response(fake.bondYield === undefined ? "" : `KEY,TIME_PERIOD,OBS_VALUE\nYC,2026-11-18,${fake.bondYield}`, {
        status: fake.bondYield === undefined ? 500 : 200,
      });
    }
    if (url.hostname.includes("imf.org")) {
      const forecast = (value: number) => ({ 2027: value, 2028: value, 2029: value, 2030: value });
      return fake.inflation
        ? Response.json({ values: { PCPIPCH: Object.fromEntries(Object.entries(fake.inflation).map(([k, v]) => [k, forecast(v)])) } })
        : new Response("", { status: 500 });
    }
    // Vergleichsindex für den Verlauf der Portfolios: ein Kurs, nicht unter den Abrufen gezählt.
    if (url.pathname.includes("SPYI.DE"))
      return Response.json({ chart: { result: [{ timestamp: [1763424000], indicators: { quote: [{ close: [100] }] } }] } });
    if (url.hostname.includes("ecb")) return new Response(ECB, { status: fake.ecbOk === false ? 500 : 200 });
    if (url.hostname.includes("er-api")) return Response.json({ result: "success", rates: fake.extraRates ?? {} });
    const [kind, ...rest] = url.pathname.replace("/api/", "").split("/");
    const symbol = decodeURIComponent(rest.join("/"));
    if (kind === "user") {
      const account = fake.account ?? { limit: 100000, used: 0 };
      return Response.json({ dailyRateLimit: account.limit, apiRequests: account.used, subscriptionType: "test" });
    }
    if (kind === "eod-bulk-last-day") {
      calls.push(`sammel ${symbol}`);
      if (!fake.bulk) return new Response("", { status: 403 });
      return Response.json(
        Object.entries(fake.bulk)
          .filter(([id]) => id.endsWith(`.${symbol}`))
          .map(([id, close]) => ({ code: id.slice(0, id.lastIndexOf(".")), date: "2026-11-18", close })),
      );
    }
    if (kind === "splits") {
      calls.push(`splits ${symbol}`);
      return fake.splits ? Response.json(fake.splits[symbol] ?? []) : new Response("", { status: 403 });
    }
    if (kind === "div") {
      calls.push(`dividenden ${symbol}`);
      const rows = fake.dividends ? (fake.dividends[symbol] ?? []) : 403;
      return typeof rows === "number" ? new Response("", { status: rows }) : Response.json(rows);
    }
    if (kind === "fundamentals") {
      calls.push(`abschluss ${symbol}`);
      const answer = fake.fundamentals ? (fake.fundamentals[symbol] ?? 404) : 403;
      return typeof answer === "number" ? new Response("", { status: answer }) : Response.json(answer);
    }
    if (kind === "search") {
      calls.push(`suche ${symbol}`);
      const close = fake.search?.[symbol];
      const [Code, Exchange] = symbol.split(".");
      return Response.json(
        close === undefined
          ? []
          : [{ Code, Exchange, Name: symbol, Type: "Common Stock", previousClose: close, previousCloseDate: "2026-11-18" }],
      );
    }
    calls.push(`${symbol} ${url.searchParams.get("from")} ${url.searchParams.get("to")}`);
    const answer = fake.closes?.[symbol] ?? 404;
    return typeof answer === "number" ? new Response("", { status: answer }) : Response.json(answer);
  }) as typeof fetch;
  return { fetchFn, calls };
}

function setup() {
  const db = new Database(":memory:");
  db.addStockIfMissing(stock("A.XETRA"));
  db.addStockIfMissing(stock("B.US", { priceCurrency: "USD" }));
  db.addStockIfMissing(stock("VORRAT.US", { watched: false }));
  db.saveFundamentals("A.XETRA", years, "eodhd");
  return db;
}

describe("runDailySync", () => {
  it("lädt Kurse und Wechselkurse und speichert Bewertungen, Portfolios und den Lauf", async () => {
    const db = setup();
    const portfolio = db.createPortfolio("Depot", "fokussiert");
    db.setCash(portfolio, 1000);
    db.setHolding(portfolio, "A.XETRA", 10);
    const { fetchFn, calls } = fakeFetch({
      closes: {
        "A.XETRA": [
          { date: "2026-11-18", close: 39 },
          { date: "2026-11-19", close: 40 },
        ],
        "B.US": [{ date: "2026-11-19", close: 125 }],
        "VORRAT.US": [{ date: "2026-11-19", close: 7 }],
      },
    });

    const report = await runDailySync(db, "geheim", NOW, fetchFn);

    expect(syncSucceeded(report)).toBe(true);
    expect(report).toMatchObject({ date: "2026-11-19", fxDate: "2026-11-19", pricesLoaded: 3, valuations: 2, portfolios: 1 });
    // Gehaltene Titel zuerst, dann die Watchlist, dann der Vorrat. Ohne gespeicherten Kurs die längste erlaubte Historie.
    expect(priceCalls(calls)).toEqual(["A.XETRA 2025-11-24 2026-11-19", "B.US 2025-11-24 2026-11-19", "VORRAT.US 2025-11-24 2026-11-19"]);
    expect(db.latestPrice("A.XETRA")).toEqual({ date: "2026-11-19", close: 40 });
    expect(db.latestFxRate("USD")).toBe(1.25);
    expect(db.latestValuation("A.XETRA")).toMatchObject({ date: "2026-11-19", price: 40 });
    // Der Vorrat bekommt eine Momentaufnahme, aber keinen Verlauf.
    expect(db.latestValuation("VORRAT.US")).toBeNull();
    expect(db.screening({}, 10).map((r) => r.stock.id)).toEqual(["A.XETRA"]);
    expect(db.portfolioSnapshots(portfolio, 5)).toMatchObject([{ date: "2026-11-19", totalEur: 1400 }]);
    expect(db.latestSyncRun()).toMatchObject({ ok: true });
    db.close();
  });

  it("holt nach einer Pause die Kurse ab dem letzten gespeicherten Tag und überspringt aktuelle", async () => {
    const db = setup();
    db.saveRawCloses("A.XETRA", [{ date: "2026-10-20", close: 38 }]);
    db.saveRawCloses("B.US", [{ date: "2026-11-18", close: 120 }]);
    db.saveRawCloses("VORRAT.US", [{ date: "2026-11-17", close: 7 }]);
    const { fetchFn, calls } = fakeFetch({ closes: { "A.XETRA": [], "VORRAT.US": [] } });
    const report = await runDailySync(db, "geheim", NOW, fetchFn);
    expect(priceCalls(calls)).toEqual(["A.XETRA 2026-10-20 2026-11-19", "VORRAT.US 2026-11-09 2026-11-19"]);
    expect(report.pricesCurrent).toBe(1);
    db.close();
  });

  it("hält das Tagesbudget ein: gehaltene Titel zuerst, der Rest wartet, der Vorrat bleibt außen vor", async () => {
    const db = setup();
    db.addStockIfMissing(stock("C.US"));
    const portfolio = db.createPortfolio("Depot", "global");
    db.setHolding(portfolio, "C.US", 5);
    db.saveRawCloses("A.XETRA", [{ date: "2026-11-10", close: 38 }]);
    db.saveRawCloses("B.US", [{ date: "2026-11-12", close: 120 }]);
    // 20 Abrufe am Tag, 16 verbraucht, 2 bleiben in Reserve: Platz für zwei Kurse.
    const { fetchFn, calls } = fakeFetch({ closes: { "A.XETRA": [], "C.US": [], "B.US": [] }, account: { limit: 20, used: 16 } });

    const report = await runDailySync(db, "geheim", NOW, fetchFn);

    expect(report.budget).toBe(2);
    expect(calls.map((c) => c.split(" ")[0])).toEqual(["C.US", "A.XETRA"]);
    expect(report.pricesDeferred).toEqual(["B.US"]);
    expect(syncSucceeded(report)).toBe(false);
    db.close();
  });

  it("stellt nach dem Tageslimit die übrigen beobachteten Titel zurück, statt sie zu verschweigen", async () => {
    const db = setup();
    const { fetchFn } = fakeFetch({ closes: { "A.XETRA": 402 } });
    const report = await runDailySync(db, "geheim", NOW, fetchFn);
    expect(report.priceErrors).toEqual([{ id: "A.XETRA", error: "HTTP 402 (Tageslimit erreicht)" }]);
    expect(report.pricesDeferred).toEqual(["B.US"]);
    expect(report.pricesTracked).toBe(2);
    db.close();
  });

  it("pausiert Titel im Datenvorrat, deren Kurs dreimal nicht kam, und versucht sie nach 30 Tagen erneut", async () => {
    const db = setup();
    const day = (offset: number) => new Date(NOW.getTime() + offset * 86_400_000);
    const tried = (calls: string[]) => calls.filter((c) => c.startsWith("VORRAT.US ")).length;
    const dead = fakeFetch({ closes: { "A.XETRA": [], "B.US": [], "VORRAT.US": 404 } });

    for (const offset of [0, 1, 2]) {
      await runDailySync(db, "geheim", day(offset), dead.fetchFn);
    }
    expect(tried(dead.calls)).toBe(3);
    expect(db.priceFailures().get("VORRAT.US")).toMatchObject({ attempts: 3 });

    const paused = fakeFetch({ closes: { "A.XETRA": [], "B.US": [], "VORRAT.US": 404 } });
    await runDailySync(db, "geheim", day(3), paused.fetchFn);
    expect(tried(paused.calls)).toBe(0);

    const later = fakeFetch({ closes: { "A.XETRA": [], "B.US": [], "VORRAT.US": [{ date: "2026-12-20", close: 9 }] } });
    await runDailySync(db, "geheim", day(33), later.fetchFn);
    expect(tried(later.calls)).toBe(1);
    expect(db.priceFailures().has("VORRAT.US")).toBe(false);
    db.close();
  });

  it("schätzt die Kosten des nächsten Abgleichs wie der Abgleich selbst", () => {
    const db = setup();
    db.saveRawCloses("A.XETRA", [{ date: "2026-11-19", close: 40 }]);
    expect(planPrices(db, NOW)).toEqual({
      current: 1,
      stale: 2,
      yahoo: 0,
      neverPriced: 2,
      paused: 0,
      bulkCalls: 0,
      singleCalls: 2,
      stragglers: 0,
      stockpileSkipped: 0,
    });
    // Kleiner Tarif: Der Datenvorrat bekommt keine Kurse, die Watchlist einzeln.
    expect(planPrices(db, NOW, 20)).toMatchObject({ singleCalls: 1, stockpileSkipped: 1 });
    for (let i = 0; i < 150; i++) db.addStockIfMissing(stock(`T${i}.US`, { watched: false }));
    db.recordPriceFailure("T0.US", "HTTP 404", "2026-11-18");
    db.recordPriceFailure("T0.US", "HTTP 404", "2026-11-18");
    db.recordPriceFailure("T0.US", "HTTP 404", "2026-11-18");
    // 151 Titel an der US-Börse (einer pausiert): ein Sammelabruf, die Titel ohne Kurs kommen höchstens einzeln dazu.
    expect(planPrices(db, NOW)).toMatchObject({ stale: 151, paused: 1, bulkCalls: 100, singleCalls: 0, stragglers: 151 });
    // B.US steht auf der Watchlist und kommt einzeln; die 150 Vorrats-Titel bleiben ohne Kurs.
    expect(planPrices(db, NOW, 499)).toMatchObject({ bulkCalls: 0, singleCalls: 1, stockpileSkipped: 150 });
  });

  it("zählt eine leere Antwort im Datenvorrat als Fehlschlag, bei beobachteten Titeln nicht", async () => {
    const db = setup();
    const { fetchFn } = fakeFetch({ closes: { "A.XETRA": [], "B.US": [], "VORRAT.US": [] } });
    await runDailySync(db, "geheim", NOW, fetchFn);
    expect([...db.priceFailures().keys()]).toEqual(["VORRAT.US"]);
    db.close();
  });

  it("holt Splits für Titel mit manuellem Rückfluss und bereinigt den Betrag je Aktie", async () => {
    const db = setup();
    db.setManualInput("A.XETRA", "payoutLevel", 8);
    // Der Split liegt nach dem Setzen des Werts; ein Datum in der Zukunft, damit der Test nicht von der Uhr abhängt.
    const splits = { "A.XETRA": [{ date: "2099-01-02", split: "8.000000/1.000000" }] };
    const { fetchFn, calls } = fakeFetch({ closes: { "A.XETRA": [{ date: "2026-11-19", close: 5 }] }, splits });

    await runDailySync(db, "geheim", NOW, fetchFn);

    expect(calls).toContain("splits A.XETRA");
    expect(db.splits("A.XETRA")).toEqual([{ date: "2099-01-02", ratio: 8 }]);
    const { valuation, proposals } = computeValuation(db, db.stock("A.XETRA")!, "2099-01-03");
    expect(valuation.inputs.payoutLevel).toBe(1);
    expect(proposals.notes.some((n) => n.startsWith("Rückflussniveau vom") && n.includes("8 wird zu 1"))).toBe(true);
    db.close();
  });

  it("holt keine Splits, wenn das Budget für die Kurse aufgebraucht ist", async () => {
    const db = setup();
    db.setManualInput("A.XETRA", "payoutLevel", 8);
    const { fetchFn, calls } = fakeFetch({ closes: { "A.XETRA": [], "B.US": [] }, account: { limit: 20, used: 16 }, splits: {} });

    await runDailySync(db, "geheim", NOW, fetchFn);

    expect(calls.some((c) => c.startsWith("splits"))).toBe(false);
    db.close();
  });

  it("nimmt bei gesperrter Kurshistorie den Schlusskurs aus der Symbolsuche", async () => {
    const db = setup();
    db.addStockIfMissing(stock("IMB.LSE", { priceCurrency: "GBP", priceDivisor: 100 }));
    const { fetchFn, calls } = fakeFetch({
      closes: { "A.XETRA": 403, "B.US": 403, "IMB.LSE": 403, "VORRAT.US": 403 },
      search: { "A.XETRA": 41, "IMB.LSE": 2849, "VORRAT.US": 7 },
    });

    const report = await runDailySync(db, "geheim", NOW, fetchFn);

    // Die Sperre wird einmal festgestellt, danach geht es direkt über die Suche.
    expect(priceCalls(calls).filter((c) => !c.startsWith("suche"))).toHaveLength(1);
    expect(db.latestPrice("A.XETRA")).toEqual({ date: "2026-11-18", close: 41 });
    expect(db.latestPrice("IMB.LSE")).toEqual({ date: "2026-11-18", close: 28.49 });
    expect(report.pricesLoaded).toBe(3);
    expect(report.priceErrors).toEqual([{ id: "B.US", error: "kein Kurs in der Symbolsuche" }]);
    expect(JSON.stringify(report)).not.toContain("geheim");
    db.close();
  });

  it("läuft ohne Wechselkurse und ohne Token weiter und meldet den Lauf als unvollständig", async () => {
    const db = setup();
    db.saveRawCloses("A.XETRA", [{ date: "2026-11-10", close: 39 }]);
    const { fetchFn, calls } = fakeFetch({ ecbOk: false });

    const report = await runDailySync(db, null, NOW, fetchFn);

    expect(calls).toEqual([]);
    expect(syncSucceeded(report)).toBe(false);
    expect(report.fxError).toContain("500");
    expect(report.priceErrors.map((e) => e.id)).toEqual(["B.US", "A.XETRA"]);
    // Die Bewertung wird trotzdem mit dem letzten bekannten Kurs gespeichert.
    expect(db.latestValuation("A.XETRA")).toMatchObject({ date: "2026-11-19", price: 39 });
    expect(db.latestSyncRun()).toMatchObject({ ok: false });
    db.close();
  });

  it("ergänzt Wechselkurse für Währungen, die die EZB nicht führt", async () => {
    const db = setup();
    db.addStockIfMissing(stock("HSBK.LSE", { reportingCurrency: "KZT", priceCurrency: "USD" }));
    const { fetchFn } = fakeFetch({ extraRates: { KZT: 487.5, USD: 9 } });
    await runDailySync(db, null, NOW, fetchFn);
    expect(db.latestFxRate("KZT")).toBe(487.5);
    // Kurse der EZB werden nicht überschrieben.
    expect(db.latestFxRate("USD")).toBe(1.25);
    db.close();
  });
});

describe("Dividenden und Splits der beobachteten Titel", () => {
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000);
  const kinds = (calls: string[]) => calls.filter((c) => /^(dividenden|splits) /.test(c));
  const closes = { "A.XETRA": [], "B.US": [], "VORRAT.US": [] };

  it("lädt sie nach, wenn sie fehlen oder älter als eine Woche sind, nicht für den Datenvorrat", async () => {
    const db = setup();
    const payment = { date: "2026-11-10", value: 2, currency: "EUR" };
    const first = fakeFetch({ closes, splits: {}, dividends: { "A.XETRA": [payment] } });
    const report = await runDailySync(db, "geheim", NOW, first.fetchFn);
    expect(kinds(first.calls)).toEqual(["dividenden A.XETRA", "splits A.XETRA", "dividenden B.US", "splits B.US"]);
    expect(report).toMatchObject({ dividendsLoaded: 2, dividendErrors: [] });
    expect(db.dividends("A.XETRA")).toMatchObject([payment]);
    expect(db.dividends("B.US")).toEqual([]);
    expect(db.dividends("VORRAT.US")).toBeNull();

    const nextDay = fakeFetch({ closes, splits: {}, dividends: {} });
    await runDailySync(db, "geheim", day(1), nextDay.fetchFn);
    expect(kinds(nextDay.calls)).toEqual([]);

    // Nach einer Woche wieder, gehaltene zuerst; eine leere Antwort löscht bekannte Zahlungen nicht.
    db.setHolding(db.createPortfolio("Depot", "fokussiert"), "B.US", 1);
    const nextWeek = fakeFetch({ closes, splits: {}, dividends: {} });
    await runDailySync(db, "geheim", day(8), nextWeek.fetchFn);
    expect(kinds(nextWeek.calls)[0]).toBe("dividenden B.US");
    expect(kinds(nextWeek.calls)).toContain("dividenden A.XETRA");
    expect(db.dividends("A.XETRA")).toMatchObject([payment]);
    db.close();
  });

  it("nimmt nur den Rest des Budgets und hört auf, wenn der Tarif sie nicht enthält", async () => {
    const db = setup();
    // 20 Abrufe am Tag, 14 verbraucht, 2 in Reserve: zwei Kurse, dann reicht es für einen Titel (Dividenden und Splits).
    const tight = fakeFetch({ closes, splits: {}, dividends: {}, account: { limit: 20, used: 14 } });
    await runDailySync(db, "geheim", NOW, tight.fetchFn);
    expect(kinds(tight.calls)).toEqual(["dividenden A.XETRA", "splits A.XETRA"]);
    const blocked = fakeFetch({ closes });
    const fresh = setup();
    const report = await runDailySync(fresh, "geheim", NOW, blocked.fetchFn);
    expect(kinds(blocked.calls)).toEqual(["dividenden A.XETRA"]);
    expect(report.dividendErrors).toEqual([{ id: "A.XETRA", error: "HTTP 403" }]);
    // Fehlende Dividenden machen den Abgleich nicht unvollständig.
    expect(syncSucceeded(report)).toBe(true);
    db.close();
    fresh.close();
  });

  it("lässt sich von einem Titel ohne Antwort nicht aufhalten und holt Splits auch für eigene Werte eines Nutzers", async () => {
    const db = setup();
    const user = db.signIn("leser@example.org", false);
    db.setInputOverride(user.id, "B.US", "payoutLevel", 8);
    const { fetchFn, calls } = fakeFetch({ closes, splits: {}, dividends: { "A.XETRA": 404 } });
    const report = await runDailySync(db, "geheim", NOW, fetchFn);
    expect(report).toMatchObject({ dividendsLoaded: 1, dividendErrors: [{ id: "A.XETRA", error: "HTTP 404" }] });
    // Die Splits von B.US kamen schon für den eigenen Rückfluss und werden nicht noch einmal geholt.
    expect(kinds(calls)).toEqual(["splits B.US", "dividenden A.XETRA", "dividenden B.US"]);
    db.close();
  });
});

describe("Jahresabschlüsse", () => {
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000);
  const statements = (calls: string[]) => calls.filter((c) => c.startsWith("abschluss ")).map((c) => c.slice("abschluss ".length));
  const closes = { "A.XETRA": [], "B.US": [], "VORRAT.US": [] };
  const all = { "A.XETRA": fundamentalsAnswer("A"), "B.US": fundamentalsAnswer("B"), "VORRAT.US": fundamentalsAnswer("V") };
  const base = { closes, splits: {}, dividends: {} };

  it("frischt Bestand und Watchlist nach einer Woche auf, den Datenvorrat nach einem Monat", async () => {
    const db = setup();
    db.saveRawDocument("VORRAT.US", "eodhd-fundamentals", "{}");
    const first = fakeFetch({ ...base, fundamentals: all });
    const report = await runDailySync(db, "geheim", day(0), first.fetchFn);
    expect(statements(first.calls)).toEqual(["A.XETRA", "B.US"]);
    // A.XETRA hatte 2025 schon, B.US noch keine Abschlüsse.
    expect(report.fundamentals).toMatchObject({ tracked: 2, stockpile: 0, newYears: 1, errors: [], stopped: null });
    // Die neuen Zahlen gehen noch in die Bewertung dieses Laufs ein.
    expect(db.latestFiscalYear("B.US")).toBe(2025);

    const nextDay = fakeFetch({ ...base, fundamentals: all });
    await runDailySync(db, "geheim", day(1), nextDay.fetchFn);
    expect(statements(nextDay.calls)).toEqual([]);

    db.setHolding(db.createPortfolio("Depot", "fokussiert"), "B.US", 1);
    const nextWeek = fakeFetch({ ...base, fundamentals: all });
    await runDailySync(db, "geheim", day(8), nextWeek.fetchFn);
    expect(statements(nextWeek.calls)).toEqual(["B.US", "A.XETRA"]);

    const nextMonth = fakeFetch({ ...base, fundamentals: all });
    const later = await runDailySync(db, "geheim", day(31), nextMonth.fetchFn);
    expect(statements(nextMonth.calls)).toContain("VORRAT.US");
    expect(later.fundamentals).toMatchObject({ tracked: 2, stockpile: 1 });
    db.close();
  });

  it("verteilt den Datenvorrat über den Monat, die ältesten zuerst, und lässt drei Viertel des Restbudgets frei", async () => {
    const db = setup();
    for (let i = 0; i < 90; i++) {
      const id = `V${String(i).padStart(2, "0")}.XETRA`;
      db.addStockIfMissing(stock(id, { watched: false }));
      db.saveRawCloses(id, [{ date: day(31).toISOString().slice(0, 10), close: 1 }]);
      db.saveRawDocument(id, "eodhd-fundamentals", "{}");
    }
    expect(planFundamentals(db, day(31), 100_000)).toEqual({ tracked: 2, stockpile: 3 });
    // Unter 500 Abrufen am Tag kein Datenvorrat, danach zählt, was nach den Kursen übrig ist.
    expect(planFundamentals(db, day(31), 499)).toEqual({ tracked: 2, stockpile: 0 });
    expect(planFundamentals(db, day(31), 15)).toEqual({ tracked: 1, stockpile: 0 });
    expect(planFundamentals(db, day(31), 5)).toEqual({ tracked: 0, stockpile: 0 });
    const { fetchFn, calls } = fakeFetch({ ...base, fundamentals: {} });
    const report = await runDailySync(db, "geheim", day(31), fetchFn);
    expect(statements(calls)).toEqual(["A.XETRA", "B.US", "V00.XETRA", "V01.XETRA", "V02.XETRA"]);
    expect(report.fundamentals).toMatchObject({ stockpileFailed: 3, stopped: null });
    db.close();
  });

  it("stellt Titel ohne Antwort hinten an und lässt gespeicherte Abschlüsse stehen", async () => {
    const db = setup();
    const empty = { ...fundamentalsAnswer("A"), Financials: {} };
    const first = fakeFetch({ ...base, fundamentals: { "A.XETRA": empty } });
    const report = await runDailySync(db, "geheim", day(0), first.fetchFn);
    expect(report.fundamentals?.errors).toEqual([
      { id: "A.XETRA", error: "keine Jahresabschlüsse" },
      { id: "B.US", error: "HTTP 404" },
    ]);
    // Fehlende Abschlüsse machen den Abgleich nicht unvollständig.
    expect(syncSucceeded(report)).toBe(true);
    expect(db.fundamentals("A.XETRA")).toHaveLength(10);
    const nextDay = fakeFetch({ ...base, fundamentals: all });
    await runDailySync(db, "geheim", day(1), nextDay.fetchFn);
    expect(statements(nextDay.calls)).toEqual([]);
    db.close();
  });

  it("überschreibt keine Jahre aus einem Geschäftsbericht oder per CSV", async () => {
    const db = setup();
    const own = { ...years.at(-1)!, revenue: 4711 };
    db.saveFundamentals("A.XETRA", [own], "bericht");
    await runDailySync(db, "geheim", day(0), fakeFetch({ ...base, fundamentals: all }).fetchFn);
    const stored = db.fundamentals("A.XETRA");
    expect(stored.find((y) => y.fiscalYear === 2025)?.revenue).toBe(4711);
    expect(stored.find((y) => y.fiscalYear === 2024)?.revenue).toBe(1000);
    db.close();
  });

  it("hört auf, wenn der Tarif sie nicht enthält oder der Anbieter ausfällt, und versucht es am nächsten Tag wieder", async () => {
    const db = setup();
    const blocked = fakeFetch({ closes });
    const report = await runDailySync(db, "geheim", day(0), blocked.fetchFn);
    expect(report.fundamentals).toMatchObject({ tracked: 0, errors: [], stopped: "HTTP 403 (Tarif enthält diese Daten nicht)" });
    // Ein Tarif ohne Dividenden kann trotzdem Abschlüsse enthalten.
    const onlyStatements = fakeFetch({ closes, fundamentals: all });
    await runDailySync(db, "geheim", day(1), onlyStatements.fetchFn);
    expect(statements(onlyStatements.calls)).toEqual(["A.XETRA", "B.US"]);

    for (let i = 0; i < 100; i++) db.addStockIfMissing(stock(`W${i}.US`));
    const down = fakeFetch({ ...base, fundamentals: Object.fromEntries(Array.from({ length: 100 }, (_, i) => [`W${i}.US`, 500])) });
    const outage = await runDailySync(db, "geheim", day(1), down.fetchFn);
    expect(outage.fundamentals?.stopped).toBe("10 Störungen in Folge");
    expect(statements(down.calls).length).toBeLessThan(15);
    db.close();
  });
});

describe("Sammelabruf", () => {
  it("holt die Kurse einer Börse mit vielen Titeln in einem Abruf und den Rest einzeln", async () => {
    const db = setup();
    const many: Record<string, number> = {};
    for (let i = 0; i < 160; i++) {
      db.addStockIfMissing(stock(`T${i}.US`, { watched: false }));
      many[`T${i}.US`] = 10 + i;
    }
    const { fetchFn, calls } = fakeFetch({
      bulk: many,
      closes: { "A.XETRA": [{ date: "2026-11-18", close: 40 }], "B.US": [{ date: "2026-11-18", close: 5 }], "VORRAT.US": [] },
    });

    const report = await runDailySync(db, "geheim", NOW, fetchFn);

    expect(calls.filter((c) => c.startsWith("sammel"))).toEqual(["sammel US"]);
    // B.US und VORRAT.US stehen nicht im Sammelabruf und werden einzeln geholt, A.XETRA ebenso (zu wenige Titel an der Börse).
    expect(
      priceCalls(calls)
        .filter((c) => !c.startsWith("sammel"))
        .map((c) => c.split(" ")[0])
        .sort(),
    ).toEqual(["A.XETRA", "B.US", "VORRAT.US"]);
    expect(db.latestPrice("T7.US")).toEqual({ date: "2026-11-18", close: 17 });
    // VORRAT.US liefert eine leere Antwort: im Datenvorrat ein Fehlschlag, kein geladener Kurs.
    expect(report.pricesLoaded).toBe(162);
    expect(db.priceFailures().has("VORRAT.US")).toBe(true);
    expect(report.budget).toBe(100000 - 2 - 100);
    db.close();
  });
});

describe("Bezugsgrößen", () => {
  it("speichert Anleiherendite und Inflationsprognosen und behält bei einem Ausfall die alten Werte", async () => {
    const db = setup();
    db.addStockIfMissing(stock("HSBK.LSE", { reportingCurrency: "KZT", priceCurrency: "USD" }));
    const first = await runDailySync(db, null, NOW, fakeFetch({ bondYield: 3.41, inflation: { EURO: 2.25, KAZ: 6.55, USA: 2.2 } }).fetchFn);
    expect(first.referenceErrors).toEqual([]);
    expect(db.referenceRate("bond:EUR10Y")).toBeCloseTo(0.0341);
    expect(db.referenceRate("inflation:KZT")).toBeCloseTo(0.0655);
    expect(db.referenceRate("inflation:EUR")).toBeCloseTo(0.0225);

    const second = await runDailySync(db, null, NOW, fakeFetch({}).fetchFn);
    expect(second.referenceErrors).toHaveLength(2);
    expect(db.referenceRate("bond:EUR10Y")).toBeCloseTo(0.0341);
    db.close();
  });
});

describe("looksImplausible", () => {
  it("meldet Rückflüsse und Gewinne, die nicht zum Kurs passen", () => {
    expect(looksImplausible(28.49, 2.12, 2.99)).toBe(false);
    expect(looksImplausible(16.4, 20.03, 2)).toBe(true);
    expect(looksImplausible(9, 0.5, 5)).toBe(true);
    expect(looksImplausible(10, 2.5, 5)).toBe(false);
    expect(looksImplausible(null, 5, 5)).toBe(false);
    expect(looksImplausible(10, undefined, null)).toBe(false);
  });
});

describe("Titel von Yahoo", () => {
  /** Yahoo antwortet je Kürzel mit Kursen oder einem Fehler; alles andere geht an die nachgebaute EODHD. */
  function withYahoo(answers: Record<string, number[] | number>, base: typeof fetch) {
    const calls: string[] = [];
    const fetchFn = (async (input: string | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      if (!url.hostname.includes("yahoo") || url.pathname.includes("SPYI.DE")) return base(input, init);
      const symbol = decodeURIComponent(url.pathname.split("/").at(-1)!);
      calls.push(`${symbol} ${url.searchParams.get("range")}`);
      const answer = answers[symbol] ?? 404;
      if (typeof answer === "number") return new Response("", { status: answer });
      const start = Date.UTC(2026, 10, 18, 14, 30) / 1000;
      return Response.json({
        chart: {
          result: [
            {
              meta: { currency: "JPY", gmtoffset: 0 },
              timestamp: answer.map((_, i) => start + i * 86_400),
              indicators: { quote: [{ close: answer }] },
            },
          ],
        },
      });
    }) as typeof fetch;
    return { fetchFn, calls };
  }

  it("holt ihre Kurse ohne Budget bei EODHD und warnt nach drei Fehlschlägen in Folge", async () => {
    const db = setup();
    db.addStockIfMissing(stock("7203.T.YAHOO", { source: "yahoo", yahooSymbol: "7203.T", priceCurrency: "JPY" }));
    db.addStockIfMissing(stock("9999.T.YAHOO", { source: "yahoo", yahooSymbol: "9999.T", priceCurrency: "JPY" }));
    db.saveRawCloses("9999.T.YAHOO", [{ date: "2026-11-15", close: 10 }]);
    const eodhd = fakeFetch({ closes: { "A.XETRA": [{ date: "2026-11-19", close: 40 }], "B.US": [], "VORRAT.US": [] } });
    const { fetchFn, calls } = withYahoo({ "7203.T": [3000, 3100] }, eodhd.fetchFn);

    expect(planPrices(db, NOW)).toMatchObject({ stale: 3, yahoo: 2 });
    const report = await runDailySync(db, "geheim", NOW, fetchFn);
    // Ohne gespeicherten Kurs ein Jahr, nach vier Tagen Lücke fünf Tage; EODHD sieht die Titel von Yahoo nicht.
    expect(calls.slice(0, 2)).toEqual(["7203.T 1y", "9999.T 5d"]);
    // Danach die ganze Historie samt Dividenden; sie kostet kein Budget bei EODHD.
    expect(calls).toContain("7203.T max");
    expect(report.dividendsLoaded).toBe(1);
    expect(eodhd.calls.some((call) => call.includes("YAHOO"))).toBe(false);
    expect(db.latestPrice("7203.T.YAHOO")).toEqual({ date: "2026-11-19", close: 3100 });
    expect(report.priceErrors).toEqual([{ id: "9999.T.YAHOO", error: "Yahoo: HTTP 404" }]);
    expect(failingYahooStocks(db)).toEqual([]);

    await runDailySync(db, "geheim", NOW, fetchFn);
    await runDailySync(db, "geheim", NOW, fetchFn);
    expect(failingYahooStocks(db).map((f) => [f.stock.id, f.attempts])).toEqual([["9999.T.YAHOO", 3]]);
    // Ohne Kürzel ein Fehler, ohne Abruf.
    db.addStockIfMissing(stock("OHNE.YAHOO", { source: "yahoo", yahooSymbol: null }));
    const second = await runDailySync(db, null, NOW, withYahoo({}, fakeFetch({}).fetchFn).fetchFn);
    expect(second.priceErrors).toContainEqual({ id: "OHNE.YAHOO", error: "Yahoo: kein Kürzel bei Yahoo" });
    db.close();
  });
});
