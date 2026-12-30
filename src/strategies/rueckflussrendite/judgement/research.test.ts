import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Attrappe des SDK: jede Anfrage liefert die nächste vorbereitete Antwort und merkt sich die Parameter.
const replies: unknown[] = [];
const requests: { messages: unknown[]; fallbacks?: unknown; tools?: unknown }[] = [];
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    beta = {
      messages: {
        stream: (params: { messages: unknown[] }) => {
          requests.push({ ...params, messages: [...params.messages] });
          return { finalMessage: async () => replies.shift() };
        },
      },
    };
  },
}));

const { hasFinancialSection, researchAvailable, researchCompany, researchModelLabel, researchPrompt } = await import("./research.ts");
const company = { name: "Test", ticker: "TEST.US", country: "US", asOf: "2026-11-19" };
const reply = (stop_reason: string, content: unknown[], extra: object = {}) => ({
  model: "claude-opus-5-5",
  stop_reason,
  content,
  usage: { input_tokens: 100, cache_read_input_tokens: 50, output_tokens: 10, server_tool_use: { web_search_requests: 2 } },
  ...extra,
});

beforeEach(() => {
  replies.length = 0;
  requests.length = 0;
});
afterEach(() => vi.unstubAllEnvs());

describe("researchCompany", () => {
  it("setzt nach einer Unterbrechung fort und sammelt Text und Quellen", async () => {
    const results = [{ url: "https://a.example", title: "A", page_age: "2 days ago" }];
    replies.push(
      reply("pause_turn", [
        { type: "web_search_tool_result", content: results },
        { type: "text", text: "Teil 1. " },
      ]),
      reply("end_turn", [
        { type: "web_search_tool_result", content: { type: "web_search_tool_result_error", error_code: "max_uses_exceeded" } },
        { type: "text", text: "Teil 2." },
      ]),
    );
    const research = await researchCompany(company);
    expect(research).toEqual({
      model: "claude-opus-5-5",
      text: "Teil 1. Teil 2.",
      sources: [{ url: "https://a.example", title: "A", pageAge: "2 days ago" }],
      usage: { inputTokens: 300, outputTokens: 20, searches: 4 },
    });
    expect(requests).toHaveLength(2);
    expect(requests[1]!.messages).toHaveLength(2);
    expect(requests[0]!.fallbacks).toBe("default");
  });

  it("meldet eine Ablehnung und eine abgeschnittene Antwort", async () => {
    replies.push(reply("refusal", [], { stop_details: { type: "refusal", category: null, explanation: "nein" } }));
    await expect(researchCompany(company)).rejects.toThrow("Die Recherche wurde abgelehnt: nein");
    replies.push(reply("max_tokens", [{ type: "text", text: "…" }]));
    await expect(researchCompany(company)).rejects.toThrow(/abgeschnitten/);
  });

  it("schickt die Anfrage aus researchPrompt", async () => {
    replies.push(reply("end_turn", [{ type: "text", text: "ok" }]));
    await researchCompany({ ...company, isin: "US46005L1017" });
    expect(requests[0]!.messages).toEqual([{ role: "user", content: expect.stringContaining("ISIN US46005L1017") }]);
  });

  it("nennt das gewählte Modell", () => {
    vi.stubEnv("RESEARCH_LLM", "");
    expect(researchModelLabel()).toBe("Claude (claude-opus-5-5)");
    vi.stubEnv("RESEARCH_LLM", "gemini");
    vi.stubEnv("GEMINI_MODEL", "");
    expect(researchModelLabel()).toBe("Gemini (gemini-3.8-flash)");
  });

  it("ist nur mit Zugangsdaten für Claude verfügbar", () => {
    const configDir = mkdtempSync(join(tmpdir(), "anthropic-"));
    vi.stubEnv("ANTHROPIC_CONFIG_DIR", configDir);
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubEnv("ANTHROPIC_AUTH_TOKEN", "");
    vi.stubEnv("ANTHROPIC_PROFILE", "");
    expect(researchAvailable()).toBe(false);
    // Ein Profil ohne Zugangsdaten reicht nicht, eins nach ant auth login schon.
    mkdirSync(join(configDir, "credentials"));
    expect(researchAvailable()).toBe(false);
    writeFileSync(join(configDir, "credentials", "default.json"), "{}");
    expect(researchAvailable()).toBe(true);
    rmSync(configDir, { recursive: true });
    vi.stubEnv("ANTHROPIC_API_KEY", "k");
    expect(researchAvailable()).toBe(true);
  });
});

describe("researchPrompt", () => {
  it("nennt Kennung, Einordnung, Beschreibung, Warnsignale und die schon bekannten Mitteilungen", () => {
    const prompt = researchPrompt({
      ...company,
      isin: "US46005L1017",
      sector: "Industrials",
      industry: "Credit Services",
      description: "Sends money abroad.",
      warnings: ["The share price is 64% below its 52-week high (as of 2026-11-18)."],
      secFilings: [{ date: "2026-11-12", form: "8-K", description: "Termination of a Material Definitive Agreement" }],
    });
    expect(prompt).toBe(
      [
        "Company: Test",
        "Ticker: TEST.US, ISIN US46005L1017, country US",
        "Sector: Industrials / Credit Services",
        "Description: Sends money abroad.",
        "Today is 2026-11-19.",
        "",
        "Warning signs from market data:",
        "- The share price is 64% below its 52-week high (as of 2026-11-18).",
        "",
        "Filings with the SEC in the last twelve months (already known):",
        "- 2026-11-12 8-K: Termination of a Material Definitive Agreement",
      ].join("\n"),
    );
  });

  it("lässt fehlende Angaben weg", () => {
    expect(researchPrompt({ ...company, secFilings: null, warnings: [] })).toBe(
      "Company: Test\nTicker: TEST.US, country US\nToday is 2026-11-19.",
    );
  });
});

describe("hasFinancialSection", () => {
  it("erkennt den siebten Abschnitt auf Deutsch und Englisch, aber kein Datum", () => {
    expect(hasFinancialSection("6. Aktuelle Lage\nx\n\n### 7. Kapital und Effizienz\ny")).toBe(true);
    expect(hasFinancialSection("**7. Capital and efficiency**\ny")).toBe(true);
    expect(hasFinancialSection("6. Aktuelle Lage\n7. Dezember 2026: Gewinnwarnung")).toBe(false);
  });
});
