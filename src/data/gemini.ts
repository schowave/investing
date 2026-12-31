// Zugang zu Gemini, den Einstufer und Recherche (Rückflussrendite), der Vergleich mit dem Geschäftsbericht (`reportCheck.ts`) und die
// Abschlüsse aus einem Bericht (`annualReport.ts`) teilen: Modell, Aufruf, Mitschrift des Verbrauchs (Spezifikation 3).

import { type GenerateContentParameters, type GenerateContentResponse, GoogleGenAI } from "@google/genai";
import type { ModelCall } from "./schema.ts";

/** Modell fürs Einstufen, Nachprüfen der Daten und Lesen von Berichten. */
const GEMINI_DEFAULT_MODEL = "gemini-3.8-flash";
/**
 * Modell der Recherche: Helium nannte am 31.12.2026 bei drei Titeln mehr belegte Einzelheiten als 3.8 Flash (Anteil des größten
 * Auszahlungspartners, Liefervertrag mit dem größten Abnehmer). Fürs Einstufen und Nachprüfen kostet es mehr, ohne besser zu sein.
 */
const GEMINI_RESEARCH_MODEL = "gemini-helium";

/** Gewähltes Gemini-Modell; `GEMINI_MODEL` wählt zum Vergleich ein anderes, dann für alles. */
export const geminiModel = () => process.env.GEMINI_MODEL || GEMINI_DEFAULT_MODEL;

/** Gemini-Modell der Recherche im Netz. */
export const geminiResearchModel = () => process.env.GEMINI_MODEL || GEMINI_RESEARCH_MODEL;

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

/**
 * Ruft Gemini auf und schreibt den Verbrauch mit, auch wenn die Antwort danach unbrauchbar ist: Bezahlt ist sie trotzdem.
 * Immer im normalen Tarif: „Flex“ zum halben Preis lehnte am 31.12.2026 vier von fünf Einstufungen und jede Suche ab.
 */
export async function askGemini(
  purpose: ModelCall["purpose"],
  params: GenerateContentParameters,
  client: GeminiClient = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }),
): Promise<GenerateContentResponse> {
  const response = await client.models.generateContent(params).catch((error: unknown) => {
    throw outOfCredit(error) ? new GeminiCreditError() : error;
  });
  try {
    holder.geminiRecorder?.({
      at: new Date().toISOString(),
      purpose,
      model: response.modelVersion ?? params.model,
      ...geminiUsage(response),
      searches: response.candidates?.[0]?.groundingMetadata?.webSearchQueries?.length ?? 0,
    });
  } catch (error) {
    console.warn(`Verbrauch von Gemini nicht mitgeschrieben: ${error instanceof Error ? error.message : error}`);
  }
  return response;
}
