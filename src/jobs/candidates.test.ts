import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Database, type StoredJudgement } from "../data/db.ts";
import { FINANCIAL_FACTORS, JUDGED_FACTORS, judgedFactorsOf, LEVELS_VERSION } from "../strategies/rueckflussrendite/judgement/factors.ts";
import { recomputeAll } from "../sync/recompute.ts";
import { confirmAll, steadyYears, stock } from "../test/fixtures.ts";
import { awaitingJudgement, type CandidateDeps, pickCandidates, prepareCandidates } from "./candidates.ts";
import type { JobContext, JobResult } from "./context.ts";
import { runJob } from "./registry.ts";

const TODAY = "2026-12-20";

/** Einstufung mit demselben Abzug für alle Urteilsfaktoren. */
const judgement = (value: number, createdAt = `${TODAY}T10:00:00Z`, isFinancial = false): StoredJudgement => ({
  createdAt,
  judgeModel: "gemini-3.8-flash",
  researchModel: "gemini-3.8-flash",
  research: "1. Industry\nslow",
  researchedAt: createdAt.slice(0, 10),
  sources: [],
  proposals: Object.fromEntries(judgedFactorsOf(isFinancial).map((factor) => [factor, { value, confidence: 0.9, probabilities: {} }])),
  levelsVersion: LEVELS_VERSION,
});

function context(db: Database, overrides: Partial<JobContext> = {}) {
  const lines: string[] = [];
  const ctx: JobContext = {
    db,
    token: null,
    log: (line) => lines.push(line),
    progress: () => {},
    shouldStop: () => false,
    fetchFn: fetch,
    today: TODAY,
    ...overrides,
  };
  return { ctx, lines };
}

/** Titel im Datenvorrat mit zehn ruhigen Jahren; der Kurs bestimmt die innere Rendite. */
function add(db: Database, id: string, price: number, change: Partial<typeof stock> = {}) {
  db.addStockIfMissing({ ...stock, id, name: id, watched: false, isin: `DE000000${id.slice(0, 4).padEnd(4, "0")}`, ...change });
  db.saveFundamentals(id, steadyYears(), "eodhd");
  db.saveManualPrice(id, TODAY, price);
}

function setup() {
  const db = new Database(":memory:");
  const user = db.signIn("verwalter@example.org", true).id;
  add(db, "GUT1.DE", 40);
  add(db, "GUT2.DE", 50);
  add(db, "GUT3.DE", 60);
  add(db, "OHNE.DE", 35, { isin: undefined });
  add(db, "ZWEI.F", 41, { isin: "DE000000GUT1" });
  add(db, "TEUER.DE", 400);
  const id = db.createPortfolio("Depot", "fokussiert", "hand", {}, undefined, undefined, undefined, user);
  db.setCash(id, 100_000);
  recomputeAll(db, TODAY);
  return { db, id, user, portfolio: () => db.portfolio(id)! };
}

/** Einstufer, der je Titel einen Abzug vergibt (Vorgabe 2 %) und mitschreibt, wen er gefragt hat. */
function deps(db: Database, values: Record<string, number> = {}) {
  const judged: string[] = [];
  const refreshed: string[] = [];
  const result: CandidateDeps & { judged: string[]; refreshed: string[] } = {
    judged,
    refreshed,
    judge: async (_db, s) => {
      judged.push(s.id);
      const stored = judgement(values[s.id] ?? 0.02, undefined, s.isFinancial);
      db.saveJudgement(s.id, stored);
      return stored;
    },
    refresh: async (_ctx, stockId): Promise<JobResult> => {
      refreshed.push(stockId);
      return { summary: "aktualisiert", ok: true };
    },
    isin: async () => null,
  };
  return result;
}

beforeEach(() => {
  vi.stubEnv("JUDGE_LLM", "gemini");
  vi.stubEnv("RESEARCH_LLM", "gemini");
  vi.stubEnv("GEMINI_API_KEY", "test");
});
afterEach(() => vi.unstubAllEnvs());

const ids = (stocks: readonly { id: string }[]) => stocks.map((s) => s.id);

