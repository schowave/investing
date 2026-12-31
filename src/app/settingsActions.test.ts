import { beforeEach, describe, expect, it, vi } from "vitest";
import { Database } from "../data/db.ts";
import { ADMIN, signInAs } from "../test/session.ts";

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${decodeURIComponent(url)}`);
  },
  forbidden: () => {
    throw new Error("forbidden");
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/headers", async () => {
  const { cookieStore } = await import("../test/session.ts");
  const jar = new Map<string, string>();
  return { cookies: async () => cookieStore(jar), headers: async () => new Headers() };
});
let db: Database;
vi.mock("./server.ts", () => ({ database: () => db }));
const claudeKeyWorks = vi.fn(async (_key: string) => true);
vi.mock("../data/claude.ts", async (original) => ({
  ...(await original<typeof import("../data/claude.ts")>()),
  claudeKeyWorks: (key: string) => claudeKeyWorks(key),
}));

const { removeProviderKey, saveModels, saveProviderKey } = await import("./settingsActions.ts");
const { apiKey, chosenModel, connectModels, selectedModel } = await import("../data/models.ts");

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};
const choice = (fields: Record<string, string> = {}) => form({ recherche: "", einstufen: "", daten: "", bericht: "", ...fields });
const KEY = `sk-ant-api03-${"x".repeat(30)}`;

beforeEach(() => {
  vi.unstubAllEnvs();
  for (const name of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_PROFILE", "GEMINI_MODEL", "JUDGE_LLM"]) vi.stubEnv(name, "");
  vi.stubEnv("ANTHROPIC_CONFIG_DIR", "/gibt-es-nicht");
  vi.stubEnv("GEMINI_API_KEY", "k");
  vi.stubEnv("CREDENTIALS_KEY", Buffer.alloc(32, 7).toString("base64"));
  claudeKeyWorks.mockResolvedValue(true);
  db = new Database(":memory:");
  connectModels(db);
  signInAs(ADMIN, true);
});

describe("Einstellungen: Modelle und Schlüssel (Spezifikation 3)", () => {
  it("wählt Claude erst, wenn sein Schlüssel hinterlegt ist, und fällt nach dem Entfernen auf die Vorgabe zurück", async () => {
    const claude = choice({ einstufen: "claude-sonnet-5-6", daten: "gemini-helium" });
    await expect(saveModels(claude)).rejects.toThrow("Für Claude fehlt noch der Schlüssel");
    expect(selectedModel("daten", db)).toBeNull();

    await expect(saveProviderKey("claude", form({ schluessel: ` ${KEY} ` }))).rejects.toThrow("redirect:/einstellungen?gespeichert=claude");
    expect(apiKey("claude")).toBe(KEY);
    await expect(saveModels(claude)).rejects.toThrow("redirect:/einstellungen?gespeichert=modelle");
    expect([chosenModel("einstufen"), chosenModel("daten")]).toEqual(["claude-sonnet-5-6", "gemini-helium"]);

    await expect(removeProviderKey("claude")).rejects.toThrow("redirect:/einstellungen?entfernt=claude");
    expect(apiKey("claude")).toBeNull();
    expect([chosenModel("einstufen"), chosenModel("daten")]).toEqual(["gemini-3.8-flash", "gemini-helium"]);
  });

  it("lehnt falsche Schlüssel und Modelle ab, ohne den Schlüssel zu nennen", async () => {
    await expect(saveProviderKey("claude", form({ schluessel: "AIza-falsch" }))).rejects.toThrow("beginnt mit „sk-ant-“");
    await expect(saveProviderKey("claude", form({ schluessel: `sk-ant-admin01-${"x".repeat(30)}` }))).rejects.toThrow("kein Admin");
    claudeKeyWorks.mockResolvedValue(false);
    const rejected = await saveProviderKey("claude", form({ schluessel: KEY })).catch((error: Error) => error.message);
    expect(rejected).toBe("redirect:/einstellungen?fehler=Claude nimmt diesen Schlüssel nicht an.");
    claudeKeyWorks.mockResolvedValue(true);
    vi.stubEnv("CREDENTIALS_KEY", "");
    await expect(saveProviderKey("claude", form({ schluessel: KEY }))).rejects.toThrow("CREDENTIALS_KEY fehlt");
    await expect(saveProviderKey("anderer", form({}))).rejects.toThrow("redirect:/einstellungen");
    await expect(removeProviderKey("anderer")).rejects.toThrow("redirect:/einstellungen");
    await expect(saveModels(choice({ daten: "claude-sonnet-5-6" }))).rejects.toThrow("nicht zur Wahl");
    await expect(saveModels(choice({ recherche: "unbekannt" }))).rejects.toThrow("nicht zur Wahl");
  });

  it("steht nur dem Verwalter offen", async () => {
    signInAs("stefan@example.org");
    await expect(saveModels(choice())).rejects.toThrow("forbidden");
    await expect(saveProviderKey("claude", form({ schluessel: KEY }))).rejects.toThrow("forbidden");
    await expect(removeProviderKey("claude")).rejects.toThrow("forbidden");
  });
});
