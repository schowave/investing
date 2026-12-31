import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Database } from "../../../data/db.ts";
import type { Evidence } from "./evidence.ts";

// Attrappe des SDK: liefert die vorbereitete Antwort oder wirft und merkt sich die Anfrage.
const replies: unknown[] = [];
const requests: Record<string, unknown>[] = [];
const keys: unknown[] = [];
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    constructor(options?: { apiKey: string }) {
      keys.push(options?.apiKey);
    }
    beta = {
      messages: {
        stream: (params: Record<string, unknown>) => {
          requests.push(params);
          return {
            finalMessage: async () => {
              const reply = replies.shift();
              if (reply instanceof Error) throw reply;
              return reply;
            },
          };
        },
      },
    };
    models = {
      list: async () => {
        const reply = replies.shift();
        if (reply instanceof Error) throw reply;
        return reply;
      },
    };
  },
}));

const { claudeKeyWorks } = await import("../../../data/claude.ts");
const { connectModels } = await import("../../../data/models.ts");
const { askClaudeJudge } = await import("./claudeJudge.ts");

const questions = { moat: { type: "score" as const, instructions: "Rate the moat.", criteria: ["strong", "average", "weak"] } };
const evidence = { asOf: "2026-12-31", company: { name: "Test" } } as unknown as Evidence;
const answer = {
  probabilities: [0.1, 0.8, 0.1],
  confidence: 0.7,
  reason: "Margen wie die Konkurrenz.",
  evidence: [{ fact: "EBIT margin 12 %", date: "2025", source: "" }],
};
const reply = (data: unknown, stop_reason = "end_turn") => ({
  model: "claude-sonnet-5-6",
  stop_reason,
  content: [
    { type: "thinking", thinking: "" },
    { type: "text", text: JSON.stringify(data) },
  ],
  usage: { input_tokens: 900, output_tokens: 500 },
});

let db: InstanceType<typeof Database>;
beforeEach(() => {
  replies.length = 0;
  requests.length = 0;
  keys.length = 0;
  vi.stubEnv("ANTHROPIC_API_KEY", "k");
  db = new Database(":memory:");
  connectModels(db);
});
afterEach(() => vi.unstubAllEnvs());

describe("askClaudeJudge", () => {
  it("fragt mit einem Schema, das Anthropic annimmt, wertet wie bei Gemini aus und schreibt den Verbrauch mit", async () => {
    replies.push(reply({ moat: answer }));
    const result = await askClaudeJudge(evidence, questions, "claude-sonnet-5-6");
    expect(result).toEqual({
      model: "claude-sonnet-5-6",
      answers: {
        moat: { ...answer, probabilities: { "0": 0.1, "1": 0.8, "2": 0.1 }, evidence: [{ ...answer.evidence[0], source: null }] },
      },
      usage: { inputTokens: 900, outputTokens: 500 },
    });
    expect(keys).toEqual(["k"]);
    expect(requests[0]).toMatchObject({ model: "claude-sonnet-5-6", fallbacks: "default", output_config: { effort: "low" } });
    // Feste Längen und Felder mit mehreren Typen nimmt Anthropic nicht oder nur begrenzt an.
    const schema = JSON.stringify(requests[0]!.output_config);
    expect(schema).not.toMatch(/minItems|maxItems|"null"/);
    expect(schema).toContain("Exactly 3 numbers");
    expect(db.modelCalls(new Date().toISOString().slice(0, 7))).toMatchObject([
      { purpose: "einstufen", model: "claude-sonnet-5-6", inputTokens: 900, outputTokens: 500, searches: 0 },
    ]);
  });

  it("teilt die neun Faktoren der Finanzwerte auf zwei Anfragen auf, weil Anthropic das Schema sonst ablehnt", async () => {
    const names = ["a", "b", "c", "d", "e", "f", "g", "h", "i"];
    const nine = Object.fromEntries(names.map((name) => [name, questions.moat]));
    const answersFor = (part: string[]) => reply(Object.fromEntries(part.map((name) => [name, answer])));
    replies.push(answersFor(names.slice(0, 6)), answersFor(names.slice(6)));
    const result = await askClaudeJudge(evidence, nine, "claude-haiku-5-5");
    expect(Object.keys(result.answers)).toEqual(names);
    expect(result.usage).toEqual({ inputTokens: 1800, outputTokens: 1000 });
    const asked = requests.map(
      (request) => (request.output_config as { format: { schema: { required: string[] } } }).format.schema.required,
    );
    expect(asked).toEqual([names.slice(0, 6), names.slice(6)]);
  });

  it("schickt Haiku ohne Ersatzmodell, das es dafür nicht gibt", async () => {
    replies.push(reply({ moat: answer }));
    await askClaudeJudge(evidence, questions, "claude-haiku-5-5");
    expect(requests[0]).not.toHaveProperty("fallbacks");
  });

  it("weist unvollständige, abgeschnittene und abgelehnte Antworten zurück und nennt leeres Guthaben beim Namen", async () => {
    const ask = () => askClaudeJudge(evidence, questions, "claude-sonnet-5-6");
    replies.push(reply({ moat: { ...answer, probabilities: [1] } }));
    await expect(ask()).rejects.toThrow("Claude hat die Frage moat nicht vollständig beantwortet.");
    replies.push(reply({}, "max_tokens"));
    await expect(ask()).rejects.toThrow(/abgeschnitten/);
    replies.push(reply({}, "refusal"));
    await expect(ask()).rejects.toThrow(/abgelehnt/);
    replies.push(new Error("400 Your credit balance is too low to access the Anthropic API."));
    await expect(ask()).rejects.toThrow(/Guthaben bei Anthropic/);
    replies.push(new Error("529 overloaded"));
    await expect(ask()).rejects.toThrow("529");
  });
});

describe("claudeKeyWorks", () => {
  it("lehnt nur ab, was Anthropic ablehnt; eine Störung sperrt das Speichern nicht", async () => {
    replies.push({ data: [] }, Object.assign(new Error("invalid x-api-key"), { status: 401 }), new Error("offline"));
    expect(await claudeKeyWorks("a")).toBe(true);
    expect(await claudeKeyWorks("b")).toBe(false);
    expect(await claudeKeyWorks("c")).toBe(true);
    expect(keys).toEqual(["a", "b", "c"]);
  });
});