describe("Kandidaten vorbereiten: Auswahl (Spezifikation 6.7)", () => {
  it("nimmt die renditestärksten Titel außerhalb der Watchlist und nennt, warum andere ausfallen", () => {
    const { db, portfolio } = setup();
    const pick = pickCandidates(db, portfolio(), TODAY, 5);
    expect(ids(pick.picked)).toEqual(["GUT1.DE", "GUT2.DE", "GUT3.DE"]);
    expect(pick.threshold).toBeCloseTo(0.03, 9);
    expect(pick.skipped).toEqual([
      { id: "OHNE.DE", why: "ohne ISIN" },
      { id: "ZWEI.F", why: "andere Notierung desselben Unternehmens ist schon dabei" },
    ]);
    expect(ids(pickCandidates(db, portfolio(), TODAY, 1).picked)).toEqual(["GUT1.DE"]);
  });

  it("lässt bei einem Wikifolio nur Titel aus dessen Anlageuniversum zu", () => {
    const { db, id, portfolio } = setup();
    db.setWikifolio(id, "WF000001");
    db.setTradable(id, ["DE000000GUT2", "DE000000TEUE"], `${TODAY}T01:00:00Z`);
    const pick = pickCandidates(db, portfolio(), TODAY, 5);
    expect(ids(pick.picked)).toEqual(["GUT2.DE"]);
    expect(pick.skipped).toContainEqual({ id: "GUT1.DE", why: "nicht im Anlageuniversum des Wikifolios" });
  });

  it("verlangt bei vollem Zielportfolio mehr als dessen schwächster Titel bringt", async () => {
    const { db, id, portfolio, user } = setup();
    // Zehn bewertete Titel mit je 10 % füllen das Ziel; der schwächste bringt mehr als GUT2 und GUT3.
    for (let i = 0; i < 12; i++) {
      const stockId = `VOLL${i}.DE`;
      add(db, stockId, 42, { isin: `DE00000VOLL${i % 10}`.slice(0, 11) + String(i).padStart(1, "0"), watched: false });
      db.saveJudgement(stockId, judgement(0));
      db.setWatched(portfolio().strategy, stockId, true, user);
    }
    confirmAll(db, TODAY);
    await prepareCandidates(context(db).ctx, { portfolioId: id, count: 0, research: true }, deps(db));
    const pick = pickCandidates(db, portfolio(), TODAY, 5);
    expect(pick.threshold).toBeGreaterThan(0.07);
    expect(ids(pick.picked)).toEqual(["GUT1.DE"]);
  });
});

describe("Kandidaten vorbereiten: Finanzwerte (Strategie 6.4)", () => {
  it("stuft bei einem Finanzwert auch Finanzierung, Kapitalrendite und Marge ein und speichert sie", async () => {
    const { db, id, portfolio } = setup();
    add(db, "BANK.DE", 30, { isFinancial: true });
    recomputeAll(db, TODAY);
    // Vor dem Urteil sind die drei Faktoren offen; der Einstufer füllt sie, niemand muss sie von Hand setzen.
    expect(ids(pickCandidates(db, portfolio(), TODAY, 1).picked)).toEqual(["BANK.DE"]);
    const tools = deps(db);
    const result = await prepareCandidates(context(db).ctx, { portfolioId: id, count: 1, research: true }, tools);
    expect(tools.judged).toEqual(["BANK.DE"]);
    expect(result.summary).toBe("1 Titel eingestuft und gespeichert, 1 auf die Watchlist genommen (BANK.DE)");
    const keys = db.manualInputs("BANK.DE").map((input) => input.key);
    expect(keys).toHaveLength(JUDGED_FACTORS.length + FINANCIAL_FACTORS.length);
    expect(keys).toEqual(expect.arrayContaining(["risk.financing", "risk.returnOnCapital", "risk.ebitMargin"]));
    expect(db.assessedOn("BANK.DE")).toBe(TODAY);
  });

  it("zählt eine Einstufung von vor den Stufen für Finanzwerte nicht als frisch", () => {
    const { db, portfolio } = setup();
    add(db, "BANK.DE", 30, { isFinancial: true });
    recomputeAll(db, TODAY);
    // Sechs Faktoren, wie vor dem 30.12.2026: Der Titel wird neu eingestuft statt 30 Tage zu ruhen.
    db.saveJudgement("BANK.DE", judgement(0.02));
    expect(ids(pickCandidates(db, portfolio(), TODAY, 1).picked)).toEqual(["BANK.DE"]);
    db.saveJudgement("BANK.DE", judgement(0.02, undefined, true));
    const pick = pickCandidates(db, portfolio(), TODAY, 1);
    expect(ids(pick.picked)).toEqual(["GUT1.DE"]);
    expect(pick.skipped).toContainEqual({ id: "BANK.DE", why: `am ${TODAY} eingestuft und nicht aufgenommen` });
  });
});

