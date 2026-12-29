import { describe, expect, it } from "vitest";
import { Database } from "../data/db.ts";
import { eodhdIdOf } from "../data/yahoo.ts";
import { fakeEodhd } from "../test/eodhd.ts";
import { stock } from "../test/fixtures.ts";
import { resolveIsins } from "./isinLookup.ts";

const APPLE = "US0378331005";
const hit = (Code: string, Exchange: string, ISIN: string | null = null) => ({ Code, Exchange, Name: Code, Type: "Common Stock", ISIN });

/** Datenbank mit Notizen ohne ISIN; die Suche nach Apple liefert `hits`. */
async function lookup(ids: string[], hits: object[], yahoo: () => Response = () => Response.json({ quotes: [] })) {
  const db = new Database(":memory:");
  for (const id of ids) db.addStockIfMissing({ ...stock, id, name: id, isin: null, watched: false });
  const eodhd = fakeEodhd({ [`search/${APPLE}`]: hits });
  const asked: string[] = [];
  const fetchFn = (async (url: URL | RequestInfo) => {
    const { hostname } = new URL(String(url));
    asked.push(hostname);
    return hostname === "eodhd.com" ? eodhd(url) : yahoo();
  }) as typeof fetch;
  const result = await resolveIsins(db, [APPLE], { token: "t", fetchFn, source: "Wikifolio", run: "Abgleich" });
  return { ...result, asked, assigned: db.stockIdsByIsin([APPLE]).get(APPLE) ?? [] };
}

describe("ISINs nachschlagen", () => {
  // EODHD sucht US-Titel über die ISIN, nennt sie in der Antwort aber nicht (Stand 12/2026).
  it("nimmt bei Treffern ohne ISIN die US-Notiz, nicht CEDEAR oder CDR mit eigenem Bezugsverhältnis", async () => {
    const { found, assigned } = await lookup(
      ["AAPL.BA", "AAPL.NEO", "AAPL.US"],
      [hit("AAPL", "US"), hit("AAPL", "NEO"), hit("AAPL", "BA")],
    );
    expect(assigned).toEqual(["AAPL.US"]);
    expect(found).toEqual(["AAPL.US"]);
  });

  it("nimmt ohne US-Notiz nur eine eindeutige", async () => {
    expect((await lookup(["APC.F"], [hit("AAPL", "US"), hit("APC", "F")])).assigned).toEqual(["APC.F"]);
    expect((await lookup(["AAPL.BA", "APC.F"], [hit("APC", "F"), hit("AAPL", "BA")])).assigned).toEqual([]);
  });

  it("nimmt mit ISIN in der Antwort alle passenden Notizen und nie eine mit fremder ISIN", async () => {
    const hits = [hit("APC", "F", APPLE), hit("APC", "XETRA", APPLE), hit("AAPL", "US"), hit("MSF", "F", "US5949181045")];
    expect((await lookup(["APC.F", "APC.XETRA", "MSF.F"], hits)).assigned).toEqual(["APC.F", "APC.XETRA"]);
    expect((await lookup(["MSF.F"], hits)).assigned).toEqual([]);
  });

  const quotes =
    (...symbols: string[]) =>
    () =>
      Response.json({ quotes: symbols.map((symbol) => ({ symbol, quoteType: "EQUITY" })) });

  it("fragt Yahoo, wenn EODHD keine vorhandene Notiz nennt, und nur dann", async () => {
    // Wie bei der Nova Ljubljanska Banka: EODHD nennt nur Frankfurt, in der Datenbank steht London (IOB).
    const byYahoo = await lookup(["NLB.IL"], [hit("N1V2", "F")], quotes("NLB.IL"));
    expect(byYahoo).toMatchObject({ assigned: ["NLB.IL"], found: ["NLB.IL"], warnings: [] });
    const byEodhd = await lookup(["AAPL.US"], [hit("AAPL", "US")], quotes("MSFT"));
    expect(byEodhd).toMatchObject({ assigned: ["AAPL.US"], asked: ["eodhd.com"] });
  });

  it("nimmt von Yahoo nur die Notiz an der Heimatbörse, nicht ersatzweise ein CEDEAR", async () => {
    expect((await lookup(["AAPL.BA"], [], quotes("AAPL.BA", "AAPL"))).assigned).toEqual([]);
    expect((await lookup(["AAPL.BA", "AAPL.US"], [], quotes("AAPL.BA", "AAPL"))).assigned).toEqual(["AAPL.US"]);
  });

  it("meldet, wenn Yahoo nicht antwortet, und macht weiter", async () => {
    const { assigned, warnings } = await lookup(["AAPL.US"], [], () => new Response("", { status: 429 }));
    expect(assigned).toEqual([]);
    expect(warnings).toEqual(["Yahoo antwortete bei 1 ISINs nicht; der nächste Abgleich versucht es erneut."]);
  });

  it("übersetzt Kürzel von Yahoo in Kennungen von EODHD", () => {
    expect(["KBH", "BRK-B", "IMB.L", "BAS.DE", "NLB.IL", "ALWN.AT"].map(eodhdIdOf)).toEqual([
      "KBH.US",
      "BRK-B.US",
      "IMB.LSE",
      "BAS.XETRA",
      "NLB.IL",
      "ALWN.AT",
    ]);
  });
});
