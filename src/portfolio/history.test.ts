import { describe, expect, it } from "vitest";
import { benchmarkLine, type HistoryInput, type HistoryState, portfolioHistory, summarize } from "./history.ts";

const state = (
  date: string,
  totalEur: number,
  shares: Record<string, number>,
  prices: Record<string, number>,
  after?: Record<string, number>,
): HistoryState => ({
  date,
  totalEur,
  before: new Map(Object.entries(shares)),
  after: new Map(Object.entries(after ?? shares)),
  priceEur: new Map(Object.entries(prices)),
});

const input = (states: HistoryState[], extra: Partial<HistoryInput> = {}): HistoryInput => ({
  states,
  monthly: new Map(),
  fx: () => 1,
  dividends: new Map(),
  from: "2000-01-01",
  ...extra,
});

describe("portfolioHistory aus Tagesständen", () => {
  it("rechnet Kursgewinne als Performance und Gewinn je Titel", () => {
    const points = portfolioHistory(
      input([state("2026-11-20", 1100, { A: 10 }, { A: 100 }), state("2026-11-21", 1200, { A: 10 }, { A: 110 })]),
    );
    expect(points.map((p) => [p.date, p.valueEur, p.real])).toEqual([
      ["2026-11-20", 1100, true],
      ["2026-11-21", 1200, true],
    ]);
    const summary = summarize(points, null)!;
    expect(summary.performance).toBeCloseTo(100 / 1100);
    expect(summary).toMatchObject({ changeEur: 100, gainEur: 100, flowsEur: 0, contributions: [{ id: "A", gainEur: 100 }] });
  });

  it("zählt eine Einzahlung und einen von Hand ergänzten Titel nicht als Gewinn", () => {
    const points = portfolioHistory(
      input([
        state("2026-11-20", 1000, { A: 10 }, { A: 100 }),
        // 500 € eingezahlt, Kurs gleich.
        state("2026-11-21", 1500, { A: 10 }, { A: 100 }),
        // 5 Stück B von Hand ergänzt (je 100 €), A steigt um 10 %.
        state("2026-11-22", 2100, { A: 10, B: 5 }, { A: 110, B: 100 }),
      ]),
    );
    const summary = summarize(points, null)!;
    expect(summary.performance).toBeCloseTo(100 / 1500);
    expect(summary.gainEur).toBeCloseTo(100);
    expect(summary.flowsEur).toBeCloseTo(1000);
  });

  it("nimmt Dividenden in Rendite und Gewinn auf", () => {
    const points = portfolioHistory(
      input([state("2026-11-20", 1000, { A: 10 }, { A: 100 }), state("2026-11-30", 1000, { A: 10 }, { A: 100 })], {
        dividends: new Map([
          [
            "A",
            [
              { date: "2026-11-25", eur: 2 },
              { date: "2026-12-05", eur: 9 },
            ],
          ],
        ]),
      }),
    );
    const summary = summarize(points, null)!;
    expect(summary.dividendsEur).toBe(20);
    expect(summary.performance).toBeCloseTo(0.02);
    expect(summary.gainEur).toBe(20);
  });

  it("rechnet nach den Käufen eines Musterportfolios mit dem Bestand danach", () => {
    const points = portfolioHistory(
      input([
        // Vorher nur Bargeld, am Abend 10 A zu 100 € gekauft.
        state("2026-11-20", 1000, {}, { A: 100 }, { A: 10 }),
        state("2026-11-21", 1050, { A: 10 }, { A: 105 }),
      ]),
    );
    expect(summarize(points, null)).toMatchObject({ gainEur: 50, flowsEur: 0 });
    expect(points.at(-1)!.index).toBeCloseTo(105);
  });

  it("gibt ohne Stand nichts und mit einem Punkt keine Kennzahlen", () => {
    expect(portfolioHistory(input([]))).toEqual([]);
    expect(summarize(portfolioHistory(input([state("2026-11-20", 10, {}, {})])), null)).toBeNull();
  });
});

describe("Rückrechnung vor dem ersten Tagesstand", () => {
  const monthly = new Map([
    [
      "A",
      [
        { date: "2026-08-03", close: 80, adjusted: 76 },
        { date: "2026-09-01", close: 90, adjusted: 87 },
        { date: "2026-10-01", close: 100, adjusted: 100 },
        { date: "2026-11-02", close: 100, adjusted: 100 },
      ],
    ],
    ["B", [{ date: "2026-10-01", close: 50, adjusted: 50 }]],
  ]);
  // Notiz in Dollar; im September gab es mehr Dollar je Euro.
  const fx = (_id: string, date: string) => (date.startsWith("2026-09") ? 1.25 : 1);
  const first = state("2026-11-20", 1700, { A: 10, B: 10 }, { A: 100, B: 50 });

  it("bewertet den Bestand des ersten Stands mit den Monatskursen, gestrichelt, und hält Titel vor ihrem ersten Kurs fest", () => {
    const points = portfolioHistory(input([first], { monthly, fx, from: "2026-09-01" }));
    expect(points.map((p) => [p.date, Math.round(p.valueEur), p.real])).toEqual([
      // A: 100 × 90/100 × 1/1,25 = 72 je Stück; B vor seinem ersten Kurs 50; Rest 200 € Bargeld.
      ["2026-09-30", 720 + 500 + 200, false],
      ["2026-10-31", 1000 + 500 + 200, false],
      ["2026-11-20", 1700, true],
    ]);
    const summary = summarize(points, null)!;
    expect(summary.realFrom).toBe("2026-11-20");
    // Mit Dividenden: 100 × 87/100 / 1,25 = 69,6 je Stück im September.
    expect(summary.performance).toBeCloseTo(1700 / (696 + 500 + 200) - 1);
    expect(summary.contributions).toEqual([{ id: "A", gainEur: expect.closeTo(304) }]);
    // Die Wertänderung ohne Dividenden (280 €) ist kein Abfluss: in der Rückrechnung gelten Dividenden als ausgezahlt.
    expect(summary.changeEur).toBeCloseTo(280);
    expect(summary.flowsEur).toBe(0);
  });

  it("schneidet Kennzahlen auf den Zeitraum zu und misst den größten Rückgang", () => {
    const points = portfolioHistory(
      input(
        [
          first,
          state("2026-11-21", 1360, { A: 10, B: 10 }, { A: 66, B: 50 }),
          state("2026-11-22", 1530, { A: 10, B: 10 }, { A: 83, B: 50 }),
        ],
        {
          monthly,
          fx,
          from: "2026-09-01",
        },
      ),
    );
    const summary = summarize(points, "2026-11-01")!;
    expect(summary.from).toBe("2026-11-20");
    expect(summary.maxDrawdown).toBeCloseTo(1360 / 1700 - 1);
    expect(summary.perYear).toBeNull();
    expect(summarize(points, "2027-01-01")).toBeNull();
  });
});

describe("benchmarkLine", () => {
  it("normiert den Index auf den ersten gezeigten Punkt und lässt Tage vor seinem Beginn leer", () => {
    const points = portfolioHistory(
      input([state("2026-11-20", 100, {}, {}), state("2026-11-21", 100, {}, {}), state("2026-11-23", 100, {}, {})]),
    );
    const bench = [
      { date: "2026-11-21", close: 50 },
      { date: "2026-11-22", close: 55 },
    ];
    expect(benchmarkLine(points, null, bench)).toEqual([null, null, null]);
    const line = benchmarkLine(points, "2026-11-21", bench);
    expect(line[0]).toBe(100);
    expect(line[1]).toBeCloseTo(110);
  });
});
