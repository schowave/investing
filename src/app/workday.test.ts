import { describe, expect, it } from "vitest";
import { DAILY, MAX_DAILY_CLICKS, overBudget } from "./workday.ts";

const handle = DAILY.find((h) => h.id === "zahlen")!;

describe("overBudget", () => {
  it("lässt einen Weg innerhalb der Grenzen durch, am Telefon mit eigenen", () => {
    expect(overBudget(handle, { clicks: 1, screens: 0, path: [] }, false)).toBeNull();
    expect(overBudget(handle, { clicks: 2, screens: 0, path: [] }, true)).toBeNull();
  });

  it("nennt, was zu lang ist", () => {
    expect(overBudget(handle, { clicks: 2, screens: 0, path: [] }, false)).toBe("2 Klicks statt höchstens 1");
    expect(overBudget(handle, { clicks: 1, screens: 1, path: [] }, false)).toBe("1 Bildschirme scrollen statt höchstens 0");
    expect(overBudget(handle, undefined, false)).toBe("nicht gefunden");
  });
});

describe("DAILY", () => {
  it("hat jeden Handgriff einmal und bleibt als Tag unter der Summe der Einzelgrenzen", () => {
    expect(new Set(DAILY.map((h) => h.id)).size).toBe(DAILY.length);
    expect(MAX_DAILY_CLICKS).toBeLessThanOrEqual(DAILY.reduce((sum, h) => sum + h.clicksPhone, 0));
  });
});
