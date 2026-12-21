import { describe, expect, it, vi } from "vitest";
import { Database } from "../../data/db.ts";

const db = new Database(":memory:");
vi.mock("../server.ts", () => ({ database: () => db }));
// Der erste Nutzer fragt; seine Watchlist kommt zuerst, die eines anderen zählt nicht.
vi.mock("../session.ts", () => ({ userId: async () => 1 }));
const { GET } = await import("./route.ts");

const base = {
  sector: "Tabak",
  region: "Europa",
  country: "GB",
  reportingCurrency: "GBP",
  priceCurrency: "GBP",
  priceDivisor: 100,
  foundedYear: null,
  isFinancial: false,
};
db.addStockIfMissing({ ...base, id: "IMB.LSE", name: "Imperial Brands", watched: false });
db.addStockIfMissing({ ...base, id: "BATS.LSE", name: "British American Tobacco", watched: true });
db.setIsin("IMB.LSE", "GB0004544929");

const ask = async (q: string) => (await GET(new Request(`http://localhost/suche?q=${encodeURIComponent(q)}`))).json();

describe("/suche", () => {
  it("schlägt Titel nach Name, Symbol und ISIN vor, Watchlist zuerst", async () => {
    expect(await ask("lse")).toEqual([
      { id: "BATS.LSE", name: "British American Tobacco", isin: null, watched: true },
      { id: "IMB.LSE", name: "Imperial Brands", isin: "GB0004544929", watched: false },
    ]);
    expect((await ask("GB000454")).map((s: { id: string }) => s.id)).toEqual(["IMB.LSE"]);
  });

  it("antwortet erst ab zwei Zeichen", async () => {
    expect(await ask("i")).toEqual([]);
    expect(await (await GET(new Request("http://localhost/suche"))).json()).toEqual([]);
  });
});
