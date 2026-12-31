import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Database, type StoredJudgement } from "../data/db.ts";
import { LEVELS_VERSION } from "../strategies/rueckflussrendite/judgement/factors.ts";
import { stock } from "../test/fixtures.ts";
import type { JobContext } from "./context.ts";

const judgeStock = vi.fn();
vi.mock("../strategies/rueckflussrendite/judgement/judge.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../strategies/rueckflussrendite/judgement/judge.ts")>()),
  judgeStock: (...args: unknown[]) => judgeStock(...args),
}));
const { judgeBlocker, judgeEstimates, judgeStates, judgeStocks, withoutProposals } = await import("./judge.ts");
const { runJob } = await import("./registry.ts");

const judgement = (researchedAt: string | null): StoredJudgement => ({
  createdAt: "2026-12-20T10:00:00Z",
  judgeModel: "gemini-3.8-flash",
  researchModel: researchedAt ? "gemini-helium" : null,
  research: researchedAt ? "1. Industry\nslow" : null,
  researchedAt,
  sources: [],
  proposals: { sector: { value: 0.015, confidence: 0.9, probabilities: {} } },
  levelsVersion: LEVELS_VERSION,
});

function context(db: Database, stopAfter = Number.POSITIVE_INFINITY) {
  const lines: string[] = [];
  let calls = 0;
  const ctx: JobContext = {
    db,
    token: null,
    log: (line) => lines.push(line),
    progress: () => {},
    shouldStop: () => calls++ >= stopAfter,
    fetchFn: fetch,
    today: "2026-12-20",
  };
  return { ctx, lines };
}

function database(...ids: string[]) {
  const db = new Database(":memory:");
  for (const id of ids) db.addStockIfMissing({ ...stock, id });
  return db;
}

