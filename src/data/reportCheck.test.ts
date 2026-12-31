import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { steadyYears, stock } from "../test/fixtures.ts";

// Attrappe des SDK: jede Anfrage liefert die nächste vorbereitete Antwort und merkt sich die Parameter.
const replies: unknown[] = [];
const requests: { contents: unknown; config: { tools?: unknown } }[] = [];
vi.mock("@google/genai", () => ({
  ThinkingLevel: { LOW: "LOW", MEDIUM: "MEDIUM" },
  GoogleGenAI: class {
    models = {
      generateContent: async (params: (typeof requests)[number]) => {
        requests.push(params);
        return replies.shift();
      },
    };
  },
}));

const { checkWithReport, compareWithReport, dueReportChecks, lookUpReport, reportCheckBlocker } = await import("./reportCheck.ts");
const { dataStatus, confirmData } = await import("./dataStatus.ts");
const { Database } = await import("./db.ts");
const { GeminiCreditError } = await import("./gemini.ts");
type Figures = Parameters<typeof compareWithReport>[2];

/** Westlake Chemical Partners 2025, wie Gemini es am 31.12.2026 fand. */
const westlake: Figures = {
  found: true,
  document: "Form 10-K 2025",
  documentUrl: "https://example.org/10-k",
  sourceType: "regulatory_filing",
  fiscalYearEnd: "2025-12-31",
  currency: "USD",
  netIncomeMillions: 48.7,
  dilutedSharesMillions: 35.24,
  basicSharesMillions: 35.23,
  sharesOutstandingMillions: 35.25,
  dilutedEps: 1.38,
  dividendDeclaredPerShare: 1.8856,
  dividendPaidPerShare: null,
  dividendsPaidMillions: null,
  dividendCurrency: "USD",
  sharesPerDepositaryReceipt: null,
  remarks: null,
};
const usd = { lastReport: "2025-12-31", reportingCurrency: "USD" };
const own = { fiscalYear: 2025, shares: 35.2e6, epsDiluted: 1.38, dividendPerShare: 1.89 };
const rates: Record<string, number> = { USD: 1.1, CNY: 7.7 };
const compare = (change: Partial<Figures> = {}, ours: Partial<typeof own> = {}, title: Partial<typeof usd> = {}) =>
  compareWithReport({ ...usd, ...title }, { ...own, ...ours }, { ...westlake, ...change }, (currency) => rates[currency] ?? null);

