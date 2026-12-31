import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Evidence } from "./evidence.ts";

// Attrappe des SDK: liefert die vorbereitete Antwort und merkt sich die Anfrage.
const replies: unknown[] = [];
const requests: { model: string; contents: { parts: { text: string }[] }[]; config: { responseJsonSchema: unknown } }[] = [];
vi.mock("@google/genai", () => ({
  ThinkingLevel: { LOW: "LOW" },
  GoogleGenAI: class {
    models = {
      generateContent: async (params: (typeof requests)[number]) => {
        requests.push(params);
        return replies.shift();
      },
    };
  },
}));

const { askGeminiJudge, judgePrompt } = await import("./geminiJudge.ts");
const questions = {
  moat: { type: "score" as const, instructions: "Rate the moat.", criteria: ["strong", "average", "weak"] },
};
const evidence = { asOf: "2026-12-20", company: { name: "Test" } } as unknown as Evidence;
const reply = (data: unknown, finishReason = "STOP") => ({
  text: JSON.stringify(data),
  modelVersion: "gemini-3.8-flash",
  usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 200, thoughtsTokenCount: 300 },
  candidates: [{ finishReason }],
});
const answer = {
  probabilities: [0.1, 0.8, 0.1],
  confidence: 0.7,
  reason: "Margen wie die Konkurrenz.",
  evidence: [{ fact: "EBIT margin 12 % for ten years", date: "2025", source: "fiscal years" }],
};

beforeEach(() => {
  replies.length = 0;
  requests.length = 0;
  vi.stubEnv("GEMINI_API_KEY", "k");
  vi.stubEnv("GEMINI_MODEL", "");
});
afterEach(() => vi.unstubAllEnvs());

describe("askGeminiJudge", () => {
  it("fragt mit nummerierten Stufen und Schema und liefert Wahrscheinlichkeiten je Stufe mit Begründung", async () => {
    replies.push(reply({ moat: answer }));
    const result = await askGeminiJudge(evidence, questions);
    expect(result).toEqual({
      model: "gemini-3.8-flash",
      answers: { moat: { ...answer, probabilities: { "0": 0.1, "1": 0.8, "2": 0.1 } } },
      usage: { inputTokens: 900, outputTokens: 500 },
    });
    expect(requests[0]!.model).toBe("gemini-3.8-flash");
    expect(requests[0]!.contents[0]!.parts[0]!.text).toContain("0: strong\n1: average\n2: weak");
    expect(requests[0]!.config.responseJsonSchema).toMatchObject({
      required: ["moat"],
      properties: { moat: { properties: { probabilities: { minItems: 3, maxItems: 3 } } } },
    });
  });

  it("weist unvollständige, abgeschnittene und kaputte Antworten zurück", async () => {
    replies.push(reply({ moat: { ...answer, probabilities: [1] } }));
    await expect(askGeminiJudge(evidence, questions)).rejects.toThrow(/nicht vollständig/);
    replies.push(reply({}, "MAX_TOKENS"));
    await expect(askGeminiJudge(evidence, questions)).rejects.toThrow(/abgeschnitten/);
    replies.push({ text: "kein JSON", candidates: [{ finishReason: "STOP" }] });
    await expect(askGeminiJudge(evidence, questions)).rejects.toThrow(/kein JSON \(STOP\)/);
  });

  it("braucht einen Schlüssel", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    await expect(askGeminiJudge(evidence, questions)).rejects.toThrow(/Schlüssel für Gemini fehlt/);
  });

  it("hängt die Evidence als JSON an", () => {
    expect(judgePrompt(evidence, questions)).toMatch(/# State\n\n\{"asOf":"2026-12-20"/);
  });
});
