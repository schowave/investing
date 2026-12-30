import { describe, expect, it } from "vitest";
import { fxPerEur, majorCurrency, parseEcbHistory, withExtraCurrencies, withoutSpikes, yahooFxSymbol } from "./fx.ts";

const XML = `<?xml version="1.0"?><gesmes:Envelope><Cube>
<Cube time='2026-11-20'><Cube currency='USD' rate='1.1000'/><Cube currency='GBP' rate='0.8400'/></Cube>
<Cube time='2026-11-18'><Cube currency='USD' rate='1.0500'/><Cube currency='GBP' rate='0.8300'/></Cube>
</Cube></gesmes:Envelope>`;

describe("EZB-Historie", () => {
  const history = parseEcbHistory(XML);

  it("liest alle Tage je Währung aufsteigend", () => {
    expect(history.get("USD")).toEqual([
      { date: "2026-11-18", rate: 1.05 },
      { date: "2026-11-20", rate: 1.1 },
    ]);
  });

  it("nimmt den Kurs des Tages oder den letzten davor", () => {
    expect(fxPerEur(history, "USD", "2026-11-20")).toBe(1.1);
    expect(fxPerEur(history, "USD", "2026-11-19")).toBe(1.05);
    expect(fxPerEur(history, "USD", "2026-11-30")).toBe(1.1);
  });

  it("liefert für den Euro 1 und für Unterwährungen den Kurs der Hauptwährung", () => {
    expect(fxPerEur(history, "EUR", "2026-11-20")).toBe(1);
    expect(fxPerEur(history, "GBX", "2026-11-20")).toBe(0.84);
  });

  it("liefert null ohne Kurs, vor dem ersten Tag und bei zu altem Kurs", () => {
    expect(fxPerEur(history, "TWD", "2026-11-20")).toBeNull();
    expect(fxPerEur(history, "USD", "2026-11-01")).toBeNull();
    expect(fxPerEur(history, "USD", "2026-12-31")).toBeNull();
    expect(fxPerEur(history, "USD", "2026-12-31", 60)).toBe(1.1);
  });

  it("überspringt einzelne Währungen ohne Kurs, statt alles zu verwerfen", () => {
    const partial = parseEcbHistory(
      "<Cube time='2026-11-20'><Cube currency='USD' rate='1.1'/><Cube currency='BGN' rate='N/A'/><Cube currency='XYZ' rate='-1'/></Cube>",
    );
    expect([...partial.keys()]).toEqual(["USD"]);
  });

  it("wirft bei leerem Inhalt und bei einem unbrauchbaren Datum", () => {
    expect(() => parseEcbHistory("<xml/>")).toThrow(/keine Kurse/);
    expect(() => parseEcbHistory("<Cube time='gestern'><Cube currency='USD' rate='1'/></Cube>")).toThrow();
  });
});

describe("Währungen ohne EZB-Reihe", () => {
  const history = parseEcbHistory(XML);

  it("ergänzt fehlende Währungen und lässt die Reihen der EZB stehen", () => {
    const merged = withExtraCurrencies(history, [
      ["KZT", [{ date: "2026-11-19", rate: 540 }]],
      ["USD", [{ date: "2026-11-19", rate: 9 }]],
      ["GEL", []],
    ]);
    expect(fxPerEur(merged, "KZT", "2026-11-20")).toBe(540);
    expect(fxPerEur(merged, "USD", "2026-11-19")).toBe(1.05);
    expect(merged.has("GEL")).toBe(false);
    expect(history.has("KZT")).toBe(false);
  });

  it("verwirft einen Tag, der ausreißt und zurückspringt, und behält eine Abwertung, die bleibt", () => {
    const day = (n: number, close: number) => ({ date: `2026-11-${String(n).padStart(2, "0")}`, close });
    expect(withoutSpikes([day(1, 500), day(2, 5), day(3, 510)]).map((p) => p.rate)).toEqual([500, 510]);
    expect(withoutSpikes([day(1, 370), day(2, 800), day(3, 810)]).map((p) => p.rate)).toEqual([370, 800, 810]);
    expect(withoutSpikes([day(1, 500), day(2, 900)]).map((p) => p.rate)).toEqual([500, 900]);
  });

  it("nennt Hauptwährung und Kürzel der Reihe", () => {
    expect(majorCurrency("GBX")).toBe("GBP");
    expect(majorCurrency("KZT")).toBe("KZT");
    expect(yahooFxSymbol("KZT")).toBe("EURKZT=X");
  });
});