describe("compareWithReport", () => {
  it("bestätigt, wenn Aktienzahl, Gewinn und Dividende passen", () => {
    expect(compare()).toEqual({ state: "bestätigt", problems: [], open: [], accepted: ["dividende"] });
    // Unser Gewinn je Aktie ist anders gerechnet, der Konzerngewinn derselbe (JD.com 2025).
    expect(compare({ dilutedEps: 1.24 }, { epsDiluted: 1.385 }).state).toBe("bestätigt");
    // Die gezahlte Summe genügt, wenn der Bericht keinen Betrag je Aktie nennt.
    expect(compare({ dividendDeclaredPerShare: null, dividendsPaidMillions: -66.5 }).state).toBe("bestätigt");
  });

  it("nennt, was abweicht, mit beiden Werten", () => {
    // X Financial 2025: unsere Aktienzahl ist ein Sechstel der Scheine, der Gewinn je Aktie das Sechsfache.
    const wrong = compare(
      {
        dilutedSharesMillions: 249.5,
        basicSharesMillions: null,
        sharesOutstandingMillions: null,
        dilutedEps: 5.87,
        netIncomeMillions: 1465,
        sharesPerDepositaryReceipt: 6,
      },
      { shares: 6.93e6, epsDiluted: 205.57, dividendPerShare: 0 },
    );
    expect(wrong.state).toBe("widersprüchlich");
    expect(wrong.problems).toEqual(["Aktienzahl 6,9 statt 41,6 Mio.", "Gewinn je Aktie 205,57 statt 35,22 USD"]);
    expect(wrong.accepted).toEqual([]);
    expect(compare({ dividendDeclaredPerShare: 0.52 }, { dividendPerShare: 3.38 }).problems).toEqual([
      "Dividende je Aktie 3,38 statt 0,52 USD",
    ]);
    // Ohne Gewinn je Aktie im Bericht rechnet die Meldung ihn aus dem Konzerngewinn.
    expect(compare({ dilutedEps: null }, { epsDiluted: 5 }).problems).toEqual(["Gewinn je Aktie 5,00 statt 1,38 USD"]);
  });

  it("rechnet einen Hinterlegungsschein auf Scheine um und klärt damit die Gegenprobe zur Aktienzahl", () => {
    // Halyk 2025: 40 Aktien je Schein.
    const halyk: Partial<Figures> = {
      dilutedSharesMillions: 10_892,
      basicSharesMillions: null,
      sharesOutstandingMillions: null,
      dilutedEps: 97.17,
      dividendDeclaredPerShare: 58.19,
      netIncomeMillions: null,
      sharesPerDepositaryReceipt: 40,
    };
    const perReceipt = { shares: 272.49e6, epsDiluted: 3884, dividendPerShare: 2295 };
    expect(compare(halyk, perReceipt)).toMatchObject({ state: "bestätigt", accepted: ["dividende", "aktienzahl"] });
    // Stehen im Abschluss Aktien statt Scheine, passt er nicht zum Kurs des Scheins: nicht bestätigen.
    const perShare = compare({ ...halyk, dilutedEps: null }, { shares: 10_892e6, epsDiluted: 97.17, dividendPerShare: 0 });
    expect(perShare).toMatchObject({ state: "offen", problems: [] });
    expect(perShare.open[0]).toMatch(/Schein über 40 Aktien/);
  });

  it("rechnet Dividenden in anderer Währung um", () => {
    const inDollar = { currency: "CNY", dividendDeclaredPerShare: 0.5, dividendCurrency: "USD" };
    expect(compare(inDollar, { dividendPerShare: 3.4 }, { reportingCurrency: "CNY" }).state).toBe("bestätigt");
    expect(compare(inDollar, { dividendPerShare: 9 }, { reportingCurrency: "CNY" }).state).toBe("widersprüchlich");
    expect(compare({ ...inDollar, dividendCurrency: "XXX" }, {}, { reportingCurrency: "CNY" }).open).toEqual(["Dividende fehlt."]);
  });

  it("lässt offen, was der Bericht nicht hergibt", () => {
    expect(compare({ found: false, remarks: "Das Geschäftsjahr endet im Dezember." }).open).toEqual([
      "Kein Bericht des Unternehmens für das Geschäftsjahr 2025 gefunden.",
      "Das Geschäftsjahr endet im Dezember.",
    ]);
    expect(compare({ sourceType: "other" }).state).toBe("offen");
    expect(compare({ fiscalYearEnd: null }).state).toBe("offen");
    expect(compare({ fiscalYearEnd: "2025-12-28" }).state).toBe("bestätigt");
    expect(compare({}, {}, { lastReport: "2025-09-30" }).open).toEqual([
      "Das Geschäftsjahr endet laut Bericht am 31.12.2025, beim Anbieter am 30.09.2025.",
    ]);
    const empty = { dilutedSharesMillions: null, basicSharesMillions: null, sharesOutstandingMillions: null, dilutedEps: null };
    expect(compare({ ...empty, netIncomeMillions: null, dividendDeclaredPerShare: null }).open).toEqual([
      "Aktienzahl fehlt.",
      "Gewinn in USD fehlt.",
      "Dividende fehlt.",
    ]);
    expect(compare({ currency: "EUR" }).open).toEqual(["Gewinn in USD fehlt."]);
    expect(compare({ dilutedEps: null }, { shares: 0 }).open).toEqual(["Aktienzahl fehlt.", "Gewinn je Aktie fehlt."]);
  });
});

