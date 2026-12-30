import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Database } from "../data/db.ts";
import { runNextJob } from "../jobs/worker.ts";
import { fakeEodhd, status } from "../test/eodhd.ts";
import { confirmAll, steadyYears, stock } from "../test/fixtures.ts";
import { APP_URL_SETTING, alarmAfterSync, alarmIfOverdue, sendDigests, setDigestTopic, syncFailure } from "./nightly.ts";

const NOW = new Date("2026-12-29T00:40:00Z");
const TODAY = "2026-12-29";
const later = (days: number) => new Date(NOW.getTime() + days * 86_400_000);

let db: Database;
let sent: { topic: string; title: string; message: string; click?: string }[];
let reachable: boolean;
const ntfy: typeof fetch = async (_url, init) => {
  if (!reachable) return new Response("", { status: 503 });
  sent.push(JSON.parse(String(init?.body)));
  return new Response("{}");
};

beforeEach(() => {
  db = new Database(":memory:");
  sent = [];
  reachable = true;
  vi.stubEnv("NTFY_TOPIC", "verwalter-thema");
});
afterEach(() => vi.unstubAllEnvs());

const report = { fxError: null, pricesLoaded: 100, pricesCurrent: 0, priceErrors: [], pricesDeferred: [] };
const missing = (count: number) => Array.from({ length: count }, (_, i) => ({ id: `${i}.US`, error: "HTTP 500" }));

describe("Warnung an den Verwalter", () => {
  it("unterscheidet einen gescheiterten Abgleich von einzelnen Lücken", () => {
    expect(syncFailure(report)).toBeNull();
    expect(syncFailure({ ...report, priceErrors: missing(5) })).toBeNull();
    expect(syncFailure({ ...report, priceErrors: missing(50) })).toMatch(/viele Kurse/);
    // Der Datenvorrat verdeckt keine Lücken bei den Titeln, auf die es ankommt.
    expect(syncFailure({ ...report, pricesLoaded: 3000, pricesTracked: 184, priceErrors: missing(150) })).toMatch(/viele Kurse/);
    expect(syncFailure({ ...report, fxError: "HTTP 500" })).toMatch(/Wechselkurse/);
    expect(syncFailure(null)).toMatch(/abgebrochen/);
  });

  it("warnt höchstens einmal am Tag und versucht es wieder, wenn die Nachricht nicht ankam", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    db.setSetting(APP_URL_SETTING, "https://investing.example.org");
    reachable = false;
    expect(await alarmAfterSync(db, null, NOW, ntfy)).toBe(false);
    reachable = true;
    expect(await alarmAfterSync(db, null, NOW, ntfy)).toBe(true);
    expect(await alarmAfterSync(db, null, NOW, ntfy)).toBe(false);
    expect(await alarmAfterSync(db, null, later(1), ntfy)).toBe(true);
    expect(sent[0]).toMatchObject({ topic: "verwalter-thema", click: "https://investing.example.org/abgleich" });
    vi.restoreAllMocks();
  });

  it("meldet einen ausgebliebenen Abgleich nach 26 Stunden, nicht bei ausgeschaltetem", async () => {
    expect(await alarmIfOverdue(db, NOW, ntfy)).toBe(true);
    db.saveSyncRun(true, {});
    const finished = Date.parse(db.latestSyncRun()!.finishedAt);
    expect(await alarmIfOverdue(db, new Date(finished + 25 * 3_600_000), ntfy)).toBe(false);
    expect(await alarmIfOverdue(db, new Date(finished + 27 * 3_600_000), ntfy)).toBe(true);
    db.setAutoSync(false);
    expect(await alarmIfOverdue(db, new Date(finished + 90 * 3_600_000), ntfy)).toBe(false);
  });

  it("warnt aus dem Worker, wenn der Abgleich scheitert", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    db.addStockIfMissing(stock);
    db.enqueueJob("sync", {});
    const failing = fakeEodhd({ "*": status(500) });
    const fetchFn: typeof fetch = (url, init) => (String(url) === "https://ntfy.sh" ? ntfy(url, init) : failing(url, init));
    vi.stubEnv("INVESTING_BACKUPS", "/dev/null/geht-nicht");
    await runNextJob(db, { token: "t", fetchFn, now: () => NOW });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.title).toBe("investing: Abgleich");
    vi.restoreAllMocks();
  });
});

