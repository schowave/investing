import { describe, expect, it } from "vitest";
import { Database } from "../data/db.ts";
import { MODELS } from "../data/models.ts";
import {
  costLabel,
  FREE_SEARCHES,
  judgeCost,
  monthCost,
  nextPriceChange,
  priceOf,
  searchesFree,
  totalCost,
  usageCost,
} from "./judgeCost.ts";

const sample = (judgeIn: number, researchIn: number | null, model = "gemini-3.8-flash") => ({
  judgeModel: model,
  researchModel: researchIn === null ? null : model,
  usage: {
    judge: { inputTokens: judgeIn, outputTokens: 2_000 },
    research: researchIn === null ? null : { inputTokens: researchIn, outputTokens: 4_000, searches: 5 },
  },
});
const models = { judge: "gemini-3.8-flash", research: "gemini-3.8-flash" };

describe("Kostenschätzung vor dem Einstufen", () => {
  it("nimmt den Preis, der am Tag gilt, und kennt den nächsten Wechsel", () => {
    expect(priceOf("gemini-3.8-flash", "2026-12-20")).toMatchObject({ input: 0.75, output: 3.75 });
    expect(priceOf("gemini-3.8-flash", "2027-01-01")).toMatchObject({ input: 1.5, output: 7.5 });
    expect(priceOf("gemini-helium", "2026-12-31", true)).toMatchObject({ input: 1.5, output: 7.5, search: 0 });
    expect(priceOf("jev-latest", "2026-12-20")).toBeNull();
    expect(nextPriceChange("gemini-3.8-flash", "2026-12-20")).toBe("2027-01-01");
    expect(nextPriceChange("gemini-3.8-flash", "2027-01-01")).toBeNull();
  });

  it("rechnet je Titel mit dem Median der Messungen desselben Modells", () => {
    const cost = judgeCost(
      [sample(40_000, 100_000), sample(60_000, null), sample(50_000, 120_000), sample(999_999, 999_999, "gemini-3.5-flash-lite")],
      models,
      "2026-12-20",
    );
    // Einstufer: 50.000 × 0,75 + 2.000 × 3,75 je Million = 0,045 $; Recherche: Median 110.000 Tokens, 4.000 aus, 5 Suchen.
    expect(cost.judge).toBeCloseTo(0.045, 9);
    expect(cost.research).toBeCloseTo((110_000 * 0.75 + 4_000 * 3.75) / 1e6 + 5 * 0.014, 9);
    expect(cost.samples).toBe(3);
    expect(judgeCost([], models, "2026-12-20")).toEqual({ judge: null, research: null, samples: 0 });
    expect(judgeCost([sample(1, 1)], { judge: "jev-latest", research: "gemini-3.8-flash" }, "2026-12-20").judge).toBeNull();
  });

  it("summiert für einen Lauf und bleibt ohne Messung offen", () => {
    const cost = { judge: 0.05, research: 0.1, samples: 3 };
    expect(totalCost(cost, 10, 4)).toBeCloseTo(0.9, 9);
    expect(totalCost(cost, 0, 0)).toBe(0);
    expect(totalCost({ judge: 0.05, research: null, samples: 1 }, 10, 4)).toBeNull();
    expect(totalCost({ judge: 0.05, research: null, samples: 1 }, 10, 0)).toBeCloseTo(0.5, 9);
    expect(totalCost({ judge: null, research: null, samples: 0 }, 3, 0)).toBeNull();
  });

  it("misst die Kosten einer Einstufung und schreibt Beträge lesbar", () => {
    const { usage } = sample(50_000, 100_000);
    expect(usageCost(usage, { judge: "gemini-3.8-flash", research: "gemini-3.8-flash" }, "2026-12-20")).toBeCloseTo(0.045 + 0.16, 9);
    expect(usageCost(usage, { judge: "jev-latest", research: null }, "2026-12-20")).toBeNull();
    expect(usageCost(null, models, "2026-12-20")).toBeNull();
    expect(usageCost({ judge: null, research: null }, { judge: "jev-latest", research: null }, "2026-12-20")).toBe(0);
    expect(costLabel(0.045)).toBe("4,5 Cent");
    expect(costLabel(0.45)).toBe("45 Cent");
    expect(costLabel(2.5)).toBe("2,50 $");
    expect(costLabel(0.996)).toBe("1,00 $");
    expect(costLabel(0.0996)).toBe("10 Cent");
  });

  it("rechnet freie Suchen nicht", () => {
    const { usage } = sample(50_000, 100_000);
    expect(usageCost(usage, models, "2026-12-20", true)).toBeCloseTo(0.045 + 0.09, 9);
    expect(priceOf("claude-opus-5-5", "2026-12-20", true)?.search).toBe(0.01);
  });

  it("summiert den Monat je Zweck und berechnet Suchen erst über der Freimenge", () => {
    const db = new Database(":memory:");
    expect(monthCost(db, "2027-01-15")).toEqual({ usd: 0, purposes: [], searches: 0, since: null });
    const call = { model: "gemini-3.8-flash", inputTokens: 1_000_000, outputTokens: 0, searches: 10 };
    db.saveModelCall({ ...call, at: "2026-12-31T10:00:00Z", purpose: "daten" });
    db.saveModelCall({ ...call, at: "2027-01-02T10:00:00Z", purpose: "daten", inputTokens: 500_000 });
    db.saveModelCall({ ...call, at: "2027-01-03T10:00:00Z", purpose: "recherche" });
    db.saveModelCall({ ...call, at: "2027-01-04T10:00:00Z", purpose: "daten", model: "unbekannt" });
    const january = monthCost(db, "2027-01-15");
    expect(january).toMatchObject({ searches: 30, since: "2027-01-02" });
    expect(january.purposes).toEqual([
      { purpose: "recherche", usd: 1.5 },
      { purpose: "daten", usd: 0.75 },
    ]);
    expect(january.usd).toBeCloseTo(2.25, 9);
    expect(searchesFree(db, "2027-01-15")).toBe(true);
    db.saveModelCall({ ...call, at: "2027-01-05T10:00:00Z", purpose: "recherche", inputTokens: 0, searches: FREE_SEARCHES });
    expect(monthCost(db, "2027-01-15").usd).toBeCloseTo(2.25 + 30 * 0.014, 9);
    expect(searchesFree(db, "2027-01-15")).toBe(false);
  });

  it("rechnet Claude mit bezahlten Suchen und Haiku bei langer Eingabe zum höheren Preis", () => {
    const db = new Database(":memory:");
    const call = { at: "2027-01-02T10:00:00Z", purpose: "recherche" as const, outputTokens: 0, searches: 10 };
    db.saveModelCall({ ...call, model: "claude-opus-5-6", inputTokens: 1_000_000 });
    db.saveModelCall({ ...call, model: "claude-haiku-5-5", inputTokens: 100_000, searches: 0 });
    db.saveModelCall({ ...call, model: "claude-haiku-5-5", inputTokens: 200_000, searches: 0 });
    const cost = monthCost(db, "2027-01-15");
    // 4 $ und zehn Suchen zu 1 Cent; 0,1 Mio. × 0,10 $; 0,2 Mio. × 0,50 $. Die freien Suchen gibt es nur bei Google.
    expect(cost.usd).toBeCloseTo(4 + 0.1 + 0.01 + 0.1, 9);
    expect(cost.searches).toBe(0);
  });

  it("kennt den Preis jedes wählbaren Modells außer Jev", () => {
    expect(MODELS.filter((m) => priceOf(m.id, "2027-01-01") === null).map((m) => m.id)).toEqual(["jev-latest"]);
  });
});
