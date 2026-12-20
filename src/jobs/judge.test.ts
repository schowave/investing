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
const { judgeBlocker, judgeEstimate, judgeStocks, withoutProposals } = await import("./judge.ts");
const { runJob } = await import("./registry.ts");

const judgement = (researchedAt: string | null): StoredJudgement => ({
  createdAt: "2026-12-20T10:00:00Z",
  judgeModel: "gemini-3.8-flash",
  researchModel: researchedAt ? "gemini-3.8-flash" : null,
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
        ["A.US", "2026-12-20", { research: true }],
        ["B.US", "2026-12-20", { research: true }],
      ]),
    );
    expect(lines[0]).toBe("2 Titel, Einstufer Gemini, mit Recherche im Netz");
    expect(lines.find((line) => line.includes("A.US"))).toContain("sector 1.5 % (Recherche vom 2026-12-01)");
    expect(lines.find((line) => line.includes("B.US"))).not.toContain("Recherche vom");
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
    expect(judgeBlocker(false)).toBe("GEMINI_API_KEY fehlt; ohne ihn kann Gemini nicht einstufen.");
    await expect(judgeStocks(context(database()).ctx, { ids: ["A.US"], research: false })).rejects.toThrow("GEMINI_API_KEY fehlt");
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
    expect(judgeEstimate(db, ["A.US"], true, "2026-12-20")).toMatchObject({ total: null, perTitle: { samples: 0 } });

    db.saveJudgement("A.US", measured("2026-12-20"));
    const estimate = judgeEstimate(db, ["A.US", "B.US", "C.US"], true, "2026-12-20");
    // A hat eine junge Recherche, B und C bräuchten eine neue.
    expect(estimate.researching).toBe(2);
    expect(estimate.total).toBeCloseTo(3 * 0.0375 + 2 * 0.16, 9);
    expect(estimate.priceChange).toBe("2027-01-01");
    expect(judgeEstimate(db, ["B.US"], false, "2026-12-20")).toMatchObject({ researching: 0 });

    judgeStock.mockResolvedValue(measured("2026-12-20"));
    const result = await judgeStocks(context(db).ctx, { ids: ["B.US"], research: true });
    expect(result.summary).toBe("1 von 1 Titeln eingestuft, etwa 20 Cent laut Listenpreis; Vorschläge gelten erst nach dem Speichern");
  });
});
