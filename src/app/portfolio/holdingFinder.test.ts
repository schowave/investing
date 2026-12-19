import { describe, expect, it } from "vitest";
import { matchHoldings } from "./holdingFinder.tsx";

const options = [
  { id: "ADBE.US", name: "Adobe Inc." },
  { id: "III.LSE", name: "3i Group" },
  { id: "SLM.US", name: "SLM Corp" },
];

describe("matchHoldings", () => {
  it("findet nach Name oder Symbol, ohne auf Groß- und Kleinschreibung zu achten", () => {
    expect(matchHoldings(options, "adobe").map((o) => o.id)).toEqual(["ADBE.US"]);
    expect(matchHoldings(options, "lse").map((o) => o.id)).toEqual(["III.LSE"]);
    expect(matchHoldings(options, ".us").map((o) => o.id)).toEqual(["ADBE.US", "SLM.US"]);
  });

  it("schlägt erst ab zwei Zeichen vor und höchstens so viele wie verlangt", () => {
    expect(matchHoldings(options, "a")).toEqual([]);
    expect(matchHoldings(options, ".us", 1)).toHaveLength(1);
  });
});
