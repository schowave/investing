import { describe, expect, it } from "vitest";
import { Database, type NewStock } from "../data/db.ts";
import type { Listing } from "../data/listings.ts";
import { fakeEodhd, testContext } from "../test/eodhd.ts";
import { stock } from "../test/fixtures.ts";
import { runJob } from "./registry.ts";
import { matchPositions, syncWikifolios, UNIVERSE_MAX_AGE_DAYS } from "./wikifolio.ts";

const credentials = { clientApiKey: "c", userApiKey: "u" };
const IMB = "GB0004544929";
const BAT = "GB0002875804";
const ETF = "IE00B4L5Y983";

const listing = (id: string, isin: string, change: Partial<NewStock> = {}): NewStock => ({ ...stock, id, name: id, isin, ...change });

/** Trading-API mit einem Wikifolio; `universe` sind die Seiten des Anlageuniversums. */
function fakeWikifolio(answer: object, universe: string[][] = [[IMB, BAT]]) {
  const calls: string[] = [];
  const fetchFn = (async (input: URL | RequestInfo, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push(`${init?.method ?? "GET"} ${url.pathname}`);
    if (url.pathname === "/v1/sessions") return init?.method === "POST" ? Response.json({ sessionToken: "s" }) : new Response("");
    if (url.pathname === "/v1/wikifolios/WF0SHYSEL") return Response.json(answer);
    if (url.pathname === "/v1/wikifolios/WF0SHYSEL/underlyings") {
      const page = Number(url.searchParams.get("pageNumber"));
      return Response.json({ results: universe[page - 1]!.map((isin) => ({ isin })), pageNumber: page, totalPages: universe.length });
    }
    return new Response("", { status: 404 });
  }) as typeof fetch;
  return { fetchFn, calls };
}

const answer = (positions: object[], cash = 5000) => ({
  wikifolioSymbol: "WF0SHYSEL",
  wikifolioStatus: "Test",
  cashAccountCurrentBalance: cash,
  totalValue: 100_000,
  baseCurrency: "EUR",
  positions,
});

function setup() {
  const db = new Database(":memory:");
  db.addStockIfMissing(listing("IMB.LSE", IMB));
  // Zweite Notiz derselben Aktie im Datenvorrat: Der Abgleich nimmt die auf der Watchlist.
  db.addStockIfMissing(listing("IMB.XETRA", IMB, { watched: false }));
  db.addStockIfMissing(listing("BATS.LSE", BAT));
  const id = db.createPortfolio("Shareholder Yield Select", "fokussiert");
  db.setWikifolio(id, "WF0SHYSEL");
  return { db, id };
}

describe("Positionen zuordnen", () => {
  const notiz = (id: string, watched: boolean): Listing => ({
    id,
    watched,
    assessed: false,
    common: true,
    priced: true,
  });
  const byIsin = new Map([[IMB, [notiz("IMB.XETRA", false), notiz("IMB.LSE", true)]]]);

  it("nimmt die Notiz auf der Watchlist vor der gehaltenen und fasst Stückzahlen zusammen", () => {
    const positions = [
      { isin: IMB, quantity: 100, averagePurchasePrice: 30 },
      { isin: IMB, quantity: 50, averagePurchasePrice: 31 },
    ];
    expect(matchPositions(positions, byIsin, new Map()).holdings).toEqual(new Map([["IMB.LSE", 150]]));
    expect(matchPositions(positions, byIsin, new Map([["IMB.XETRA", 10]])).holdings).toEqual(new Map([["IMB.LSE", 150]]));
    const imDatenvorrat = new Map([[IMB, [notiz("IMB.XETRA", false), notiz("IMB.DE", false)]]]);
    expect(matchPositions(positions, imDatenvorrat, new Map([["IMB.XETRA", 10]])).holdings).toEqual(new Map([["IMB.XETRA", 150]]));
  });

  it("nimmt bei zwei beobachteten Notizen die fertig bewertete, auch wenn die andere gehalten wird", () => {
    const beide = new Map([[IMB, [notiz("IMB.IL", true), { ...notiz("IMB.LSE", true), assessed: true }]]]);
    const position = [{ isin: IMB, quantity: 182, averagePurchasePrice: 30 }];
    expect(matchPositions(position, beide, new Map([["IMB.IL", 182]])).holdings).toEqual(new Map([["IMB.LSE", 182]]));
    // Eine bewertete Notiz außerhalb der Watchlist verdrängt die beobachtete nicht: Sonst stünde der Titel doppelt im Ziel.
    const eine = new Map([[IMB, [notiz("IMB.IL", true), { ...notiz("IMB.LSE", false), assessed: true }]]]);
    expect(matchPositions(position, eine, new Map()).holdings).toEqual(new Map([["IMB.IL", 182]]));
  });

  it("führt unbekannte ISINs mit Einstandswert, leere Positionen gar nicht", () => {
    const { holdings, unmatched } = matchPositions(
      [
        { isin: ETF, quantity: 10, averagePurchasePrice: 80 },
        { isin: ETF, quantity: 5, averagePurchasePrice: 90 },
        { isin: "XX0000000001", quantity: 1, averagePurchasePrice: null },
        { isin: BAT, quantity: 0, averagePurchasePrice: 40 },
      ],
      byIsin,
      new Map(),
    );
    expect(holdings.size).toBe(0);
    expect(unmatched).toEqual([
      { isin: ETF, quantity: 15, valueEur: 1250 },
      { isin: "XX0000000001", quantity: 1, valueEur: null },
    ]);
  });
});

