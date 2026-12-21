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
  it("rechnet einen Split zwischen zwei Ständen um, statt einen Verlust zu zeigen", () => {
    // 1:4-Split, der Wert bleibt gleich; vorher fiel die Performance auf 25.
    const points = portfolioHistory(
      input([state("2026-11-01", 1000, { A: 10 }, { A: 100 }), state("2026-11-02", 1000, { A: 40 }, { A: 25 })], {
        splits: new Map([["A", [{ date: "2026-11-02", ratio: 4 }]]]),
      }),
    );
    const summary = summarize(points, null)!;
    expect(summary.performance).toBeCloseTo(0);
    expect(summary).toMatchObject({ gainEur: 0, flowsEur: 0, maxDrawdown: 0, jumps: [] });
  });

  it("zählt einen Split auch, wenn der Bestand erst später nachgezogen wird, und den Nachtrag als Zufluss", () => {
    const points = portfolioHistory(
      input(
        [
          state("2026-11-01", 1000, { A: 10 }, { A: 100 }),
          // Kurs schon geteilt, Stückzahl noch alt: Wert scheinbar 250 €.
          state("2026-11-02", 250, { A: 10 }, { A: 25 }),
          state("2026-11-03", 1000, { A: 40 }, { A: 25 }),
        ],
        { splits: new Map([["A", [{ date: "2026-11-02", ratio: 4 }]]]) },
      ),
    );
    expect(points.map((p) => p.index)).toEqual([100, 100, 100]);
  });

  it("zählt einen Split erst, wenn der Kurs des Stands ihn zeigt (Kurs vom Vortag)", () => {
    // 50 % bar, 10 Stück zu 100; Split 1:2 am 02.11., der Stand vom 02.11. trägt noch den Kurs vom Vortag.
    const points = portfolioHistory(
      input(
        [
          state("2026-11-01", 2000, { A: 10 }, { A: 100 }),
          state("2026-11-02", 2000, { A: 10 }, { A: 100 }),
          state("2026-11-03", 1500, { A: 10 }, { A: 50 }),
        ],
        { splits: new Map([["A", [{ date: "2026-11-02", ratio: 2 }]]]) },
      ),
    );
    expect(points.map((p) => p.index)).toEqual([100, 100, 100]);
    expect(summarize(points, null)).toMatchObject({ gainEur: 0, flowsEur: -500, jumps: [] });
  });

  it("ersetzt kurze Ausreißer und rechnet die Stückzahl nach dem Split um (SNDK um den 8:1-Split)", () => {
    // 100.000 € übrige Anlagen. 19.11.: richtig (3 Stück zu 706 €, 755 $). 20.11. und 23.11.: Kurs das Achtfache, am 23.11.
    // schon mit 24 Stück. Ab 25.11. stimmig (24 Stück zu 71 €).
    const rest = 100_000;
    const points = portfolioHistory(
      input(
        [
          state("2026-11-19", rest + 3 * 706, { A: 3 }, { A: 706 }),
          state("2026-11-20", rest + 3 * 5496, { A: 3 }, { A: 5496 }),
          state("2026-11-23", rest + 24 * 5496, { A: 24 }, { A: 5496 }),
          state("2026-11-25", rest + 24 * 71, { A: 24 }, { A: 71 }),
        ],
        { splits: new Map([["A", [{ date: "2026-11-20", ratio: 8 }]]]) },
      ),
    );
    expect(points.map((p) => Math.round(p.valueEur))).toEqual([rest + 2118, rest + 2118, rest + 2118, rest + 1704]);
    const summary = summarize(points, null)!;
    expect(summary.gainEur).toBeCloseTo(1704 - 2118);
    expect(summary.flowsEur).toBeCloseTo(0);
    expect(summary.jumps).toEqual([
      { id: "A", date: "2026-11-20" },
      { id: "A", date: "2026-11-23" },
    ]);
  });

  it("lässt alte Werte stehen, wenn ein Split nie in die Stückzahl nachgetragen wurde", () => {
    const points = portfolioHistory(
      input([state("2026-11-01", 1000, { A: 10 }, { A: 100 }), state("2026-11-03", 500, { A: 10 }, { A: 50 })], {
        splits: new Map([["A", [{ date: "2026-11-02", ratio: 2 }]]]),
      }),
    );
    expect(points.map((p) => p.valueEur)).toEqual([1000, 500]);
    expect(summarize(points, null)).toMatchObject({ gainEur: 0, flowsEur: -500 });
  });

  it("hält einen Kurs, der um das Verhältnis eines Splits steigt, für einen Fehler, nicht für einen Split", () => {
    const points = portfolioHistory(
      input([state("2026-11-18", 2100, { A: 3 }, { A: 700 }), state("2026-11-19", 18_300, { A: 3 }, { A: 6100 })], {
        splits: new Map([["A", [{ date: "2026-11-20", ratio: 8 }]]]),
      }),
    );
    expect(points.at(-1)!.index).toBe(100);
    expect(summarize(points, null)!.jumps).toEqual([{ id: "A", date: "2026-11-19" }]);
  });

  it("lässt einen großen Sprung über eine lange Lücke als echt gelten", () => {
    const points = portfolioHistory(
      input([state("2026-01-01", 1000, { A: 10 }, { A: 100 }), state("2026-03-01", 3000, { A: 10 }, { A: 300 })]),
    );
    expect(points.at(-1)!.index).toBeCloseTo(300);
    expect(summarize(points, null)!.jumps).toEqual([]);
  });

  it("ersetzt einen Kurs, der kurz falsch ist, durch den davor, auch im Wert", () => {
    const points = portfolioHistory(
      input([
        state("2026-11-18", 18_000, { A: 3 }, { A: 6000 }),
        state("2026-11-19", 2_100, { A: 3 }, { A: 700 }),
        state("2026-11-20", 18_300, { A: 3 }, { A: 6100 }),
      ]),
    );
    expect(points.map((p) => p.valueEur)).toEqual([18_000, 18_000, 18_300]);
    const summary = summarize(points, null)!;
    expect(summary).toMatchObject({ gainEur: 300, flowsEur: 0, jumps: [{ id: "A", date: "2026-11-19" }] });
  });

  it("wertet einen bleibenden Sprung binnen einer Woche als Datenfehler, nicht als Gewinn", () => {
    const points = portfolioHistory(
      input([
        state("2026-11-18", 1000, { A: 10 }, { A: 100 }),
        state("2026-11-19", 300, { A: 10 }, { A: 30 }),
        state("2026-11-28", 310, { A: 10 }, { A: 31 }),
      ]),
    );
    expect(points.map((p) => p.index)).toEqual([100, 100, expect.closeTo((100 * 31) / 30, 9)]);
    expect(summarize(points, null)!.jumps).toEqual([{ id: "A", date: "2026-11-19" }]);
  });

  it("zählt Dividenden je heutiger Aktie mit der Stückzahl von damals und den Splits seither", () => {
    // Dividende 1 € je heutiger Aktie; nach einem späteren 1:2-Split war eine Aktie von damals zwei heutige.
    const points = portfolioHistory(
      input([state("2026-06-01", 1000, { A: 10 }, { A: 100 }), state("2026-06-30", 1000, { A: 10 }, { A: 100 })], {
        dividends: new Map([["A", [{ date: "2026-06-15", eur: 1 }]]]),
        splits: new Map([["A", [{ date: "2026-09-01", ratio: 2 }]]]),
      }),
    );
    expect(points.at(-1)!.dividendsEur).toBeCloseTo(20);
  });

  it("beginnt beim ersten Stand mit Wert, wenn das Portfolio zuerst leer gespeichert wurde", () => {
    const points = portfolioHistory(
      input(
        [
          state("2026-11-23", 0, {}, {}),
          state("2026-11-24", 1000, { A: 10 }, { A: 100 }),
          state("2026-11-25", 1100, { A: 10 }, { A: 110 }),
        ],
        {
          monthly: new Map([
            [
              "A",
              [
                { date: "2026-10-01", close: 90, adjusted: 90 },
                { date: "2026-11-02", close: 100, adjusted: 100 },
              ],
            ],
          ]),
        },
      ),
    );
    expect(points[0]).toMatchObject({ date: "2026-10-31", real: false, valueEur: 900 });
    const summary = summarize(points, "2026-11-24")!;
    expect(summary).toMatchObject({ flowsEur: 0, gainEur: 100 });
  });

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
