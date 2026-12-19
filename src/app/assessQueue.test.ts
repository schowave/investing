import { describe, expect, it } from "vitest";
import { assessQueue, nextToAssess } from "./assessQueue.ts";

const row = (id: string) => ({ stock: { id, name: `Titel ${id}` } });

describe("assessQueue", () => {
  it("nimmt erst die vielversprechenden, dann die übrigen offenen, dann die zu prüfenden, jeden einmal", () => {
    const work = { promising: [row("b")], incomplete: [row("a"), row("b")], toReview: [row("c")] };
    expect(assessQueue(work).map((r) => r.stock.id)).toEqual(["b", "a", "c"]);
  });
});

describe("nextToAssess", () => {
  const work = { promising: [row("a")], incomplete: [row("a"), row("b")], toReview: [row("c")] };

  it("überspringt den gerade bewerteten Titel", () => {
    expect(nextToAssess(work, "a")?.stock.id).toBe("b");
  });

  it("nimmt den ersten offenen, wenn der Titel selbst nicht offen ist", () => {
    expect(nextToAssess(work, "x")?.stock.id).toBe("a");
  });

  it("geht vorwärts, auch wenn ein früherer Titel offen geblieben ist", () => {
    expect(nextToAssess(work, "b")?.stock.id).toBe("c");
  });

  it("liefert nach dem letzten oder dem einzigen Titel nichts", () => {
    expect(nextToAssess(work, "c")).toBeUndefined();
    expect(nextToAssess({ promising: [], incomplete: [row("a")], toReview: [] }, "a")).toBeUndefined();
  });
});