describe("Wikifolio abgleichen", () => {
  it("übernimmt Bargeld und Bestand, bucht Unbekanntes unter sonstige Anlagen und lädt das Anlageuniversum", async () => {
    const { db, id } = setup();
    db.setHolding(id, "BATS.LSE", 999);
    const api = fakeWikifolio(
      answer([
        { underlying: IMB, quantity: 300, averagePurchasePrice: 29 },
        { underlying: ETF, quantity: 10, averagePurchasePrice: 80 },
      ]),
    );
    const { ctx, log } = testContext(db, api.fetchFn);
    const result = await syncWikifolios(ctx, { credentials, now: new Date("2026-11-24T06:00:00Z") });

    expect(result).toEqual({ summary: "1 von 1 Wikifolios abgeglichen", ok: true });
    expect(db.holdings(id)).toEqual(new Map([["IMB.LSE", 300]]));
    expect(db.portfolio(id)).toMatchObject({ cashEur: 5000, otherEur: 800, syncedAt: "2026-11-24T06:00:00.000Z" });
    expect(db.unmatchedPositions(id)).toEqual([{ isin: ETF, name: null, quantity: 10, valueEur: 800 }]);
    expect(db.tradable(id)).toEqual({
      stockIds: new Set(["IMB.LSE", "IMB.XETRA", "BATS.LSE"]),
      loadedAt: "2026-11-24T06:00:00.000Z",
      isins: 2,
    });
    expect(log.join("\n")).toContain("nicht zugeordnet: IE00B4L5Y983");
    expect(api.calls.at(-1)).toBe("DELETE /v1/sessions");
  });

  it("schlägt fehlende ISINs beim Anbieter nach und ordnet sie Notizen im Datenvorrat zu", async () => {
    const { db, id } = setup();
    const KBH = "US48666K1097";
    db.addStockIfMissing({ ...listing("KBH.US", KBH, { watched: false }), isin: null });
    const api = fakeWikifolio(
      answer([
        { underlying: IMB, quantity: 300, averagePurchasePrice: 29 },
        { underlying: KBH, quantity: 40, averagePurchasePrice: 50 },
        { underlying: ETF, quantity: 10, averagePurchasePrice: 80 },
      ]),
    );
    const eodhd = fakeEodhd({
      [`search/${KBH}`]: [{ Code: "KBH", Exchange: "US", Name: "KB Home", Type: "Common Stock", ISIN: null }],
      [`search/${ETF}`]: [],
    });
    const fetchFn = (async (url: URL | RequestInfo, init?: RequestInit) => {
      const { hostname } = new URL(String(url));
      if (hostname.endsWith("yahoo.com")) return Response.json({ quotes: [] });
      return hostname === "eodhd.com" ? eodhd(url, init) : api.fetchFn(url, init);
    }) as typeof fetch;
    const { ctx, log } = testContext(db, fetchFn);
    const sync = () => syncWikifolios(ctx, { credentials, now: new Date("2026-11-24T06:00:00Z") });

    expect(await sync()).toMatchObject({ ok: true });
    expect(db.holdings(id)).toEqual(
      new Map([
        ["IMB.LSE", 300],
        ["KBH.US", 40],
      ]),
    );
    expect(db.unmatchedPositions(id).map((u) => u.isin)).toEqual([ETF]);
    expect(log.join("\n")).toContain("ISIN beim Anbieter gefunden: KBH.US");
    // Bekanntes (IMB) kostet keinen Abruf, Gefundenes nur einmal.
    expect(eodhd.calls).toEqual([`search/${KBH}`, `search/${ETF}`]);
    await sync();
    expect(eodhd.calls.filter((c) => c === `search/${KBH}`)).toHaveLength(1);
  });

  it("gleicht auch ab, wenn das Nachschlagen scheitert oder der Token fehlt", async () => {
    for (const token of ["t", null]) {
      const { db, id } = setup();
      const api = fakeWikifolio(answer([{ underlying: ETF, quantity: 10, averagePurchasePrice: 80 }]));
      const { ctx, log } = testContext(db, api.fetchFn, { token });
      expect(await syncWikifolios(ctx, { credentials, now: new Date("2026-11-24T06:00:00Z") })).toMatchObject({ ok: true });
      expect(db.portfolio(id)).toMatchObject({ otherEur: 800 });
      expect(log.join("\n")).toContain(
        token
          ? "1 ISINs ließen sich bei EODHD nicht nachschlagen"
          : "Kein EODHD-Token: 1 ISINs aus dem Wikifolio wurden nicht nachgeschlagen.",
      );
    }
  });

  it("zählt eine Aktie zum Anlageuniversum, sobald ihre ISIN bekannt ist, auch nach dem Laden", async () => {
    const { db, id } = setup();
    db.addStockIfMissing(listing("SPAETER.US", "", { isin: undefined }));
    const { ctx, log } = testContext(db, fakeWikifolio(answer([]), [[IMB], ["US48666K1097"]]).fetchFn);
    await syncWikifolios(ctx, { credentials, now: new Date("2026-11-24T06:00:00Z") });
    expect(db.tradable(id)).toMatchObject({ stockIds: new Set(["IMB.LSE", "IMB.XETRA"]), isins: 2 });
    expect(log.join("\n")).toContain("Anlageuniversum: 2 ISINs, davon 2 Notizen bekannt");
    db.setIsin("SPAETER.US", "US48666K1097");
    expect(db.tradable(id)!.stockIds).toEqual(new Set(["IMB.LSE", "IMB.XETRA", "SPAETER.US"]));
  });

  it("lädt das Anlageuniversum erst nach einer Woche neu", async () => {
    const { db, id } = setup();
    const api = fakeWikifolio(answer([]));
    const { ctx } = testContext(db, api.fetchFn);
    const sync = (iso: string) => syncWikifolios(ctx, { credentials, now: new Date(iso) });
    await sync("2026-11-24T06:00:00Z");
    await sync("2026-11-30T06:00:00Z");
    expect(api.calls.filter((c) => c.endsWith("underlyings"))).toHaveLength(1);
    await sync(new Date(Date.parse("2026-11-24T06:00:00Z") + UNIVERSE_MAX_AGE_DAYS * 86_400_000).toISOString());
    expect(api.calls.filter((c) => c.endsWith("underlyings"))).toHaveLength(2);
    expect(db.tradable(id)!.loadedAt).toBe("2026-12-01T06:00:00.000Z");
  });

  it("gleicht je Nutzer mit dessen Schlüsseln ab und lässt Nutzer ohne Schlüssel beim letzten Stand", async () => {
    const { db, id } = setup();
    const stefan = db.signIn("stefan@example.org", false).id;
    const his = db.createPortfolio("Stefans Wikifolio", "fokussiert", "wikifolio", { wikifolio: "WF0SHYSEL" }, undefined, 3, null, stefan);
    const api = fakeWikifolio(answer([{ underlying: IMB, quantity: 10, averagePurchasePrice: 29 }]));
    const { ctx, log } = testContext(db, api.fetchFn);
    const asked: number[] = [];
    const keys = (userId: number) => {
      asked.push(userId);
      return userId === 1 ? credentials : null;
    };
    expect(await syncWikifolios(ctx, { credentials: keys, now: new Date("2026-11-24T06:00:00Z") })).toEqual({
      summary: "1 von 2 Wikifolios abgeglichen",
      ok: true,
    });
    expect(asked.sort()).toEqual([1, stefan]);
    expect(db.portfolio(id)!.syncedAt).not.toBeNull();
    expect(db.portfolio(his)).toMatchObject({ cashEur: 3, syncedAt: null });
    expect(log.join("\n")).toContain(`Schlüssel für wikifolio fehlen bei Nutzer ${stefan}`);
    expect(api.calls.filter((c) => c === "POST /v1/sessions")).toHaveLength(1);
  });

  it("meldet eine gescheiterte Anmeldung je Nutzer, ohne die anderen aufzuhalten", async () => {
    const { db } = setup();
    const fetchFn = (async () => new Response("", { status: 401 })) as typeof fetch;
    const { ctx, log } = testContext(db, fetchFn);
    expect(await syncWikifolios(ctx, { credentials, now: new Date() })).toEqual({
      summary: "0 von 1 Wikifolios abgeglichen, 1 fehlgeschlagen",
      ok: false,
    });
    expect(log.join("\n")).toContain("Anmeldung bei wikifolio");
  });

  it("lässt ohne Schlüssel den letzten Stand stehen", async () => {
    const { db, id } = setup();
    db.setCash(id, 42);
    const api = fakeWikifolio(answer([]));
    const { ctx, log } = testContext(db, api.fetchFn);
    expect(await syncWikifolios(ctx, { credentials: null, now: new Date() })).toMatchObject({ ok: true });
    expect(api.calls).toHaveLength(0);
    expect(db.portfolio(id)!.cashEur).toBe(42);
    expect(log.join("\n")).toContain("Schlüssel für wikifolio fehlen");
  });

  it("tut nichts ohne Portfolio mit Bestandsquelle wikifolio", async () => {
    const db = new Database(":memory:");
    db.createPortfolio("Depot", "global");
    const api = fakeWikifolio(answer([]));
    const { ctx } = testContext(db, api.fetchFn);
    expect(await syncWikifolios(ctx, { credentials, now: new Date() })).toMatchObject({ ok: true });
    expect(api.calls).toHaveLength(0);
  });

  it("meldet ein Wikifolio in fremder Währung als Fehler und ändert nichts", async () => {
    const { db, id } = setup();
    db.setCash(id, 42);
    const api = fakeWikifolio({ ...answer([]), baseCurrency: "USD" });
    const { ctx, log } = testContext(db, api.fetchFn);
    expect(await syncWikifolios(ctx, { credentials, now: new Date() })).toMatchObject({ ok: false });
    expect(db.portfolio(id)!.cashEur).toBe(42);
    expect(log.join("\n")).toContain("Basiswährung USD");
    expect(api.calls.at(-1)).toBe("DELETE /v1/sessions");
  });

  it("läuft als eigener Lauf und ohne Schlüssel in der Umgebung als übersprungen", async () => {
    const { db } = setup();
    const { ctx } = testContext(db, fakeWikifolio(answer([])).fetchFn);
    const saved = { ...process.env };
    delete process.env.WIKIFOLIO_CLIENT_API_KEY;
    delete process.env.WIKIFOLIO_USER_API_KEY;
    try {
      expect(await runJob(ctx, "wikifolio", {})).toEqual({ summary: "wikifolio übersprungen, Schlüssel fehlen", ok: true });
    } finally {
      process.env = saved;
    }
  });
});