const NOW = new Date("2026-12-15T10:00:00Z");
const TODAY = "2026-12-15";
const later = (days: number) => new Date(NOW.getTime() + days * 86_400_000);
/** Zahlen zum ruhigen Unternehmen: 100 Aktien, Gewinn 5,90, Dividende 2. */
const steady: Figures = {
  ...westlake,
  currency: "EUR",
  dividendCurrency: "EUR",
  dilutedSharesMillions: 100 / 1e6,
  basicSharesMillions: null,
  sharesOutstandingMillions: null,
  dilutedEps: 5.9,
  netIncomeMillions: null,
  dividendDeclaredPerShare: 2,
};
const lookUp =
  (figures: Partial<Figures> = {}): typeof lookUpReport =>
  async () => ({
    figures: { ...steady, ...figures },
    model: "gemini-3.8-flash",
    usage: { inputTokens: 1, outputTokens: 1 },
  });
function prepared(marketCap = 4000) {
  const db = new Database(":memory:");
  db.addStockIfMissing(stock);
  db.saveFundamentals(stock.id, steadyYears(), "eodhd");
  db.saveManualPrice(stock.id, TODAY, 40);
  db.setListing(stock.id, { marketCap, providerQuarter: "2026-09-30", lastReport: "2025-12-31" }, TODAY);
  const title = () => db.stock(stock.id)!;
  return {
    db,
    title,
    status: () => dataStatus(db, title(), TODAY),
    due: (now = NOW) => dueReportChecks(db, [stock.id, "FEHLT"], TODAY, now),
  };
}

describe("checkWithReport", () => {
  it("bestätigt den Datenstand und nennt den Bericht", async () => {
    const { db, title, status, due } = prepared();
    expect(due()).toEqual([stock.id]);
    await checkWithReport(db, title(), NOW, lookUp());
    expect(status()).toMatchObject({
      state: "bestätigt",
      confirmed: { source: "gemini", on: TODAY },
      report: { on: TODAY, document: "Form 10-K 2025", url: "https://example.org/10-k", open: [] },
    });
    expect(due()).toEqual([]);
  });

  it("zeigt einen Widerspruch, bis ein Mensch oder die SEC die Zahlen bestätigt, und sucht erst nach 30 Tagen wieder", async () => {
    const { db, title, status, due } = prepared();
    await checkWithReport(db, title(), NOW, lookUp({ dilutedEps: 1 }));
    expect(status()).toMatchObject({
      state: "widersprüchlich",
      findings: [{ key: "gemini", text: "Laut Geschäftsbericht anders: Gewinn je Aktie 5,90 statt 1,00 EUR." }],
    });
    expect(due(later(29))).toEqual([]);
    expect(due(later(31))).toEqual([stock.id]);
    confirmData(db, title(), TODAY);
    expect(status()).toMatchObject({ state: "bestätigt", confirmed: { source: "hand" }, findings: [] });
    db.deleteDataCheck(stock.id, "hand");
    // Neue Zahlen vom Anbieter: Der alte Befund gilt nicht mehr, der nächste Abgleich sucht neu.
    db.saveFundamentals(stock.id, [{ ...steadyYears()[9]!, dividendPerShare: 2.2 }], "eodhd");
    expect(status()).toMatchObject({ state: "unbestätigt", findings: [], report: null });
    expect(due(later(1))).toEqual([stock.id]);
  });

  it("klärt die Aktienzahl nur, wenn der Bericht einen Hinterlegungsschein nennt", async () => {
    const { db, title, status } = prepared(80_000);
    await checkWithReport(db, title(), NOW, lookUp());
    expect(status()).toMatchObject({ state: "widersprüchlich", findings: [{ key: "aktienzahl" }] });
    await checkWithReport(
      db,
      title(),
      NOW,
      lookUp({ dilutedSharesMillions: 1000 / 1e6, dilutedEps: 0.59, dividendDeclaredPerShare: 0.2, sharesPerDepositaryReceipt: 10 }),
    );
    expect(status().state).toBe("bestätigt");
  });

  it("sucht nicht, was der Bericht nicht klären kann", () => {
    const { db, due } = prepared();
    db.saveSplits(stock.id, [{ date: "2026-11-20", ratio: 8 }]);
    expect(due()).toEqual([]);
  });

  it("sucht erst sparsam und nur ohne Bestätigung gründlich", async () => {
    const { db, title, status } = prepared();
    const asked: boolean[] = [];
    const both =
      (quick: () => ReturnType<typeof lookUpReport>, thorough = lookUp()): typeof lookUpReport =>
      (one, year, hard) => {
        asked.push(hard);
        return hard ? thorough(one, year, hard) : quick();
      };
    const found = lookUp();
    await checkWithReport(
      db,
      title(),
      NOW,
      both(() => found(title(), 2025, false)),
    );
    expect(asked).toEqual([false]);
    // Lücke oder keine Antwort: Die gründliche Suche entscheidet, bezahlt sind beide.
    asked.length = 0;
    const empty = lookUp({ found: false });
    const { usage } = await checkWithReport(
      db,
      title(),
      NOW,
      both(() => empty(title(), 2025, false)),
    );
    expect(asked).toEqual([false, true]);
    expect(usage.inputTokens).toBe(2 * (await found(title(), 2025, true)).usage.inputTokens);
    await checkWithReport(
      db,
      title(),
      NOW,
      both(() => Promise.reject(new Error("TOO_MANY_TOOL_CALLS"))),
    );
    expect(status().state).toBe("bestätigt");
    // Ohne Guthaben hilft auch die gründliche Suche nicht.
    asked.length = 0;
    await expect(
      checkWithReport(
        db,
        title(),
        NOW,
        both(() => Promise.reject(new GeminiCreditError())),
      ),
    ).rejects.toThrow(/Guthaben/);
    expect(asked).toEqual([false]);
  });

  it("braucht einen Abschluss", async () => {
    const db = new Database(":memory:");
    db.addStockIfMissing(stock);
    expect(dueReportChecks(db, [stock.id], TODAY, NOW)).toEqual([]);
    await expect(checkWithReport(db, stock, NOW, lookUp())).rejects.toThrow("keine Abschlüsse");
  });
});

