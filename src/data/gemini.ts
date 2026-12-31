// Zugang zu Gemini, den Einstufer und Recherche (Rückflussrendite), der Vergleich mit dem Geschäftsbericht (`reportCheck.ts`) und die
// Abschlüsse aus einem Bericht (`annualReport.ts`) teilen: Modell, Aufruf, Mitschrift des Verbrauchs (Spezifikation 3).

import { type GenerateContentParameters, type GenerateContentResponse, GoogleGenAI } from "@google/genai";
import type { ModelCall } from "./schema.ts";

/**
 * Standardmodell; `GEMINI_MODEL` wählt zum Vergleich ein anderes. 3.8 Flash fand bei IMXI am 20.12.2026 mehr
 * belastbare Befunde (Abhängigkeit von einem Auszahlungspartner) als 3.6 Flash und Flash-Lite.
 */
const GEMINI_DEFAULT_MODEL = "gemini-3.8-flash";

/** Gewähltes Gemini-Modell. */
export const geminiModel = () => process.env.GEMINI_MODEL || GEMINI_DEFAULT_MODEL;

/** Der Teil des Clients, den die Aufrufe brauchen; Tests geben einen eigenen. */
export interface GeminiClient {
  models: { generateContent(params: GenerateContentParameters): Promise<GenerateContentResponse> };
}

type Recorder = (call: Omit<ModelCall, "id">) => void;
// Next.js lädt Module je Bündel mehrfach; die Mitschrift gilt für den ganzen Prozess.
const holder = globalThis as { geminiRecorder?: Recorder };

/** Schreibt ab jetzt jeden Aufruf dieses Prozesses in die Datenbank (`model_calls`). */
export function recordGeminiCalls(db: { saveModelCall: Recorder }): void {
  holder.geminiRecorder = (call) => db.saveModelCall(call);
}

/** Verbrauch einer Antwort: Denken zählt zur Ausgabe, was die Suche liefert, zur Eingabe. */
export function geminiUsage(response: GenerateContentResponse): { inputTokens: number; outputTokens: number } {
  const u = response.usageMetadata;
  return {
    inputTokens: (u?.promptTokenCount ?? 0) + (u?.toolUsePromptTokenCount ?? 0),
    outputTokens: (u?.candidatesTokenCount ?? 0) + (u?.thoughtsTokenCount ?? 0),
  };
}

/** Google lehnt alles ab, bis Guthaben aufgeladen ist (HTTP 402). */
export class GeminiCreditError extends Error {
  constructor() {
    super("Guthaben bei Google aufgebraucht; in Google AI Studio unter „Billing“ aufladen.");
  }
}
const outOfCredit = (error: unknown) =>
  (error as { status?: unknown } | null)?.status === 402 ||
  /prepayment credits are depleted/i.test(error instanceof Error ? error.message : "");

/** So lange wartet ein Aufruf auf den halben Preis, dann geht er zum vollen. */
const FLEX_TIMEOUT_MS = 180_000;
/** War „Flex“ überlastet, fragen die nächsten Aufrufe so lange nicht danach: Jeder Versuch kostet sonst Minuten. */
const FLEX_PAUSE_MS = 1_800_000;
let flexPausedUntil = 0;

/**
 * Ruft Gemini auf und schreibt den Verbrauch mit, auch wenn die Antwort danach unbrauchbar ist: Bezahlt ist sie trotzdem.
 * @param options.flex erst zum halben Preis versuchen (Googles Tarif „Flex“: langsamer, bei Überlastung abgelehnt), sonst zum vollen.
 */
export async function askGemini(
  purpose: ModelCall["purpose"],
  params: GenerateContentParameters,
  options: { flex?: boolean; client?: GeminiClient } = {},
): Promise<{ response: GenerateContentResponse; flex: boolean }> {
  const client = options.client ?? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const send = async (flex: boolean) => {
    const response = await client.models
      .generateContent(
        flex
          ? { ...params, config: { ...params.config, serviceTier: "flex" as never, abortSignal: AbortSignal.timeout(FLEX_TIMEOUT_MS) } }
          : params,
      )
      .catch((error: unknown) => {
        throw outOfCredit(error) ? new GeminiCreditError() : error;
      });
    // Bedient Google die Anfrage doch im normalen Tarif, kostet sie den vollen Preis; ohne Angabe zählt der volle.
    const cheap = flex && response.usageMetadata?.serviceTier === "flex";
    try {
      holder.geminiRecorder?.({
        at: new Date().toISOString(),
        purpose,
        model: response.modelVersion ?? params.model,
        ...geminiUsage(response),
        searches: response.candidates?.[0]?.groundingMetadata?.webSearchQueries?.length ?? 0,
        flex: cheap,
      });
    } catch (error) {
      console.warn(`Verbrauch von Gemini nicht mitgeschrieben: ${error instanceof Error ? error.message : error}`);
    }
    return { response, flex: cheap };
  };
  if (options.flex && Date.now() >= flexPausedUntil) {
    try {
      return await send(true);
    } catch (error) {
      if (error instanceof GeminiCreditError) throw error;
      flexPausedUntil = Date.now() + FLEX_PAUSE_MS;
    }
  }
  return send(false);
}
