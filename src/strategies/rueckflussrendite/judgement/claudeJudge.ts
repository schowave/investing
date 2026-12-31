// Einstufung der Urteilsfaktoren mit Claude: dieselbe Anweisung, dieselben Fragen und dieselbe Auswertung wie bei Gemini
// (geminiJudge.ts), nur das Schema folgt den Grenzen von Anthropic.

import { askClaude, claudeUsage } from "../../../data/claude.ts";
import type { Evidence } from "./evidence.ts";
import { JUDGE_SYSTEM, judgePrompt, type ReasonedJudgeResult, reasonedAnswers } from "./geminiJudge.ts";
import type { ScoreQuestion } from "./jev.ts";

/**
 * JSON-Schema der Antwort. Anthropic verlangt `additionalProperties: false`, kennt keine festen Längen für Listen (die prüft
 * `reasonedAnswers`) und erlaubt nur 16 Felder mit mehreren Typen: Datum und Quelle sind deshalb leer statt `null`.
 */
function responseSchema(questions: Record<string, ScoreQuestion>) {
  const object = (properties: Record<string, object>) => ({
    type: "object",
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  });
  const text = (description?: string) => ({ type: "string", ...(description ? { description } : {}) });
  return object(
    Object.fromEntries(
      Object.entries(questions).map(([name, question]) => [
        name,
        object({
          probabilities: {
            type: "array",
            items: { type: "number" },
            description: `Exactly ${question.criteria.length} numbers from 0 to 1, one per level, in the order of the levels`,
          },
          confidence: { type: "number", description: "0 to 1" },
          reason: text(),
          evidence: {
            type: "array",
            items: object({ fact: text(), date: text("Empty if unknown"), source: text("Empty if unknown") }),
          },
        }),
      ]),
    ),
  );
}

/** Stellt Claude die Bewertungsfragen. */
export async function askClaudeJudge(
  evidence: Evidence,
  questions: Record<string, ScoreQuestion>,
  model: string,
): Promise<ReasonedJudgeResult> {
  const response = await askClaude("einstufen", {
    model,
    max_tokens: 16000,
    output_config: { effort: "low", format: { type: "json_schema", schema: responseSchema(questions) } },
    system: JUDGE_SYSTEM,
    messages: [{ role: "user", content: judgePrompt(evidence, questions) }],
  });
  if (response.stop_reason === "refusal") throw new Error("Claude hat die Einstufung abgelehnt.");
  if (response.stop_reason === "max_tokens") throw new Error("Die Einstufung wurde abgeschnitten (max_tokens).");
  const text = response.content.findLast((block) => block.type === "text")?.text ?? "";
  const answers = reasonedAnswers("Claude", text, questions, response.stop_reason);
  for (const answer of Object.values(answers))
    answer.evidence = answer.evidence.map(({ fact, date, source }) => ({ fact, date: date || null, source: source || null }));
  const { inputTokens, outputTokens } = claudeUsage(response);
  return { model: response.model, answers, usage: { inputTokens, outputTokens } };
}
