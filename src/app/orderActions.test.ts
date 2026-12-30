import { beforeEach, describe, expect, it, vi } from "vitest";
import { Credentials } from "../data/credentials.ts";
import { Database } from "../data/db.ts";
import { openOrders } from "../portfolio/openOrders.ts";
import { loadPortfolio } from "../portfolio/portfolioRun.ts";
import { stock } from "../test/fixtures.ts";
import { ADMIN, signInAs } from "../test/session.ts";

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${decodeURIComponent(url)}`);
  },
  forbidden: () => {
    throw new Error("forbidden");
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/headers", async () => {
  const { cookieStore } = await import("../test/session.ts");
  return { cookies: async () => cookieStore(new Map()), headers: async () => new Headers() };
});
let db: Database;
vi.mock("./server.ts", () => ({ database: () => db, credentials: () => new Credentials(db) }));

const { executeOrder, passOrder, revertOrder } = await import("./orderActions.ts");

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};
const TODAY = new Date().toISOString().slice(0, 10);
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);

let id: number;
/** Dividendenrendite: A und B zahlen und gehören mit je 10 % ins Ziel, C zahlt nichts und wird verkauft. */
beforeEach(() => {
  vi.unstubAllEnvs();
  signInAs(ADMIN, true);
  db = new Database(":memory:");
  const user = db.signIn(ADMIN, true).id;
  for (const stockId of ["A.DE", "B.DE", "C.DE"]) {
    db.addStockIfMissing({ ...stock, id: stockId, priceCurrency: "EUR", reportingCurrency: "EUR", priceDivisor: 1 });
    db.setWatched("dividendenrendite", stockId, true, user);
    db.saveManualPrice(stockId, TODAY, 50);
    db.saveDividends(stockId, stockId === "C.DE" ? [] : [{ date: daysAgo(30), value: 2, currency: "EUR", period: "" }]);
  }
  id = db.createPortfolio("Depot", "top10", "comdirect", {}, "dividendenrendite", undefined, undefined, user);
  db.setCash(id, 20_000);
  db.setHolding(id, "C.DE", 100);
  db.setHoldingCost(id, "C.DE", 3000);
});

const open = () => openOrders(db, db.portfolio(id)!.userId, TODAY).map((o) => `${o.action} ${o.stockId}`);
const fields = (extra: Record<string, string> = {}) => form({ stueck: "50", kurs: "50", gebuehr: "9,90", bestand: "0", ...extra });

describe("Aufträge (Spezifikation 6.4)", () => {
  it("bucht einen Kauf mit Barbestand, Einstand und Protokoll und nimmt ihn zurück", async () => {
    expect(open()).toEqual(["verkaufen C.DE", "kaufen A.DE", "kaufen B.DE"]);
    await expect(executeOrder(id, "A.DE", "kaufen", fields())).rejects.toThrow(`redirect:/portfolio/${id}?auftrag=1`);
    expect(db.holdings(id).get("A.DE")).toBe(50);
    expect(db.holdingCosts(id).get("A.DE")).toBe(2500);
    expect(db.portfolio(id)).toMatchObject({ cashEur: 17_490.1, confirmedAt: expect.any(String) });
    expect(db.orders(id)[0]).toMatchObject({
      status: "ausgeführt",
      proposedEur: 2500,
      feeEur: 9.9,
      metric: 0.04,
      rank: 1,
      strategyVersion: "1.3",
    });
    expect(open()).toEqual(["verkaufen C.DE", "kaufen B.DE"]);
    await expect(revertOrder(id, 1)).rejects.toThrow("zurueck=1");
    expect(db.holdings(id).has("A.DE")).toBe(false);
    expect(db.holdingCosts(id).has("A.DE")).toBe(false);
    expect(db.portfolio(id)!.cashEur).toBe(20_000);
    expect(db.orders(id)).toEqual([]);
  });

  it("senkt beim Teilverkauf den Einstand anteilig und entfernt die Position beim ganzen", async () => {
    await expect(executeOrder(id, "C.DE", "verkaufen", fields({ stueck: "25", bestand: "100" }))).rejects.toThrow("auftrag=1");
    expect(db.holdings(id).get("C.DE")).toBe(75);
    expect(db.holdingCosts(id).get("C.DE")).toBe(2250);
    await expect(executeOrder(id, "C.DE", "verkaufen", fields({ stueck: "75", bestand: "75" }))).rejects.toThrow("auftrag=2");
    expect(db.holdings(id).has("C.DE")).toBe(false);
    // Die ältere Buchung lässt sich erst zurücknehmen, wenn die jüngere zurück ist.
    await expect(revertOrder(id, 1)).rejects.toThrow("Bestand hat sich seit der Buchung geändert");
    await expect(revertOrder(id, 2)).rejects.toThrow("zurueck=1");
    await expect(revertOrder(id, 1)).rejects.toThrow("zurueck=1");
    expect(db.holdings(id).get("C.DE")).toBe(100);
    expect(db.holdingCosts(id).get("C.DE")).toBe(3000);
    expect(db.portfolio(id)!.cashEur).toBe(20_000);
  });

  it("bucht nicht doppelt, nicht mehr als gehalten und keine unbrauchbaren Zahlen", async () => {
    await expect(executeOrder(id, "A.DE", "kaufen", fields())).rejects.toThrow("auftrag=1");
    await expect(executeOrder(id, "A.DE", "kaufen", fields())).rejects.toThrow("inzwischen geändert");
    await expect(executeOrder(id, "C.DE", "verkaufen", fields({ stueck: "101", bestand: "100" }))).rejects.toThrow("Mehr verkauft");
    await expect(executeOrder(id, "B.DE", "kaufen", fields({ stueck: "0" }))).rejects.toThrow("Stück: bitte mehr als 0");
    await expect(executeOrder(id, "B.DE", "kaufen", fields({ kurs: "abc" }))).rejects.toThrow("Kurs: bitte eine Zahl");
    await expect(executeOrder(id, "B.DE", "halten", fields())).rejects.toThrow("Diesen Vorschlag gibt es nicht");
    await expect(executeOrder(id, "X.DE", "kaufen", fields())).rejects.toThrow("Diesen Vorschlag gibt es nicht");
    expect(db.orders(id)).toHaveLength(1);
  });

  it("lässt den Barbestand nicht unter 0 fallen und gibt beim Zurücknehmen nur zurück, was abging", async () => {
    db.setCash(id, 1000);
    await expect(executeOrder(id, "A.DE", "kaufen", fields({ gebuehr: "" }))).rejects.toThrow("auftrag=1");
    expect(db.portfolio(id)!.cashEur).toBe(0);
    await expect(revertOrder(id, 1)).rejects.toThrow("zurueck=1");
    expect(db.portfolio(id)!.cashEur).toBe(1000);
  });

  it("nimmt einen Verkauf, dessen Erlös ausgegeben ist, erst nach dem Kauf zurück", async () => {
    db.setCash(id, 0);
    await expect(executeOrder(id, "C.DE", "verkaufen", fields({ stueck: "100", bestand: "100", gebuehr: "0" }))).rejects.toThrow(
      "auftrag=1",
    );
    await expect(executeOrder(id, "A.DE", "kaufen", fields({ stueck: "100", gebuehr: "0" }))).rejects.toThrow("auftrag=2");
    expect(db.portfolio(id)!.cashEur).toBe(0);
    await expect(revertOrder(id, 1)).rejects.toThrow("Nimm zuerst die spätere Buchung zurück");
    await expect(revertOrder(id, 2)).rejects.toThrow("zurueck=1");
    await expect(revertOrder(id, 1)).rejects.toThrow("zurueck=1");
    expect(db.portfolio(id)!.cashEur).toBe(0);
    expect(db.holdings(id)).toEqual(new Map([["C.DE", 100]]));
  });

  it("nimmt von Kauf, Verkauf und Kauf derselben Aktie nur den letzten zurück", async () => {
    await expect(executeOrder(id, "A.DE", "kaufen", fields())).rejects.toThrow("auftrag=1");
    await expect(executeOrder(id, "A.DE", "verkaufen", fields({ bestand: "50" }))).rejects.toThrow("auftrag=2");
    await expect(executeOrder(id, "A.DE", "kaufen", fields())).rejects.toThrow("auftrag=3");
    await expect(revertOrder(id, 1)).rejects.toThrow("Nimm zuerst die spätere Buchung zurück");
    expect(db.holdings(id).get("A.DE")).toBe(50);
  });

  it("nimmt nach einer Übernahme aus wikifolio keine Buchung mehr zurück", async () => {
    await expect(executeOrder(id, "A.DE", "kaufen", fields())).rejects.toThrow("auftrag=1");
    db.replaceWithWikifolio(id, { cashEur: 10, holdings: new Map([["A.DE", 50]]), unmatched: [], syncedAt: `${TODAY}T01:00:00Z` });
    await expect(revertOrder(id, 1)).rejects.toThrow("Bestand hat sich seit der Buchung geändert");
    expect(db.portfolio(id)!.cashEur).toBe(10);
  });

  it("nimmt nach einem neu gespeicherten Bestand keine Buchung mehr zurück", async () => {
    await expect(executeOrder(id, "A.DE", "kaufen", fields())).rejects.toThrow("auftrag=1");
    db.confirmHoldings(id);
    await expect(revertOrder(id, 1)).rejects.toThrow("Bestand hat sich seit der Buchung geändert");
    expect(db.holdings(id).get("A.DE")).toBe(50);
  });

  it("übergeht einen Vorschlag mit Grund und zeigt ihn wieder", async () => {
    await expect(passOrder(id, "B.DE", "kaufen", form({ grund: " warte noch " }))).rejects.toThrow("auftrag=1");
    expect(db.orders(id)[0]).toMatchObject({ status: "übergangen", note: "warte noch", proposedEur: 2500, undo: null });
    expect(open()).toEqual(["verkaufen C.DE", "kaufen A.DE"]);
    await expect(passOrder(id, "B.DE", "verkaufen", form({}))).rejects.toThrow("nicht mehr");
    await expect(passOrder(id, "B.DE", "kaufen", form({ grund: "x".repeat(201) }))).rejects.toThrow("zu lang");
    await expect(revertOrder(id, 1)).rejects.toThrow("zurueck=1");
    expect(open()).toContain("kaufen B.DE");
    // Ein unbekannter Eintrag ändert nichts.
    await expect(revertOrder(id, 99)).rejects.toThrow("zurueck=1");
  });

  it("rührt Musterportfolios, fremde Portfolios und einen Bestand aus wikifolio nicht an", async () => {
    const user = db.portfolio(id)!.userId;
    const model = db.createPortfolio("Muster", "top10", "muster", {}, "dividendenrendite", 10_000, TODAY, user);
    await expect(executeOrder(model, "A.DE", "kaufen", fields())).rejects.toThrow("Musterportfolio");
    const stranger = db.createPortfolio("Fremd", "top10", "hand", {}, "dividendenrendite", undefined, undefined, 99);
    await expect(executeOrder(stranger, "A.DE", "kaufen", fields())).rejects.toThrow("redirect:/portfolio");
    vi.stubEnv("CREDENTIALS_KEY", Buffer.alloc(32, 1).toString("base64"));
    new Credentials(db).save(user, "wikifolio", { clientApiKey: "a", userApiKey: "b" });
    const wiki = db.createPortfolio(
      "Wiki",
      "top10",
      "wikifolio",
      { wikifolio: "WF000001" },
      "dividendenrendite",
      undefined,
      undefined,
      user,
    );
    await expect(executeOrder(wiki, "A.DE", "kaufen", fields())).rejects.toThrow("Der Bestand kommt aus wikifolio");
    expect(loadPortfolio(db, db.portfolio(wiki)!, TODAY).holdings.size).toBe(0);
  });
});