beforeEach(() => {
  vi.stubEnv("JUDGE_LLM", "gemini");
  vi.stubEnv("RESEARCH_LLM", "gemini");
  vi.stubEnv("GEMINI_API_KEY", "test");
  judgeStock.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe("Lauf „Einstufen“", () => {
  it("stuft jeden Titel ein, mit oder ohne Recherche, und meldet wiederverwendete Recherchen", async () => {
    const db = database("A.US", "B.US");
    judgeStock.mockImplementation(async (_db, s: { id: string }) => judgement(s.id === "A.US" ? "2026-12-01" : "2026-12-20"));
    const { ctx, lines } = context(db);
    const result = await judgeStocks(ctx, { ids: ["A.US", "B.US"], research: true });
    expect(result).toEqual({ summary: "2 von 2 Titeln eingestuft; Vorschläge gelten erst nach dem Speichern", ok: true });
    expect(judgeStock.mock.calls.map((call) => [call[1].id, call[2], call[3]])).toEqual(
      expect.arrayContaining([
        ["A.US", "2026-12-20", { research: true, freshResearch: false }],
        ["B.US", "2026-12-20", { research: true, freshResearch: false }],
      ]),
    );
    expect(lines[0]).toBe("2 Titel, Einstufer Gemini, mit Recherche im Netz");
    expect(lines.find((line) => line.includes("A.US"))).toContain("sector 1,5 % (Recherche vom 2026-12-01)");
    expect(lines.find((line) => line.includes("B.US"))).not.toContain("Recherche vom");
  });

  it("recherchiert auf Wunsch neu, statt eine junge Recherche wiederzuverwenden (Aktienseite)", async () => {
    const db = database("A.US");
    judgeStock.mockResolvedValue(judgement("2026-12-20"));
    await judgeStocks(context(db).ctx, { ids: ["A.US"], research: true, fresh: true });
    expect(judgeStock.mock.calls.at(-1)?.[3]).toEqual({ research: true, freshResearch: true });
  });

  it("zählt unbekannte und gescheiterte Titel und hört auf Abbruch", async () => {
    const db = database("A.US");
    judgeStock.mockRejectedValue(new Error("Gemini: HTTP 429"));
    const { ctx, lines } = context(db);
    const result = await judgeStocks(ctx, { ids: ["A.US", "X.US"], research: false });
    expect(result).toMatchObject({ ok: false, summary: expect.stringContaining("0 von 2 Titeln eingestuft, 2 fehlgeschlagen") });
    expect(lines.join("\n")).toContain("unbekannter Titel");
    expect(lines.join("\n")).toContain("Gemini: HTTP 429");

    judgeStock.mockResolvedValue(judgement(null));
    const stopping = context(database("A.US", "B.US", "C.US"), 1);
    const stopped = await judgeStocks(stopping.ctx, { ids: ["A.US", "B.US", "C.US"], research: false });
    expect(stopped.summary).toContain("abgebrochen");
    expect(judgeStock.mock.calls.length).toBeLessThan(3);
  });

  it("startet nicht ohne Schlüssel und nennt ihn", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    expect(judgeBlocker(false)).toBe("Der Schlüssel für Gemini fehlt; ohne ihn kann Gemini nicht einstufen.");
    await expect(judgeStocks(context(database()).ctx, { ids: ["A.US"], research: false })).rejects.toThrow("Schlüssel für Gemini fehlt");
    vi.stubEnv("GEMINI_API_KEY", "test");
    vi.stubEnv("RESEARCH_LLM", "claude");
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("ANTHROPIC_CONFIG_DIR", "/gibt/es/nicht");
    expect(judgeBlocker(true)).toContain("fehlt für die Recherche");
    expect(judgeBlocker(false)).toBeNull();
  });

  it("wählt für „alle offenen“ nur Titel ohne Vorschläge nach den heutigen Stufen", () => {
    const db = database("A.US", "B.US", "C.US");
    db.saveJudgement("A.US", judgement(null));
    db.saveJudgement("B.US", { ...judgement(null), levelsVersion: LEVELS_VERSION - 1 });
    expect(withoutProposals(db, ["A.US", "B.US", "C.US"])).toEqual(["B.US", "C.US"]);
    expect(withoutProposals(db, [])).toEqual([]);
  });

  it("prüft die Parameter in der Warteschlange", async () => {
    const db = database("A.US");
    judgeStock.mockResolvedValue(judgement(null));
    await expect(runJob(context(db).ctx, "judge", { ids: [], research: true })).rejects.toThrow("mindestens einen Titel");
    await expect(runJob(context(db).ctx, "judge", { ids: ["A.US"], research: false })).resolves.toMatchObject({ ok: true });
  });

  it("schätzt die Kosten aus gemessenen Einstufungen und meldet nach dem Lauf, was er kostete", async () => {
    const db = database("A.US", "B.US", "C.US");
    const measured = (researchedAt: string | null): StoredJudgement => ({
      ...judgement(researchedAt),
      usage: {
        judge: { inputTokens: 40_000, outputTokens: 2_000 },
        research: researchedAt ? { inputTokens: 100_000, outputTokens: 4_000, searches: 5 } : null,
      },
    });
    expect(judgeEstimates(db, ["A.US"], "2026-12-20").withResearch).toMatchObject({ total: null, perTitle: { samples: 0 } });

    db.saveJudgement("A.US", measured("2026-12-20"));
    const estimate = judgeEstimates(db, ["A.US", "B.US", "C.US"], "2026-12-20").withResearch;
    // A hat eine junge Recherche, B und C bräuchten eine neue.
    expect(estimate.researching).toBe(2);
    // Suchen kosten nichts, solange die Freimenge reicht.
    expect(estimate.total).toBeCloseTo(3 * 0.0375 + 2 * 0.18, 9);
    expect(estimate.priceChange).toBe("2027-01-01");
    expect(judgeEstimates(db, ["B.US"], "2026-12-20").withoutResearch).toMatchObject({ researching: 0 });

    judgeStock.mockResolvedValue(measured("2026-12-20"));
    const result = await judgeStocks(context(db).ctx, { ids: ["B.US"], research: true });
    expect(result.summary).toBe("1 von 1 Titeln eingestuft, etwa 22 Cent laut Listenpreis; Vorschläge gelten erst nach dem Speichern");
  });

  it("nimmt je Teil die jüngsten Messungen des Modells, auch wenn neuere Läufe ohne Recherche dazwischen liegen", () => {
    const ids = Array.from({ length: 22 }, (_, i) => `S${i}.US`);
    const db = database(...ids);
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-01T10:00:00Z"));
      db.saveJudgement(ids[0]!, {
        ...judgement("2026-12-01"),
        createdAt: new Date().toISOString(),
        usage: { judge: null, research: { inputTokens: 100_000, outputTokens: 4_000, searches: 5 } },
      });
      for (const [i, id] of ids.slice(1).entries()) {
        vi.setSystemTime(new Date(Date.UTC(2026, 11, 2 + i)));
        db.saveJudgement(id, {
          ...judgement(null),
          createdAt: new Date().toISOString(),
          usage: { judge: { inputTokens: 40_000, outputTokens: 2_000 }, research: null },
        });
      }
    } finally {
      vi.useRealTimers();
    }
    const { perTitle } = judgeEstimates(db, [], "2026-12-20").withResearch;
    expect(perTitle.research).not.toBeNull();
    expect(perTitle.judge).toBeCloseTo(0.0375, 9);
  });

  it("zählt eine wiederverwendete Recherche nicht als bezahlt und nennt eine unvollständige Summe „mindestens“", async () => {
    const db = database("A.US", "B.US");
    const reused: StoredJudgement = {
      ...judgement("2026-12-01"),
      usage: { judge: { inputTokens: 40_000, outputTokens: 2_000 }, research: { inputTokens: 100_000, outputTokens: 4_000, searches: 5 } },
    };
    judgeStock.mockResolvedValueOnce(reused).mockRejectedValueOnce(new Error("kaputt"));
    const result = await judgeStocks(context(db).ctx, { ids: ["A.US", "B.US"], research: true });
    expect(result.summary).toBe(
      "1 von 2 Titeln eingestuft, 1 fehlgeschlagen, mindestens 3,8 Cent laut Listenpreis; Vorschläge gelten erst nach dem Speichern",
    );
  });

  it("zeigt am Namen, was der Einstufer tut: in einem Lauf ein Spinner, danach der neue Vorschlag bis zum Speichern", () => {
    const db = database("A.US", "B.US", "C.US", "D.US", "E.US", "F.US");
    db.saveJudgement("B.US", { ...judgement(null), createdAt: "2026-12-01T10:00:00Z" });
    db.saveJudgement("C.US", { ...judgement(null), createdAt: "2026-12-01T10:00:00Z" });
    db.markAssessed("C.US", "2026-12-02");
    db.saveJudgement("D.US", { ...judgement(null), createdAt: "2026-12-01T10:00:00Z", levelsVersion: LEVELS_VERSION - 1 });
    // F stammt von vor der Tabelle der Bewertungen: Es gilt der jüngste Tag seiner Werte von Hand.
    db.saveJudgement("F.US", { ...judgement(null), createdAt: "2026-12-01T10:00:00Z" });
    db.setManualInput("F.US", "risk.forecast", 0.1);
    db.enqueueJob("judge", { ids: ["A.US", "B.US", "E.US"], research: true });
    // E ist im Lauf schon dran gewesen: sein Vorschlag ist jünger als der Lauf.
    db.saveJudgement("E.US", { ...judgement(null), createdAt: new Date(Date.now() + 1000).toISOString() });

    const states = judgeStates(db, ["A.US", "B.US", "C.US", "D.US", "E.US", "F.US"]);
    expect(Object.fromEntries(states)).toEqual({ "A.US": "läuft", "B.US": "läuft", "E.US": "neu" });
    expect(judgeStates(db, ["C.US"]).size).toBe(0);
  });
});
