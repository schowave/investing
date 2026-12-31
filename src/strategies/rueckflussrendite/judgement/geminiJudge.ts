// Einstufung der Urteilsfaktoren mit Gemini, der Standard-Einstufer (judge.ts); Anweisung, Frage und Auswertung teilt sie mit
// Claude (claudeJudge.ts). Gemessen gegen Jev mit
// scripts/einstufer-vergleich.ts. Gleiche Fragen, gleiche Evidence, gleiche Antwortform (Wahrscheinlichkeit je Stufe, Sicherheit); dazu je Faktor eine
// Begründung und die Belege aus der Evidence, auf die sie sich stützt. Gesucht wird nicht: Was nicht in der Evidence
// steht, gibt es für die Einstufung nicht.

import { ThinkingLevel } from "@google/genai";
import { z } from "zod";
import { askGemini, geminiUsage } from "../../../data/gemini.ts";
import { chosenModel, hasKey, keyName } from "../../../data/models.ts";
import type { Evidence } from "./evidence.ts";
import type { ScoreQuestion } from "./jev.ts";

export const JUDGE_SYSTEM = `You rate listed companies for a long-term value investor on fixed levels, one question per factor.

For each factor you get instructions and a list of levels, numbered from 0. Give a probability for every level (they should sum to 1), your confidence in the rating from 0 to 1, a short reason and the facts it rests on.

Rules:
- Use only the evidence in the state. Do not add outside knowledge.
- Absence of information is not a finding: without a named finding, choose the level the instructions name as the default.
- Follow each factor's instructions on what it covers; do not count the same finding under several factors.

Calibration:
- The six factors together come to about 0 for quality companies such as Wal-Mart, Coca-Cola and Nestlé, and to about 22 % for a cyclical chemicals company such as BASF. Most companies lie between; few deserve a total below zero.
- Bonus levels (negative values) need specific evidence of an exceptional strength, such as decades of dominance with consistently high returns or a founder with a large stake and a long record of excellent capital allocation. Good margins or a solid record alone make a company average, not exceptional.
- Forecast is about how well the level and growth of earnings can be read from the business. A volatile, cyclical, lumpy or declining record in the fiscal years is itself a finding, as are a business in transition, dependence on financing conditions or regulation that can change the earnings level, and a short record. Analyst estimates do not matter here.
- reason: one or two sentences in German, naming the decisive finding or saying that there is none.
- evidence: the facts from the state that the rating rests on, each with its date and source (e.g. "research", "SEC 8-K", "fiscal years"), at most four; empty when there is no finding.`;

/** Beleg zu einem Faktor, aus der Evidence zitiert. */
interface Citation {
  fact: string;
  date: string | null;
  source: string | null;
}

/** Antwort je Faktor: wie bei Jev, dazu Begründung und Belege. */
export interface ReasonedAnswer {
  probabilities: Record<string, number>;
  confidence: number;
  reason: string;
  evidence: Citation[];
}

export interface ReasonedJudgeResult {
  model: string;
  answers: Record<string, ReasonedAnswer>;
  usage: { inputTokens: number; outputTokens: number };
}

const Answer = z.object({
  probabilities: z.array(z.number().min(0).max(1)),
  confidence: z.number().min(0).max(1),
  reason: z.string(),
  evidence: z.array(z.object({ fact: z.string(), date: z.string().nullable(), source: z.string().nullable() })),
});

/** JSON-Schema der Antwort: je Faktor ein Objekt mit so vielen Wahrscheinlichkeiten, wie er Stufen hat. */
function responseSchema(questions: Record<string, ScoreQuestion>) {
  const nullableString = { type: ["string", "null"] };
  const answer = (levels: number) => ({
    type: "object",
    properties: {
      probabilities: { type: "array", items: { type: "number" }, minItems: levels, maxItems: levels },
      confidence: { type: "number" },
      reason: { type: "string" },
      evidence: {
        type: "array",
        items: {
          type: "object",
          properties: { fact: { type: "string" }, date: nullableString, source: nullableString },
          required: ["fact", "date", "source"],
        },
      },
    },
    required: ["probabilities", "confidence", "reason", "evidence"],
  });
  const names = Object.keys(questions);
  return {
    type: "object",
    properties: Object.fromEntries(names.map((name) => [name, answer(questions[name]!.criteria.length)])),
    required: names,
  };
}

/** Anfrage: Fragen mit nummerierten Stufen, dann die Evidence. */
export function judgePrompt(evidence: Evidence, questions: Record<string, ScoreQuestion>): string {
  const blocks = Object.entries(questions).map(([name, q]) =>
    [`## ${name}`, q.instructions, "Levels:", ...q.criteria.map((criterion, index) => `${index}: ${criterion}`)].join("\n"),
  );
  return `# Questions\n\n${blocks.join("\n\n")}\n\n# State\n\n${JSON.stringify(evidence)}`;
}

/** Liest die Antwort als JSON und prüft sie gegen die Fragen; wirft, wenn etwas fehlt. */
export function reasonedAnswers(
  judge: string,
  text: string,
  questions: Record<string, ScoreQuestion>,
  finishReason?: string | null,
): Record<string, ReasonedAnswer> {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`${judge} lieferte kein JSON${finishReason ? ` (${finishReason})` : ""}.`);
  }
  const answers: Record<string, ReasonedAnswer> = {};
  for (const [name, question] of Object.entries(questions)) {
    const parsed = Answer.safeParse((data as Record<string, unknown> | null)?.[name]);
    if (!parsed.success || parsed.data.probabilities.length !== question.criteria.length) {
      throw new Error(`${judge} hat die Frage ${name} nicht vollständig beantwortet.`);
    }
    const { probabilities, ...rest } = parsed.data;
    answers[name] = { ...rest, probabilities: Object.fromEntries(probabilities.map((p, index) => [String(index), p])) };
  }
  return answers;
}

/**
 * Stellt Gemini die Bewertungsfragen. Wahrscheinlichkeiten, die sich nicht zu 1 summieren, normiert erst
 * `proposalFromScore`, wie bei Jev. Benötigt den Schlüssel für Gemini.
 */
export async function askGeminiJudge(
  evidence: Evidence,
  questions: Record<string, ScoreQuestion>,
  model = chosenModel("einstufen"),
): Promise<ReasonedJudgeResult> {
  if (!hasKey("gemini")) throw new Error(`${keyName("gemini")} fehlt (Seite „Einstellungen“).`);
  const response = await askGemini("einstufen", {
    model,
    contents: [{ role: "user", parts: [{ text: judgePrompt(evidence, questions) }] }],
    config: {
      systemInstruction: JUDGE_SYSTEM,
      // Gemessen am 31.12.2026: kaum mehr Abweichung als zwischen zwei Läufen mit MEDIUM, ein Drittel billiger (Spezifikation 3).
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: "application/json",
      responseJsonSchema: responseSchema(questions),
    },
  });
  const finishReason = response.candidates?.[0]?.finishReason;
  if (finishReason === "MAX_TOKENS") throw new Error("Die Einstufung wurde abgeschnitten (MAX_TOKENS).");
  const answers = reasonedAnswers("Gemini", response.text ?? "", questions, finishReason);
  return {
    model: response.modelVersion ?? model,
    answers,
    usage: geminiUsage(response),
  };
}
