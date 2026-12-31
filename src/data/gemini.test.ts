import { afterEach, describe, expect, it, vi } from "vitest";
import { Database } from "./db.ts";
import { askGemini, type GeminiClient } from "./gemini.ts";
import { connectModels } from "./models.ts";

const params = { model: "gemini-3.8-flash", contents: "Frage" };
const answer = () => ({
  modelVersion: "gemini-3.8-flash",
  usageMetadata: { promptTokenCount: 100, toolUsePromptTokenCount: 20, candidatesTokenCount: 30, thoughtsTokenCount: 5 },
  candidates: [{ groundingMetadata: { webSearchQueries: ["a", "b"] } }],
});

/** Client, der antwortet oder wirft. */
const client = (reply: object | Error) =>
  ({
    models: {
      generateContent: async () => {
        if (reply instanceof Error) throw reply;
        return reply;
      },
    },
  }) as unknown as GeminiClient;

describe("askGemini", () => {
  afterEach(() => vi.restoreAllMocks());

  it("schreibt jeden Aufruf mit Zweck, Verbrauch und Suchen mit", async () => {
    const db = new Database(":memory:");
    connectModels(db);
    await askGemini("recherche", params, client(answer()));
    const month = new Date().toISOString().slice(0, 7);
    expect(db.modelCalls(month)).toMatchObject([
      { purpose: "recherche", model: "gemini-3.8-flash", inputTokens: 120, outputTokens: 35, searches: 2 },
    ]);
    expect(db.modelCalls("2020-01")).toEqual([]);
    // Eine Mitschrift, die scheitert, verdirbt die bezahlte Antwort nicht.
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    db.close();
    expect(await askGemini("daten", params, client(answer()))).toBeDefined();
    expect(warn).toHaveBeenCalled();
    connectModels(new Database(":memory:"));
  });

  it("nennt leeres Guthaben beim Namen und reicht andere Fehler durch", async () => {
    const empty = Object.assign(new Error("RESOURCE_EXHAUSTED"), { status: 402 });
    await expect(askGemini("einstufen", params, client(empty))).rejects.toThrow(/Guthaben bei Google/);
    const message = new Error("Your prepayment credits are depleted.");
    await expect(askGemini("daten", params, client(message))).rejects.toThrow(/Guthaben bei Google/);
    await expect(askGemini("daten", params, client(new Error("503")))).rejects.toThrow("503");
  });
});
