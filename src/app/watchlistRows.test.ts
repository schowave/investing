import { describe, expect, it } from "vitest";
import type { Stock } from "../data/db.ts";
import { EXCLUSION_SCORE } from "../portfolio/target.ts";
import type { StockScore } from "../strategies/strategy.ts";
import { isCandidateRow, isOpenRow, watchlistRows } from "./watchlistRows.ts";

const row = (score: Partial<StockScore>) => ({
  stock: { id: 1 } as unknown as Stock,
  score: { metric: 0.05, riskScore: 0.1, complete: true, doubtful: null, ...score },
  targetWeight: 0,
});

describe("watchlistRows", () => {
  it("ordnet jede Zeile gegen die Untergrenze ein", () => {
    const [candidate, low, excluded, doubtful, open, none] = watchlistRows(
      [
        row({}),
        row({ metric: 0.02 }),
        row({ riskScore: EXCLUSION_SCORE }),
        row({ doubtful: "zu hoch" }),
        row({ complete: false }),
        row({ metric: null }),
      ],
      0.03,
    );
    expect(candidate).toMatchObject({ above: true, clears: true, excluded: false });
    expect(isCandidateRow(candidate!)).toBe(true);
    expect(low).toMatchObject({ above: false, clears: false });
    // Ausgeschlossene bleiben über der Schwelle stehen, sind aber kein Kandidat und nicht offen.
    expect(excluded).toMatchObject({ above: true, clears: false, excluded: true });
    expect(isCandidateRow(excluded!)).toBe(false);
    expect(isOpenRow({ ...excluded!, score: { ...excluded!.score, complete: false } })).toBe(false);
    expect(doubtful).toMatchObject({ above: false, clears: true });
    expect(isCandidateRow(doubtful!)).toBe(false);
    expect(isOpenRow(open!)).toBe(true);
    expect(isCandidateRow(open!)).toBe(false);
    expect(none).toMatchObject({ above: false, clears: false });
  });

  it("schließt eine unvollständige Bewertung erst aus, wenn auch die Boni der Urteile sie nicht mehr retten", () => {
    const rows = [row({ complete: false, riskScore: 0.8 }), row({ complete: false, riskScore: 1.1 }), row({ riskScore: 0.8 })];
    expect(watchlistRows(rows, 0.03, 0.3).map((r) => r.excluded)).toEqual([false, true, true]);
    expect(watchlistRows(rows, 0.03).map((r) => r.excluded)).toEqual([true, true, true]);
  });
});