describe("Kandidaten vorbereiten: Lauf (Spezifikation 6.7)", () => {
  it("stuft ein, speichert die Bewertung und nimmt auf die Watchlist, was danach Kandidat ist", async () => {
    const { db, id, user, portfolio } = setup();
    // GUT2 bekommt je Faktor 25 % Abzug und ist damit ausgeschlossen.
    const tools = deps(db, { "GUT2.DE": 0.25 });
    const { ctx, lines } = context(db);
    const result = await prepareCandidates(ctx, { portfolioId: id, count: 5, research: true }, tools);
    expect(result).toEqual({
      summary:
        "3 Titel eingestuft und gespeichert, 2 auf die Watchlist genommen (GUT1.DE, GUT3.DE), 1 nach Auffrischen oder Urteil kein Kandidat",
      ok: true,
    });
    expect(tools.judged).toEqual(["GUT1.DE", "GUT2.DE", "GUT3.DE"]);
    // Ohne Token beim Anbieter wird nichts aufgefrischt.
    expect(tools.refreshed).toEqual([]);
    expect([...db.watchlistIds(portfolio().strategy, user)].sort()).toEqual(["GUT1.DE", "GUT3.DE"]);
    expect(db.manualInputs("GUT1.DE").map((input) => `${input.key} ${input.value} ${input.note}`)).toContain(
      `risk.forecast 0.02 Gemini-Vorschlag vom ${TODAY} übernommen`,
    );
    expect(db.manualInputs("GUT1.DE")).toHaveLength(JUDGED_FACTORS.length);
    // Auch der abgelehnte Titel behält seine Bewertung: Sie erklärt, warum er fehlt, und kostet kein zweites Mal.
    expect(db.manualInputs("GUT2.DE")).toHaveLength(JUDGED_FACTORS.length);
    expect(lines).toContain("3 neue Titel aus dem Datenvorrat über 3,0 % innere Rendite");
    expect(lines.find((line) => line.startsWith("neu    GUT1.DE"))).toMatch(/auf der Watchlist: innere Rendite 8,2 %, Risikowert 11,0 %/);
    expect(lines.find((line) => line.includes("GUT2.DE") && line.startsWith("aus"))).toMatch(/nach dem Urteil kein Kandidat: Risikowert/);

    // Der nächste Lauf fragt den abgelehnten Titel nicht gleich wieder.
    const again = deps(db);
    const second = context(db);
    const next = await prepareCandidates(second.ctx, { portfolioId: id, count: 5, research: true }, again);
    expect(again.judged).toEqual([]);
    expect(next.summary).toBe("0 Titel eingestuft und gespeichert, 0 auf die Watchlist genommen");
    expect(second.lines).toContain(`aus    GUT2.DE        am ${TODAY} eingestuft und nicht aufgenommen`);
  });

  it("frischt mit Token erst die Daten auf und stuft nur ein, was danach noch Kandidat ist", async () => {
    const { db, id } = setup();
    const tools = deps(db);
    tools.refresh = async (_ctx, stockId) => {
      tools.refreshed.push(stockId);
      // Nach dem Auffrischen steht GUT1 viel höher im Kurs; GUT2 lässt sich nicht laden.
      if (stockId === "GUT1.DE") db.saveManualPrice(stockId, TODAY, 400);
      return stockId === "GUT2.DE" ? { summary: "Tageslimit erreicht", ok: false } : { summary: "aktualisiert", ok: true };
    };
    const { ctx, lines } = context(db, { token: "t" });
    const result = await prepareCandidates(ctx, { portfolioId: id, count: 3, research: true }, tools);
    expect(tools.refreshed).toEqual(["GUT1.DE", "GUT2.DE", "GUT3.DE"]);
    expect(tools.judged).toEqual(["GUT3.DE"]);
    expect(result).toEqual({
      summary:
        "1 Titel eingestuft und gespeichert, 1 auf die Watchlist genommen (GUT3.DE), 1 nach Auffrischen oder Urteil kein Kandidat, 1 fehlgeschlagen",
      ok: false,
    });
    expect(lines).toContain("aus    GUT1.DE        nach dem Auffrischen kein Kandidat mehr: innere Rendite 1,8 %");
    expect(lines).toContain("fehlt  GUT2.DE        Daten nicht aufgefrischt: Tageslimit erreicht");
  });

  it("schlägt fehlende ISINs nach, bevor es wählt, und fragt je Titel nur einmal", async () => {
    const { db, id } = setup();
    db.setListing("OHNE.DE", { marketCap: null, providerQuarter: null, lastReport: "2025-12-31" }, TODAY);
    add(db, "NIE.DE", 34, { isin: undefined });
    add(db, "WEG.DE", 33, { isin: undefined });
    recomputeAll(db, TODAY);
    const tools = deps(db);
    const asked: string[] = [];
    tools.isin = async (stockId) => {
      asked.push(stockId);
      if (stockId === "WEG.DE") throw new Error("LEI-Register antwortet mit 503");
      return stockId === "OHNE.DE" ? "DE0000000HNE" : null;
    };
    const { ctx, lines } = context(db, { token: "t" });
    const result = await prepareCandidates(ctx, { portfolioId: id, count: 1, research: true }, tools);
    expect(asked).toEqual(["WEG.DE", "NIE.DE", "OHNE.DE"]);
    expect(db.stock("OHNE.DE")?.isin).toBe("DE0000000HNE");
    expect(tools.judged).toEqual(["OHNE.DE"]);
    expect(result.summary).toContain("(OHNE.DE), 1 mit offenem Datenstand, Prüfung eingestellt");
    expect(lines).toContain("fehlt  WEG.DE         ISIN: LEI-Register antwortet mit 503");
    expect(db.activeJobs().map((job) => [job.kind, job.args])).toEqual([["data-check", { ids: ["OHNE.DE"] }]]);
  });

  it("stuft nichts ein, dessen Daten sich widersprechen", async () => {
    const { db, id, portfolio } = setup();
    const contradict = (stockId: string) => {
      const last = db.fundamentals(stockId).at(-1)!;
      db.saveDataCheck(stockId, "gemini", {
        state: "widersprüchlich",
        checkedAt: `${TODAY}T01:00:00Z`,
        period: String(last.fiscalYear),
        shares: last.shares,
        dividend: last.dividendPerShare,
        note: { problems: ["Aktienzahl 100 statt 600 Mio."] },
      });
    };
    contradict("GUT1.DE");
    contradict("ZWEI.F");
    expect(pickCandidates(db, portfolio(), TODAY, 1)).toMatchObject({
      picked: [{ id: "GUT2.DE" }],
      skipped: expect.arrayContaining([
        { id: "GUT1.DE", why: expect.stringContaining("Daten widersprüchlich: Laut Geschäftsbericht anders") },
      ]),
    });
    // Der Widerspruch kann auch erst beim Auffrischen auffallen.
    const tools = deps(db);
    tools.refresh = async (_ctx, stockId) => {
      contradict(stockId);
      return { summary: "aktualisiert", ok: true };
    };
    const { ctx, lines } = context(db, { token: "t" });
    await prepareCandidates(ctx, { portfolioId: id, count: 1, research: true }, tools);
    expect(tools.judged).toEqual([]);
    expect(lines.find((line) => line.includes("GUT2.DE"))).toContain(
      "nach dem Auffrischen kein Kandidat mehr: Laut Geschäftsbericht anders",
    );
  });

  it("stuft vorher ein, was im Portfolio nur auf das Urteil wartet, und nutzt eine junge Einstufung wieder", async () => {
    const { db, id, user, portfolio } = setup();
    db.setWatched(portfolio().strategy, "GUT3.DE", true, user);
    db.setHolding(id, "TEUER.DE", 10);
    db.saveJudgement("TEUER.DE", judgement(0.01, "2026-12-10T10:00:00Z"));
    expect(ids(awaitingJudgement(db, portfolio(), TODAY)).sort()).toEqual(["GUT3.DE", "TEUER.DE"]);
    const tools = deps(db);
    const { ctx, lines } = context(db);
    const result = await prepareCandidates(ctx, { portfolioId: id, count: 0, research: false }, tools);
    expect(tools.judged).toEqual(["GUT3.DE"]);
    expect(result.summary).toBe("2 Titel eingestuft und gespeichert, 0 auf die Watchlist genommen");
    expect(lines).toContain("ok     TEUER.DE       Gemini vom 2026-12-10, Bewertung gespeichert");
    expect(lines).toContain("0 neue Titel aus dem Datenvorrat über 3,0 % innere Rendite, 2 im Portfolio warten auf das Urteil");
    expect(db.manualInputs("TEUER.DE").find((input) => input.key === "risk.sector")?.value).toBe(0.01);
    expect(awaitingJudgement(db, portfolio(), TODAY)).toEqual([]);
  });

  it("lässt Werte von Hand stehen und meldet einen Einstufer, der scheitert", async () => {
    const { db, id, user, portfolio } = setup();
    db.setWatched(portfolio().strategy, "GUT3.DE", true, user);
    db.setManualInput("GUT3.DE", "risk.forecast", 0.1, "eigene Einschätzung");
    const tools = deps(db);
    await prepareCandidates(context(db).ctx, { portfolioId: id, count: 0, research: true }, tools);
    expect(db.manualInputs("GUT3.DE").find((input) => input.key === "risk.forecast")).toMatchObject({
      value: 0.1,
      note: "eigene Einschätzung",
    });

    tools.judge = async () => {
      throw new Error("Gemini antwortet nicht");
    };
    const { ctx, lines } = context(db);
    const result = await prepareCandidates(ctx, { portfolioId: id, count: 1, research: true }, tools);
    expect(result).toEqual({ summary: "0 Titel eingestuft und gespeichert, 0 auf die Watchlist genommen, 1 fehlgeschlagen", ok: false });
    expect(lines).toContain("fehlt  GUT1.DE        Gemini antwortet nicht");
  });

  it("hört auf, wenn jemand abbricht", async () => {
    const { db, id } = setup();
    const tools = deps(db);
    let asked = 0;
    const { ctx } = context(db, { shouldStop: () => asked++ >= 1 });
    const result = await prepareCandidates(ctx, { portfolioId: id, count: 3, research: true }, tools);
    expect(tools.judged).toEqual(["GUT1.DE"]);
    expect(result.summary).toMatch(/abgebrochen$/);
  });

  it("startet nur, wo es etwas einzustufen gibt", async () => {
    const { db, id, user } = setup();
    const run = (portfolioId: number) => prepareCandidates(context(db).ctx, { portfolioId, count: 1, research: true }, deps(db));
    await expect(run(99)).rejects.toThrow("gibt es nicht");
    const other = db.createPortfolio("Dividende", "top10", "hand", {}, "dividendenrendite", undefined, undefined, user);
    await expect(run(other)).rejects.toThrow("kennt keine Urteile");
    db.setWikifolio(id, "WF000001");
    await expect(run(id)).rejects.toThrow("Anlageuniversum des Wikifolios ist noch nicht geladen");
    db.setTradable(id, [], `${TODAY}T01:00:00Z`);
    db.setSelection(id, "bestand");
    await expect(run(id)).rejects.toThrow("folgt nur seinem Bestand");
    db.setSelection(id, "watchlist");
    vi.stubEnv("GEMINI_API_KEY", "");
    await expect(run(id)).rejects.toThrow("Schlüssel für Gemini fehlt");
  });

  it("läuft als Lauf der Warteschlange und prüft die Zahl der Titel", async () => {
    const { db, id } = setup();
    await expect(runJob(context(db).ctx, "candidates", { portfolioId: id, count: 11 })).rejects.toThrow("Höchstens 10 neue Titel");
    vi.stubEnv("GEMINI_API_KEY", "");
    await expect(runJob(context(db).ctx, "candidates", { portfolioId: id, count: 1 })).rejects.toThrow("Schlüssel für Gemini fehlt");
  });
});
