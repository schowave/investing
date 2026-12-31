import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Database } from "../data/db.ts";
import type { lookUpReport } from "../data/reportCheck.ts";
import { steadyYears, stock } from "../test/fixtures.ts";
import { consoleContext, type JobContext } from "./context.ts";
import { activeDataCheck, checkData, DATA_CHECK_SLOTS, dataCheckIds, enqueueDataChecks } from "./dataCheck.ts";

const TODAY = "2026-12-15";
const OTHER = { ...stock, id: "ZWEI.US" };

const lookUp =
  (eps: number, model = "gemini-3.8-flash"): typeof lookUpReport =>
  async () => ({
    figures: {
      found: true,
      document: "Geschäftsbericht 2025",
      documentUrl: null,
      sourceType: "annual_report",
      fiscalYearEnd: "2025-12-31",
      currency: "EUR",
      netIncomeMillions: null,
      dilutedSharesMillions: 100 / 1e6,
      basicSharesMillions: null,
      sharesOutstandingMillions: null,
      dilutedEps: eps,
      dividendDeclaredPerShare: 2,
      dividendPaidPerShare: null,
      dividendsPaidMillions: null,
      dividendCurrency: null,
      sharesPerDepositaryReceipt: null,
      remarks: null,
    },
    model,
    usage: { inputTokens: 10_000, outputTokens: 4000 },
  });

function prepared() {
  const db = new Database(":memory:");
  for (const title of [stock, OTHER]) {
    db.addStockIfMissing(title);
    db.saveFundamentals(title.id, steadyYears(), "eodhd");
    db.setListing(title.id, { marketCap: null, providerQuarter: null, lastReport: "2025-12-31" }, TODAY);
  }
  const lines: string[] = [];
  const ctx: JobContext = { ...consoleContext(db), today: TODAY, log: (line) => lines.push(line) };
  return { db, ctx, lines };
}

beforeEach(() => vi.stubEnv("GEMINI_API_KEY", "k"));
afterEach(() => vi.unstubAllEnvs());

describe("Daten nachprüfen", () => {
  it("bestätigt, was passt, meldet Widersprüche und die Kosten", async () => {
    const { ctx, lines } = prepared();
    const result = await checkData(ctx, [stock.id], lookUp(5.9));
    expect(result.ok).toBe(true);
    expect(result.summary).toMatch(/^1 von 1 Titeln bestätigt, mindestens .* laut Listenpreis$/);
    expect(lines[0]).toContain("bestätigt, Geschäftsbericht 2025");
    const wrong = await checkData(ctx, [stock.id, OTHER.id], lookUp(1, "unbekannt"));
    // Der erste ist schon bestätigt und wird nicht noch einmal gesucht.
    expect(wrong.summary).toBe("1 von 2 Titeln bestätigt, 1 widersprüchlich");
    expect(lines.join("\n")).toContain("Gewinn je Aktie 5,90 statt 1,00 EUR");
  });

  it("überspringt einen offenen Split und nennt fehlgeschlagene Titel", async () => {
    const { db, ctx, lines } = prepared();
    db.saveSplits(stock.id, [{ date: "2026-11-20", ratio: 8 }]);
    const failing = vi.fn(async () => {
      throw new Error("Gemini lieferte keine lesbaren Zahlen.");
    });
    const result = await checkData(ctx, [stock.id, OTHER.id, "FEHLT"], failing);
    // Zweimal für den einen Titel: sparsam, dann gründlich.
    expect(failing).toHaveBeenCalledTimes(2);
    expect(result).toEqual({ summary: "0 von 3 Titeln bestätigt, 2 fehlgeschlagen", ok: false });
    expect(lines.join("\n")).toMatch(/offen: .*Split vom 20\.11\.2026/);
    vi.stubEnv("GEMINI_API_KEY", "");
    expect((await checkData(ctx, [OTHER.id], failing)).ok).toBe(false);
    expect(failing).toHaveBeenCalledTimes(2);
  });

  it("teilt sich die Plätze mit anderen Läufen und lässt einen einzelnen Titel dazwischen", async () => {
    const { db, ctx } = prepared();
    const ids = Array.from({ length: DATA_CHECK_SLOTS + 4 }, (_, i) => `T${i}.US`);
    for (const id of [...ids, "EINZELN.US"]) {
      db.addStockIfMissing({ ...stock, id });
      db.saveFundamentals(id, steadyYears(), "eodhd");
      db.setListing(id, { marketCap: null, providerQuarter: null, lastReport: "2025-12-31" }, TODAY);
    }
    const order: string[] = [];
    let current = 0;
    let most = 0;
    const slow: typeof lookUpReport = async (title, year, thorough) => {
      order.push(title.id);
      most = Math.max(most, ++current);
      await new Promise((resolve) => setTimeout(resolve, 5));
      current--;
      return lookUp(5.9)(title, year, thorough);
    };
    const big = checkData(ctx, ids, slow);
    const single = checkData(ctx, ["EINZELN.US"], slow);
    expect((await single).summary).toContain("1 von 1");
    expect((await big).summary).toContain(`${ids.length} von ${ids.length}`);
    expect(most).toBe(DATA_CHECK_SLOTS);
    expect(order.indexOf("EINZELN.US")).toBe(DATA_CHECK_SLOTS);
  });

  it("stellt jeden Titel nur einmal ein und nichts ohne Schlüssel", () => {
    const { db } = prepared();
    expect(enqueueDataChecks(db, [stock.id, stock.id], TODAY)).toBe(1);
    expect(enqueueDataChecks(db, [stock.id, OTHER.id], TODAY)).toBe(1);
    expect(enqueueDataChecks(db, [stock.id, OTHER.id], TODAY)).toBe(0);
    expect(db.activeJobs().map(dataCheckIds)).toEqual([[stock.id], [OTHER.id]]);
    expect(activeDataCheck(db, [OTHER.id])?.args).toEqual({ ids: [OTHER.id] });
    expect(activeDataCheck(db, ["FEHLT"])).toBeNull();
    expect(dataCheckIds({ kind: "sync", args: {} })).toEqual([]);
    vi.stubEnv("GEMINI_API_KEY", "");
    expect(enqueueDataChecks(prepared().db, [stock.id], TODAY)).toBe(0);
  });
});
