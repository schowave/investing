// Zugang zu Claude für Recherche und Einstufung (Rückflussrendite): Aufruf mit Rückfall bei einer Ablehnung, Mitschrift des
// Verbrauchs, verständliche Fehler. Welches Modell welche Aufgabe macht, steht in `models.ts` (Spezifikation 3).

import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { apiKey, hasKey, type ModelTask, type Provider, recordCall } from "./models.ts";

type Params = Omit<Parameters<Anthropic["beta"]["messages"]["stream"]>[0], "betas" | "fallbacks">;

/** Verbrauch einer Antwort; aus dem Cache Gelesenes zählt zur Eingabe, Denken steckt in der Ausgabe. */
export function claudeUsage(response: Anthropic.Beta.BetaMessage): { inputTokens: number; outputTokens: number; searches: number } {
  const u = response.usage;
  return {
    inputTokens: (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0),
    outputTokens: u.output_tokens ?? 0,
    searches: u.server_tool_use?.web_search_requests ?? 0,
  };
}

/** Ohne Guthaben antwortet Anthropic mit 400 und diesem Satz; eine eigene Fehlerart dafür hat das Paket nicht. */
const outOfCredit = (error: unknown) => error instanceof Error && /credit balance is too low/i.test(error.message);

/**
 * Ruft Claude auf und schreibt den Verbrauch mit. Lehnt ein Modell aus Sicherheitsgründen ab, antwortet das von Anthropic
 * vorgesehene Ersatzmodell; Haiku hat keins.
 */
export async function askClaude(purpose: ModelTask, params: Params): Promise<Anthropic.Beta.BetaMessage> {
  const key = apiKey("claude");
  // Ohne Schlüssel sucht das Paket selbst, etwa die Anmeldung per `ant auth login`.
  const client = key ? new Anthropic({ apiKey: key }) : new Anthropic();
  const fallback = params.model.startsWith("claude-haiku")
    ? {}
    : { betas: ["server-side-fallback-2026-07-01" as const], fallbacks: "default" as const };
  let response: Anthropic.Beta.BetaMessage;
  try {
    response = await client.beta.messages.stream({ ...params, ...fallback }).finalMessage();
  } catch (error) {
    if (outOfCredit(error)) throw new Error("Guthaben bei Anthropic aufgebraucht; auf platform.claude.com unter „Billing“ aufladen.");
    throw error;
  }
  recordCall({ purpose, model: response.model, ...claudeUsage(response) });
  return response;
}

/** Prüft einen Schlüssel, ohne etwas zu verbrauchen; `false` nur, wenn Anthropic ihn ablehnt. */
export async function claudeKeyWorks(key: string): Promise<boolean> {
  try {
    await new Anthropic({ apiKey: key }).models.list({ limit: 1 });
    return true;
  } catch (error) {
    return ![401, 403].includes(Number((error as { status?: unknown } | null)?.status));
  }
}

/**
 * Anmeldung per `ant auth login`: ein Profil mit Zugangsdaten unter `$ANTHROPIC_CONFIG_DIR/credentials/` (sonst
 * `~/.config/anthropic`, unter Windows `%APPDATA%\Anthropic`). Das SDK findet es selbst, ohne Umgebungsvariable.
 */
function signedInWithAnt(): boolean {
  const configDir =
    process.env.ANTHROPIC_CONFIG_DIR ||
    (process.platform === "win32" && process.env.APPDATA
      ? join(process.env.APPDATA, "Anthropic")
      : join(homedir(), ".config", "anthropic"));
  const credentials = join(configDir, "credentials");
  return existsSync(credentials) && readdirSync(credentials).some((file) => file.endsWith(".json"));
}

/** Ob ein Anbieter nutzbar ist: mit Schlüssel (hinterlegt oder Umgebung), Claude auch nach `ant auth login`. */
export const providerReady = (provider: Provider): boolean =>
  hasKey(provider) ||
  (provider === "claude" && (Boolean(process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_PROFILE) || signedInWithAnt()));
