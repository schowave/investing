import { describe, expect, it } from "vitest";
import { scoreExplanation } from "./scoreExplanation.ts";

const strategy = { metricLabel: "Beispielrendite", metricNote: "Gewinn geteilt durch Kurs" };
const score = { metric: 0.052, riskScore: 0, complete: true, doubtful: null };

describe("scoreExplanation", () => {
  it("nennt die Kennzahl im Befund und in der Kachel", () => {
    const view = scoreExplanation(strategy, score);
    expect(view.finding).toBe("Beispielrendite 5,2 %.");
    expect(view.figures).toEqual([{ label: "Beispielrendite", value: "5,2 %", sub: "Gewinn geteilt durch Kurs" }]);
    expect(view.derivation).toBeUndefined();
    expect(view.priceFor(0.06)).toBeNull();
  });

  it("sagt, warum die Kennzahl fehlt, unvollständig oder zweifelhaft ist", () => {
    expect(scoreExplanation(strategy, { ...score, complete: false }).finding).toBe("Beispielrendite 5,2 %, Angaben unvollständig.");
    const none = scoreExplanation(strategy, { ...score, metric: null });
    expect(none.finding).toBe("Keine Beispielrendite berechenbar.");
    expect(none.figures[0]!.value).toBe("–");
    expect(scoreExplanation(strategy, { ...score, doubtful: "Kurs veraltet." }).finding).toBe("Zahlen zweifelhaft: Kurs veraltet.");
  });
});
