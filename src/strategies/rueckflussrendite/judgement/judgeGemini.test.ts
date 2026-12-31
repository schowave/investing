import { afterEach, describe, expect, it, vi } from "vitest";
import type { NewStock } from "../../../data/db.ts";
import { Database, sourceOfNote } from "../../../data/db.ts";
import { assess } from "../valuation/run.ts";
import { JUDGED_FACTORS, judgeName } from "./factors.ts";
import type { ReasonedJudgeResult } from "./geminiJudge.ts";

const askGeminiJudge = vi.fn<() => Promise<ReasonedJudgeResult>>();
vi.mock("./geminiJudge.ts", () => ({ askGeminiJudge: (...args: unknown[]) => askGeminiJudge(...(args as [])) }));
const { chosenJudgeName, judgeAvailable, judgeKeyName, judgeStock } = await import("./judge.ts");

const stock: NewStock = {
  id: "GEM.US",
  name: "Gemini Test",
  sector: "Technology",
  region: "Nordamerika",
  country: "US",
  reportingCurrency: "USD",
  priceCurrency: "USD",
  priceDivisor: 1,
  foundedYear: 1990,
  isFinancial: false,
  watched: true,
};

/** Antwort mit der ersten Stufe je Faktor, mit Begründung und einem Beleg. */
function answer(): ReasonedJudgeResult {
  const answers = Object.fromEntries(
    JUDGED_FACTORS.map((factor) => [
      factor,
      {
        probabilities: { "0": 0, "1": 1 },
        confidence: 0.9,
        reason: `Begründung ${factor}`,
        evidence: [{ fact: `Beleg ${factor}`, date: "2026-12-01", source: "research" }],
      },
    ]),
  );
  return { model: "gemini-3.8-flash", answers, usage: { inputTokens: 1, outputTokens: 1 } };
}

describe("Gemini als Einstufer", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    askGeminiJudge.mockReset();
  });

  it("ist gewählt, wenn GEMINI_API_KEY gesetzt ist; JUDGE_LLM legt den Einstufer fest", () => {
    vi.stubEnv("JUDGE_LLM", "");
    vi.stubEnv("GEMINI_API_KEY", "test");
    expect(chosenJudgeName()).toBe("Gemini");
    expect(judgeAvailable()).toBe(true);
    expect(judgeKeyName()).toBe("Der Schlüssel für Gemini");
    vi.stubEnv("JUDGE_LLM", "Jev");
    vi.stubEnv("TYPESAFE_API_KEY", "");
    expect(chosenJudgeName()).toBe("Jev");
    expect(judgeAvailable()).toBe(false);
    expect(judgeKeyName()).toBe("Der Schlüssel für Jev");
    vi.stubEnv("JUDGE_LLM", "");
    vi.stubEnv("GEMINI_API_KEY", "");
    expect(chosenJudgeName()).toBe("Jev");
  });

  it("erkennt den Einstufer am gespeicherten Modell", () => {
    expect(judgeName("gemini-3.8-flash")).toBe("Gemini");
    expect(judgeName("claude-sonnet-5-6")).toBe("Claude");
    expect(judgeName("jev-latest")).toBe("Jev");
  });

  it("speichert Vorschläge mit Begründung und Belegen; ein übernommener Vorschlag trägt die Notiz von Gemini", async () => {
    vi.stubEnv("JUDGE_LLM", "gemini");
    askGeminiJudge.mockResolvedValue(answer());
    const db = new Database(":memory:");
    db.addStockIfMissing(stock);

    const judgement = await judgeStock(db, stock, "2026-12-20", { research: false });

    expect(askGeminiJudge).toHaveBeenCalledOnce();
    expect(judgement.judgeModel).toBe("gemini-3.8-flash");
    expect(db.judgement(stock.id)?.proposals.forecast).toMatchObject({
      value: 0.1,
      confidence: 0.9,
      reason: "Begründung forecast",
      evidence: [{ fact: "Beleg forecast", date: "2026-12-01", source: "research" }],
    });

    // Der Verbrauch geht in die Kostenschätzung; ohne Recherche nur der Aufruf des Einstufers.
    expect(db.judgementUsages("research", "gemini", 5)).toEqual([]);
    expect(db.judgementUsages("judge", "gemini-3.8-flash", 5)).toEqual([
      { judgeModel: "gemini-3.8-flash", researchModel: null, usage: { judge: { inputTokens: 1, outputTokens: 1 }, research: null } },
    ]);

    assess(db, stock, [{ key: "risk.forecast", value: 0.1 }], "2026-12-20");
    const note = db.manualInputs(stock.id).find((input) => input.key === "risk.forecast")!.note;
    expect(note).toMatch(/^Gemini-Vorschlag vom \d{4}-\d{2}-\d{2} übernommen$/);
    expect(sourceOfNote(note)).toBe("gemini");
  });
});
