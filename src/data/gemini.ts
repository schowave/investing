// Zugang zu Gemini, den Einstufer und Recherche (Rückflussrendite), der Vergleich mit dem Geschäftsbericht (`reportCheck.ts`) und die
// Abschlüsse aus einem Bericht (`annualReport.ts`) teilen: Aufruf und Mitschrift des Verbrauchs. Welches Modell welche Aufgabe macht, steht in `models.ts` (Spezifikation 3).

import { type GenerateContentParameters, type GenerateContentResponse, GoogleGenAI } from "@google/genai";
import { apiKey, type ModelTask, recordCall } from "./models.ts";

/** Der Teil des Clients, den die Aufrufe brauchen; Tests geben einen eigenen. */
export interface GeminiClient {
  models: { generateContent(params: GenerateContentParameters): Promise<GenerateContentResponse> };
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
  purpose: ModelTask,
  params: GenerateContentParameters,
  client: GeminiClient = new GoogleGenAI({ apiKey: apiKey("gemini") ?? "" }),
): Promise<GenerateContentResponse> {
  const response = await client.models.generateContent(params).catch((error: unknown) => {
    throw outOfCredit(error) ? new GeminiCreditError() : error;
  });
  recordCall({
    purpose,
    model: response.modelVersion ?? params.model,
    ...geminiUsage(response),
    searches: response.candidates?.[0]?.groundingMetadata?.webSearchQueries?.length ?? 0,
  });
  return response;
}

/** Prüft einen Schlüssel, ohne etwas zu verbrauchen; `false` nur, wenn Google ihn ablehnt. */
export async function geminiKeyWorks(key: string): Promise<boolean> {
  try {
    await new GoogleGenAI({ apiKey: key }).models.list({ config: { pageSize: 1 } });
    return true;
  } catch (error) {
    return ![400, 401, 403].includes(Number((error as { status?: unknown } | null)?.status));
  }
}
