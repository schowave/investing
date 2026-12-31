import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Database } from "./db.ts";
import { apiKey, chosenModel, connectModels, keyState, removeKey, saveKey, selectModel } from "./models.ts";

let db: Database;
beforeEach(() => {
  for (const name of ["RESEARCH_LLM", "JUDGE_LLM", "GEMINI_MODEL", "GEMINI_API_KEY", "ANTHROPIC_API_KEY", "CREDENTIALS_KEY"])
    vi.stubEnv(name, "");
  db = new Database(":memory:");
  connectModels(db);
});
afterEach(() => vi.unstubAllEnvs());

describe("Modell je Aufgabe", () => {
  it("nimmt ohne Wahl die Umgebung, sonst feste Vorgaben", () => {
    expect(chosenModel("recherche")).toBe("claude-opus-5-5");
    expect(chosenModel("einstufen")).toBe("jev-latest");
    vi.stubEnv("GEMINI_API_KEY", "k");
    vi.stubEnv("RESEARCH_LLM", "gemini");
    expect(chosenModel("recherche")).toBe("gemini-helium");
    expect(chosenModel("einstufen")).toBe("gemini-3.8-flash");
    vi.stubEnv("GEMINI_MODEL", "gemini-neu");
    expect(chosenModel("daten")).toBe("gemini-neu");
  });

  it("zieht die Wahl des Verwalters vor, bis sie zurückgenommen wird oder es das Modell nicht mehr gibt", () => {
    vi.stubEnv("GEMINI_MODEL", "gemini-neu");
    selectModel(db, "einstufen", "claude-sonnet-5-6");
    expect(chosenModel("einstufen")).toBe("claude-sonnet-5-6");
    expect(chosenModel("bericht")).toBe("gemini-neu");
    selectModel(db, "einstufen", null);
    expect(chosenModel("einstufen")).toBe("jev-latest");
    db.setSetting("modell:einstufen", "abgeschafft");
    expect(chosenModel("einstufen")).toBe("jev-latest");
    expect(() => selectModel(db, "daten", "claude-sonnet-5-6")).toThrow(/nicht zur Wahl/);
  });
});

describe("Schlüssel der Anbieter", () => {
  it("liegt verschlüsselt, geht der Umgebung vor und lässt sich entfernen", () => {
    expect(saveKey(db, "claude", "sk-ant-geheim")).toBe(false);
    vi.stubEnv("CREDENTIALS_KEY", Buffer.alloc(32, 7).toString("base64"));
    vi.stubEnv("ANTHROPIC_API_KEY", "aus-der-umgebung");
    expect(apiKey("claude")).toBe("aus-der-umgebung");
    expect(keyState(db, "claude")).toBe("umgebung");
    expect(saveKey(db, "claude", "sk-ant-geheim", new Date("2026-12-31T10:00:00Z"))).toBe(true);
    expect(db.sealedCredentials(0, "anbieter:claude")!.sealed).not.toContain("geheim");
    expect(apiKey("claude")).toBe("sk-ant-geheim");
    expect(keyState(db, "claude")).toEqual({ saved: "2026-12-31T10:00:00.000Z" });
    expect(keyState(db, "gemini")).toBeNull();

    // Mit einem anderen CREDENTIALS_KEY ist er unlesbar; dann gilt die Umgebung, und die Meldung verrät nichts.
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("CREDENTIALS_KEY", Buffer.alloc(32, 9).toString("base64"));
    expect(apiKey("claude")).toBe("aus-der-umgebung");
    expect(error.mock.calls.flat().join()).not.toContain("geheim");
    error.mockRestore();

    removeKey(db, "claude");
    expect(keyState(db, "claude")).toBe("umgebung");
  });
});