describe("Nachricht an einen Nutzer", () => {
  let user: number;
  beforeEach(() => {
    user = db.signIn("anna@example.org", false).id;
    for (const id of ["A.DE", "B.DE"]) {
      db.addStockIfMissing({ ...stock, id, priceCurrency: "EUR", reportingCurrency: "EUR", priceDivisor: 1 });
      db.saveManualPrice(id, TODAY, 50);
      db.saveDividends(id, [{ date: "2026-12-01", value: 2, currency: "EUR", period: "" }]);
    }
    confirmAll(db, TODAY);
    db.setWatched("dividendenrendite", "A.DE", true, user);
    const depot = db.createPortfolio("Depot", "top10", "hand", {}, "dividendenrendite", undefined, undefined, user);
    db.setCash(depot, 50_000);
  });

  it("meldet nur Neues, ohne Namen und Beträge, und nur wer es will", async () => {
    expect(await sendDigests(db, NOW, ntfy)).toBe(0);
    setDigestTopic(db, user, "annas-thema-123", TODAY);
    // Was beim Einschalten offen war, ist bekannt.
    expect(await sendDigests(db, NOW, ntfy)).toBe(0);
    db.setWatched("dividendenrendite", "B.DE", true, user);
    expect(await sendDigests(db, later(1), ntfy)).toBe(1);
    expect(sent).toEqual([{ topic: "annas-thema-123", title: "investing: Neues zu tun", message: "Ein neuer Vorschlag.", tags: ["bell"] }]);
    expect(await sendDigests(db, later(2), ntfy)).toBe(0);
    setDigestTopic(db, user, null, TODAY);
    db.setWatched("dividendenrendite", "B.DE", false, user);
    expect(await sendDigests(db, later(30), ntfy)).toBe(0);
  });

  it("versucht es beim nächsten Abgleich wieder, wenn die Nachricht nicht ankam", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    setDigestTopic(db, user, "annas-thema-123", TODAY);
    db.setWatched("dividendenrendite", "B.DE", true, user);
    reachable = false;
    expect(await sendDigests(db, later(1), ntfy)).toBe(0);
    reachable = true;
    expect(await sendDigests(db, later(2), ntfy)).toBe(1);
    expect(sent[0]?.message).toBe("Ein neuer Vorschlag.");
    vi.restoreAllMocks();
  });

  it("nennt einen Auftrag erst nach zwei Wochen Pause wieder neu", async () => {
    setDigestTopic(db, user, "annas-thema-123", TODAY);
    db.setWatched("dividendenrendite", "A.DE", false, user);
    expect(await sendDigests(db, later(5), ntfy)).toBe(0);
    db.setWatched("dividendenrendite", "A.DE", true, user);
    expect(await sendDigests(db, later(6), ntfy)).toBe(0);
    db.setWatched("dividendenrendite", "A.DE", false, user);
    await sendDigests(db, later(7), ntfy);
    db.setWatched("dividendenrendite", "A.DE", true, user);
    expect(await sendDigests(db, later(25), ntfy)).toBe(1);
  });

  it("meldet gesperrte Titel erst, wenn der Lauf „Daten nachprüfen“ sie nicht mehr selbst ansieht", async () => {
    setDigestTopic(db, user, "annas-thema-123", TODAY);
    db.setWatched("dividendenrendite", "B.DE", true, user);
    db.deleteDataCheck("B.DE", "hand");
    db.saveFundamentals("B.DE", steadyYears(), "eodhd");
    db.setListing("B.DE", { marketCap: null, providerQuarter: null, lastReport: "2025-12-31" }, TODAY);
    vi.stubEnv("GEMINI_API_KEY", "k");
    expect(await sendDigests(db, later(1), ntfy)).toBe(0);
    const last = db.fundamentals("B.DE").at(-1)!;
    db.saveDataCheck("B.DE", "gemini", {
      state: "offen",
      checkedAt: later(1).toISOString(),
      period: String(last.fiscalYear),
      shares: last.shares,
      dividend: last.dividendPerShare,
      note: { open: ["Dividende fehlt."] },
    });
    expect(await sendDigests(db, later(2), ntfy)).toBe(1);
    expect(sent[0]?.message).toBe("Eine neue Prüfung.");
    vi.unstubAllEnvs();
  });

  it("zählt gekürzte Dividenden gehaltener Titel als Prüfung", async () => {
    setDigestTopic(db, user, "annas-thema-123", TODAY);
    const depot = db.portfolios(user)[0]!.id;
    db.setHolding(depot, "A.DE", 100);
    db.saveDividends("A.DE", [
      { date: "2025-12-20", value: 2, currency: "EUR", period: "" },
      { date: "2026-12-20", value: 1, currency: "EUR", period: "" },
    ]);
    await sendDigests(db, NOW, ntfy);
    expect(sent[0]?.message).toContain("neue Prüfung");
  });
});