describe("lookUpReport", () => {
  beforeEach(() => {
    replies.length = 0;
    requests.length = 0;
    vi.stubEnv("GEMINI_API_KEY", "k");
    vi.stubEnv("GEMINI_MODEL", "");
  });
  afterEach(() => vi.unstubAllEnvs());
  const title = { id: "WLKP.US", name: "Westlake Chemical Partners", isin: null, ...usd };

  it("fragt nach dem Bericht, ohne unsere Zahlen zu nennen, und prüft die Antwort", async () => {
    replies.push({
      text: JSON.stringify({ ...westlake, documentUrl: "javascript:alert(1)", dilutedSharesMillions: "viele", basicSharesMillions: 0 }),
      modelVersion: "gemini-3.8-flash",
      usageMetadata: { promptTokenCount: 100, toolUsePromptTokenCount: 400, candidatesTokenCount: 50, thoughtsTokenCount: 30 },
    });
    const { figures, usage } = await lookUpReport(title, 2025, true);
    expect(figures).toEqual({ ...westlake, documentUrl: null, dilutedSharesMillions: null, basicSharesMillions: null });
    expect(usage).toEqual({ inputTokens: 500, outputTokens: 80 });
    const asked = JSON.stringify(requests[0]!.contents);
    expect(asked).toContain("Fiscal year ended 2025-12-31");
    expect(asked).toContain("ISIN unknown");
    expect(requests[0]!.config.tools).toEqual([{ googleSearch: {} }]);
  });

  it("meldet abgeschnittene und unlesbare Antworten und einen fehlenden Schlüssel", async () => {
    replies.push({ candidates: [{ finishReason: "MAX_TOKENS" }] }, { text: "kein JSON", candidates: [{ finishReason: "STOP" }] }, {});
    await expect(lookUpReport(title, 2025, true)).rejects.toThrow(/abgeschnitten/);
    await expect(lookUpReport(title, 2025, true)).rejects.toThrow(/keine lesbaren Zahlen \(STOP\)/);
    await expect(lookUpReport(title, 2025, true)).rejects.toThrow(/keine lesbaren Zahlen\.$/);
    vi.stubEnv("GEMINI_API_KEY", "");
    expect(reportCheckBlocker()).toMatch(/Schlüssel für Gemini fehlt/);
    await expect(lookUpReport(title, 2025, true)).rejects.toThrow(/Schlüssel für Gemini fehlt/);
  });
});