describe("Bestandsquelle wechseln", () => {
  it("vergisst Abgleich, nicht zugeordnete Positionen und Anlageuniversum", async () => {
    const { db, id } = setup();
    const api = fakeWikifolio(answer([{ underlying: ETF, quantity: 1, averagePurchasePrice: 1 }]));
    const { ctx } = testContext(db, api.fetchFn);
    await syncWikifolios(ctx, { credentials, now: new Date() });
    db.setWikifolio(id, null);
    expect(db.portfolio(id)).toMatchObject({ wikifolio: null, syncedAt: null });
    expect(db.unmatchedPositions(id)).toEqual([]);
    expect(db.tradable(id)).toBeNull();
  });

  it("sieht vor dem Bestand nach, was aus den aufgegebenen Orders wurde, und lässt sich von einer nicht aufhalten", async () => {
    const { db, id } = setup();
    const order = (stockId: string, brokerOrderId: string) =>
      db.addOrder(id, {
        stockId,
        at: "2026-12-30T08:00:00Z",
        action: "kaufen",
        status: "aufgegeben",
        proposedEur: 1000,
        shares: 30,
        priceEur: null,
        feeEur: null,
        note: "",
        metric: null,
        rank: null,
        strategy: "s",
        strategyVersion: "1",
        undo: null,
        limitEur: 30,
        validUntil: "2027-01-04",
        brokerOrderId,
      });
    order("IMB.LSE", "o-1");
    order("BATS.LSE", "o-2");
    const api = fakeWikifolio(answer([{ underlying: IMB, quantity: 30, averagePurchasePrice: 29.8 }]));
    const fetchFn = (async (input: URL | RequestInfo, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      if (path === "/v1/limitorders/o-1")
        return Response.json({ orderId: "o-1", orderStatus: "Executed", amount: 30, executionPrice: 29.8 });
      return api.fetchFn(input, init);
    }) as typeof fetch;
    const { ctx, log } = testContext(db, fetchFn);
    const result = await syncWikifolios(ctx, { credentials, now: new Date() });
    expect(result.ok).toBe(true);
    expect(db.orders(id).map((e) => `${e.stockId} ${e.status} ${e.priceEur}`)).toEqual([
      "BATS.LSE aufgegeben null",
      "IMB.LSE ausgeführt 29.8",
    ]);
    expect(log.join("\n")).toMatch(/Order kaufen IMB\.LSE: Executed/);
    expect(log.join("\n")).toMatch(/fehlt .*Order kaufen BATS\.LSE: wikifolio limitorders: HTTP 404/);
    expect(db.holdings(id).get("IMB.LSE")).toBe(30);
  });
});
