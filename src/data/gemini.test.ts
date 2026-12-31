import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Database } from "./db.ts";
import type { GeminiClient } from "./gemini.ts";

const params = { model: "gemini-3.8-flash", contents: "Frage" };
const answer = (serviceTier?: string) => ({
  modelVersion: "gemini-3.8-flash",
  usageMetadata: { promptTokenCount: 100, toolUsePromptTokenCount: 20, candidatesTokenCount: 30, thoughtsTokenCount: 5, serviceTier },
  candidates: [{ groundingMetadata: { webSearchQueries: ["a", "b"] } }],
});

/** Client, der je Anfrage die nächste Antwort gibt oder wirft und den Tarif festhält. */
function client(...replies: (object | Error)[]) {
  const tiers: unknown[] = [];
  const generateContent = async (request: { config?: { serviceTier?: unknown } }) => {
    tiers.push(request.config?.serviceTier);
    const reply = replies.shift();
    if (reply instanceof Error) throw reply;
    return reply;
  };
  return { tiers, client: { models: { generateContent } } as unknown as GeminiClient };
}

describe("askGemini", () => {
  let gemini: typeof import("./gemini.ts");
  beforeEach(async () => {
    // Die Pause nach einer Überlastung gilt je Prozess; jeder Test beginnt ohne sie.
    vi.resetModules();
    gemini = await import("./gemini.ts");
  });
  afterEach(() => vi.restoreAllMocks());

  it("schreibt jeden Aufruf mit Zweck, Verbrauch und Suchen mit", async () => {
    const db = new Database(":memory:");
    gemini.recordGeminiCalls(db);
    await gemini.askGemini("recherche", params, client(answer()));
    const month = new Date().toISOString().slice(0, 7);
    expect(db.modelCalls(month)).toMatchObject([
      { purpose: "recherche", model: "gemini-3.8-flash", inputTokens: 120, outputTokens: 35, searches: 2, flex: false },
    ]);
    expect(db.modelCalls("2020-01")).toEqual([]);
    // Eine Mitschrift, die scheitert, verdirbt die bezahlte Antwort nicht.
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    db.close();
    expect((await gemini.askGemini("daten", params, client(answer()))).response).toBeDefined();
    expect(warn).toHaveBeenCalled();
    gemini.recordGeminiCalls({ saveModelCall: () => {} });
  });

  it("fragt zum halben Preis und bei Überlastung zum vollen, danach eine Weile gleich", async () => {
    const cheap = client(answer("flex"), answer("standard"));
    expect((await gemini.askGemini("einstufen", params, { flex: true, client: cheap.client })).flex).toBe(true);
    // Im normalen Tarif bedient: voller Preis.
    expect((await gemini.askGemini("einstufen", params, { flex: true, client: cheap.client })).flex).toBe(false);
    const busy = client(new Error("503"), answer("standard"), answer("standard"));
    await gemini.askGemini("einstufen", params, { flex: true, client: busy.client });
    await gemini.askGemini("einstufen", params, { flex: true, client: busy.client });
    expect(busy.tiers).toEqual(["flex", undefined, undefined]);
  });

  it("nennt leeres Guthaben beim Namen und versucht es nicht noch einmal", async () => {
    const empty = client(Object.assign(new Error("RESOURCE_EXHAUSTED"), { status: 402 }), answer());
    await expect(gemini.askGemini("einstufen", params, { flex: true, client: empty.client })).rejects.toThrow(/Guthaben bei Google/);
    expect(empty.tiers).toEqual(["flex"]);
    const message = client(new Error("Your prepayment credits are depleted."));
    await expect(gemini.askGemini("daten", params, message)).rejects.toThrow(/Guthaben bei Google/);
  });
});
