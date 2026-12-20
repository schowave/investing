// Erklärung für die Aktienseite einer Strategie ohne eigene (`Strategy.explain` fehlt): nur aus `score`, ohne Herleitung.
// So zeigt eine neue Strategie ihre Kennzahl, ihren Rang und ihre Gründe, bevor sie eine Herleitung mitbringt.

import type { StockExplanation, StockScore, Strategy } from "../../../strategies/strategy.ts";
import { percent } from "../../format.ts";

const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Befund und eine Kachel aus der Kennzahl; der Kurs zu einer anderen Kennzahl ist ohne Herleitung unbekannt. */
export function scoreExplanation(strategy: Pick<Strategy, "metricLabel" | "metricNote">, score: StockScore): StockExplanation {
  const label = capitalized(strategy.metricLabel);
  let finding: string;
  if (score.doubtful !== null) finding = `Zahlen zweifelhaft: ${score.doubtful}`;
  else if (score.metric === null) finding = `Keine ${strategy.metricLabel} berechenbar.`;
  else finding = `${label} ${percent(score.metric)}${score.complete ? "" : ", Angaben unvollständig"}.`;
  return {
    finding,
    figures: [{ label, value: score.metric === null ? "–" : percent(score.metric), sub: strategy.metricNote }],
    priceFor: () => null,
  };
}
