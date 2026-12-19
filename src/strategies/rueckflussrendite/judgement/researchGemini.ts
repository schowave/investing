// Recherche im Netz mit Gemini und Google-Suche, testweise als Alternative zu Claude (RESEARCH_LLM=gemini, Modell per
// GEMINI_MODEL).
// Gleiche Aufgabe und gleiches Ergebnis wie in research.ts; das Modell sucht selbst, so oft es will.

import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import type { Research } from "./research.ts";

/**
 * Standardmodell; `GEMINI_MODEL` wählt zum Vergleich ein anderes. 3.8 Flash fand bei IMXI am 20.12.2026 mehr
 * belastbare Befunde (Abhängigkeit von einem Auszahlungspartner) als 3.6 Flash und Flash-Lite.
 */
const GEMINI_DEFAULT_MODEL = "gemini-3.8-flash";

/** Gewähltes Gemini-Modell. */
export const geminiModel = () => process.env.GEMINI_MODEL || GEMINI_DEFAULT_MODEL;

/** Recherchiert ein Unternehmen mit Gemini. Benötigt GEMINI_API_KEY. */
export async function researchWithGemini(system: string, prompt: string): Promise<Research> {
  const model = geminiModel();
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const response = await ai.models.generateContent({
    model,
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    config: {
      systemInstruction: system,
      thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      tools: [{ googleSearch: {} }],
    },
  });

  const candidate = response.candidates?.[0];
  // Erst den Abbruch melden: Ein abgeschnittener Lauf kann auch ganz ohne Text enden.
  if (candidate?.finishReason === "MAX_TOKENS") throw new Error("Die Recherche wurde abgeschnitten (MAX_TOKENS).");
  const text = response.text?.trim() ?? "";
  if (text === "") {
    throw new Error(`Gemini lieferte keinen Text${candidate?.finishReason ? ` (${candidate.finishReason})` : ""}.`);
  }

  // Die Adressen sind Weiterleitungen über Google; der Titel nennt meist die Domain der Quelle.
  const sources = new Map<string, Research["sources"][number]>();
  for (const chunk of candidate?.groundingMetadata?.groundingChunks ?? []) {
    if (chunk.web?.uri) sources.set(chunk.web.uri, { url: chunk.web.uri, title: chunk.web.title ?? chunk.web.uri, pageAge: null });
  }
  // Die Suchergebnisse, die das Modell liest, zählen als Eingabe (toolUsePromptTokenCount).
  const u = response.usageMetadata;
  const usage = {
    inputTokens: (u?.promptTokenCount ?? 0) + (u?.toolUsePromptTokenCount ?? 0),
    outputTokens: (u?.candidatesTokenCount ?? 0) + (u?.thoughtsTokenCount ?? 0),
    searches: candidate?.groundingMetadata?.webSearchQueries?.length ?? 0,
  };
  return { model: response.modelVersion ?? model, text, sources: [...sources.values()], usage };
}
