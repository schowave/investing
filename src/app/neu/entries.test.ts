import { describe, expect, it } from "vitest";
import { NEWS, type NewsEntry, unreadNews, visibleNews } from "./entries.ts";

const entries: NewsEntry[] = [
  { date: "2026-12-21", title: "c", text: "" },
  { date: "2026-12-20", title: "b", text: "", admin: true },
  { date: "2026-12-01", title: "a", text: "" },
];

describe("Was ist neu", () => {
  it("zeigt Einträge für den Verwalter nur ihm", () => {
    expect(visibleNews(true, entries).map((e) => e.title)).toEqual(["c", "b", "a"]);
    expect(visibleNews(false, entries).map((e) => e.title)).toEqual(["c", "a"]);
  });

  it("zählt, was nach dem letzten Besuch kam, und für neue Nutzer ab ihrem ersten Tag", () => {
    expect(unreadNews(entries, "2026-12-20", "2026-01-01T00:00:00Z")).toBe(1);
    expect(unreadNews(entries, "2026-12-21", "2026-01-01T00:00:00Z")).toBe(0);
    expect(unreadNews(entries, null, "2026-12-20T08:00:00Z")).toBe(2);
    expect(unreadNews(entries, null, "2027-01-01T08:00:00Z")).toBe(0);
  });

  it("steht mit der neuesten zuerst und hat gültige Tage", () => {
    const dates = NEWS.map((e) => e.date);
    expect([...dates].sort().reverse()).toEqual(dates);
    for (const date of dates) expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
