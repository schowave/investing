import { describe, expect, it } from "vitest";
import { splitAdjustedCloses } from "./monthlySplits.ts";

const split = { date: "2026-11-20", ratio: 8 };

describe("splitAdjustedCloses", () => {
  it("teilt durch Splits späterer Monate, nicht durch einen im selben, abgeschlossenen Monat", () => {
    const closes = splitAdjustedCloses(
      [
        { date: "2026-10-01", close: 1150, adjustedClose: 143.75 },
        { date: "2026-11-02", close: 760, adjustedClose: 760 },
      ],
      [split],
    );
    expect(closes).toEqual([143.75, 760]);
  });

  it("erkennt im laufenden Monat einen Kurs von vor dem Split", () => {
    // Abgerufen am 19.11.: Rohkurs 6041 vor dem Split, bereinigt schon durch 8.
    const closes = splitAdjustedCloses(
      [
        { date: "2026-10-01", close: 1150, adjustedClose: 143.75 },
        { date: "2026-11-02", close: 6041, adjustedClose: 755 },
      ],
      [split],
    );
    expect(closes[1]).toBeCloseTo(755.125);
  });

  it("lässt alte Reihen mit Dividendenabschlag im bereinigten Kurs in Ruhe", () => {
    const closes = splitAdjustedCloses(
      [
        { date: "2012-07-02", close: 80, adjustedClose: 26 },
        { date: "2012-08-01", close: 37.4, adjustedClose: 24 },
      ],
      [{ date: "2012-08-13", ratio: 2 }],
    );
    expect(closes).toEqual([40, 37.4]);
  });

  it("übergeht ungültige Verhältnisse", () => {
    expect(splitAdjustedCloses([{ date: "2026-01-02", close: 10, adjustedClose: 10 }], [{ date: "2026-03-01", ratio: 0 }])).toEqual([10]);
  });
});
