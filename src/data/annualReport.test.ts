import { describe, expect, it, vi } from "vitest";
import {
  htmlToText,
  mapAnswer,
  PROPOSAL_SCHEMA,
  parseStoredProposal,
  parseStoredRun,
  proposeFromReport,
  reportPrompt,
  runStatus,
  toCsv,
} from "./annualReport.ts";
import { compareYears, costEstimate } from "./annualReportView.ts";
import { FUNDAMENTAL_FIELDS, type FundamentalsYear, toColumn } from "./db.ts";
import { CSV_HEADER, parseFundamentalsCsv } from "./fundamentalsCsv.ts";
import type { GeminiClient } from "./gemini.ts";

const subject = { id: "7203.YAHOO", name: "Toyota Motor", reportingCurrency: "JPY" };
const empty = Object.fromEntries(FUNDAMENTAL_FIELDS.map((field) => [field, null])) as Omit<FundamentalsYear, "fiscalYear">;
const year = (fiscalYear: number, values: Partial<FundamentalsYear> = {}): FundamentalsYear => ({ ...empty, fiscalYear, ...values });
/** Eine Antwortzeile, wie das Schema sie verlangt: jede Spalte da, fehlende Werte `null`. */
const answerYear = (fiscalYear: number, values: Record<string, number> = {}, note = "S. 12") => ({
  fiscal_year: fiscalYear,
  ...Object.fromEntries(FUNDAMENTAL_FIELDS.map((field) => [toColumn(field), values[toColumn(field)] ?? null])),
  source_note: note,
});

describe("Abschlüsse aus dem Geschäftsbericht (Spezifikation 4)", () => {
  it("nennt im Auftrag Währung, Felder mit Einheit und die gespeicherten Jahre zum Abgleich der Größenordnung", () => {
    const prompt = reportPrompt(subject, [year(2020), year(2021, { revenue: 1e12 }), year(2022), year(2023)]);
    expect(prompt).toContain("reporting currency JPY");
    expect(prompt).toContain("- shares: shares outstanding at year end, absolute count");
    expect(prompt).toContain(CSV_HEADER);
    expect(prompt).toContain("2021,,,,,,,1000000000000");
    expect(prompt).not.toContain("\n2020,");
    expect(reportPrompt(subject, [])).not.toContain(CSV_HEADER);
  });

  it("verlangt im Schema jede Spalte des Imports und eine Fundstelle", () => {
    const required = PROPOSAL_SCHEMA.properties.years.items.required;
    expect(required).toEqual(["fiscal_year", ...CSV_HEADER.split(",").slice(1), "source_note"]);
  });

  it("macht aus der Antwort Jahre, Fundstellen und CSV, das der Import wieder liest", () => {
    const answer = JSON.stringify({
      years: [
        answerYear(2024, { revenue: 48e12, shares: 13e9 }, "Konzernabschluss S. 80"),
        answerYear(2023, { revenue: 45e12 }),
        answerYear(2024),
      ],
      remarks: "Zahlen nach IFRS.",
    });
    const mapped = mapAnswer(answer);
    expect(mapped.years.map((y) => y.fiscalYear)).toEqual([2023, 2024]);
    expect(mapped.years[1]).toMatchObject({ revenue: 48e12, shares: 13e9, ebit: null });
    expect(mapped.notes).toEqual({ "2024": "Konzernabschluss S. 80", "2023": "S. 12" });
    expect(parseFundamentalsCsv(toCsv(mapped.years))).toEqual(mapped.years);
  });

  it("lehnt eine Antwort ab, die kein JSON ist oder nicht zum Schema passt", () => {
    expect(() => mapAnswer("Hier die Zahlen: …")).toThrow("kein JSON");
    expect(() => mapAnswer(JSON.stringify({ years: [{ fiscal_year: 2024 }], remarks: "" }))).toThrow("Schema");
  });

  it("liest von einer Seite nur den Text", () => {
    expect(htmlToText("<html><script>x=1</script><table><tr><td>Umsatz</td><td>1.000</td></tr></table><p>A &amp; B</p></html>")).toBe(
      "Umsatz\t1.000\t\nA & B",
    );
  });

  it("liest gespeicherte Vorschläge, unlesbare nicht", () => {
    expect(parseStoredProposal(undefined)).toBeNull();
    expect(parseStoredProposal("{")).toBeNull();
    expect(parseStoredProposal(JSON.stringify({ source: "x" }))).toBeNull();
  });

  it("markiert neue Jahre und Abweichungen über 1 % gegenüber den gespeicherten", () => {
    const csv = toCsv([year(2023, { revenue: 100.5, ebit: 10 }), year(2024, { revenue: 120 })]);
    const result = compareYears(csv, [year(2023, { revenue: 100, ebit: 12, cash: 5 })]);
    expect(result.error).toBeNull();
    expect(result.years[0]!.deviations.map((d) => d.column)).toEqual(["ebit", "cash"]);
    expect(result.years[1]).toMatchObject({ fiscalYear: 2024, isNew: true });
    expect(compareYears("kaputt", []).error).toContain("fiscal_year");
  });

  it("schätzt die Kosten aus dem Verbrauch", () => {
    const usage = { inputTokens: 500_000, outputTokens: 10_000 };
    expect(costEstimate({ model: "gemini-3.8-flash", createdAt: "2026-12-21T10:00:00Z", usage })).toBeCloseTo(0.4125);
    expect(costEstimate({ model: "unbekannt", createdAt: "2026-12-21T10:00:00Z", usage })).toBeNull();
  });
});

describe("Vorschlag holen", () => {
  const response = (overrides: Record<string, unknown> = {}) => ({
    modelVersion: "gemini-3.8-flash",
    candidates: [{ finishReason: "STOP" }],
    usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 150, thoughtsTokenCount: 50 },
    text: JSON.stringify({ years: [answerYear(2024, { revenue: 5 })], remarks: "" }),
    ...overrides,
  });
  type Params = {
    model: string;
    config: { responseMimeType: string; responseJsonSchema: unknown };
    contents: { parts: { text?: string; inlineData?: { mimeType: string; data: string } }[] }[];
  };
  const clientWith = (answer: unknown) => {
    const generateContent = vi.fn(async (_params: unknown) => answer);
    return {
      client: { models: { generateContent } } as unknown as GeminiClient,
      params: () => generateContent.mock.calls[0]![0] as Params,
    };
  };

  it("schickt ein hochgeladenes PDF inline mit Schema und gibt CSV mit Verbrauch zurück", async () => {
    const { client, params } = clientWith(response());
    const proposal = await proposeFromReport(
      subject,
      [],
      { kind: "pdf", name: "bericht.pdf", data: new TextEncoder().encode("%PDF-1.7") },
      { client, now: () => new Date("2026-12-21T10:00:00Z") },
    );
    expect(params().model).toBe("gemini-3.8-flash");
    expect(params().config.responseMimeType).toBe("application/json");
    expect(params().config.responseJsonSchema).toBe(PROPOSAL_SCHEMA);
    expect(params().contents[0]!.parts[0]!.inlineData).toEqual({
      mimeType: "application/pdf",
      data: Buffer.from("%PDF-1.7").toString("base64"),
    });
    expect(proposal).toMatchObject({
      source: "bericht.pdf",
      createdAt: "2026-12-21T10:00:00.000Z",
      model: "gemini-3.8-flash",
      usage: { inputTokens: 1000, outputTokens: 200 },
      notes: { "2024": "S. 12" },
    });
    expect(proposal.csv.split("\n")[1]).toBe("2024,,,,,,,5,,,,,,,,,,,,");
  });

  it("lädt eine Seite selbst und schickt ihren Text", async () => {
    const { client, params } = clientWith(response());
    const html = `<html><body><h1>Annual report</h1><p>${"Revenue 5 million. ".repeat(20)}</p></body></html>`;
    const fetcher = vi.fn(async () => new Response(html, { headers: { "content-type": "text/html" } }));
    const proposal = await proposeFromReport(subject, [], { kind: "url", url: "https://example.org/ir" }, { client, fetcher });
    expect(params().contents[0]!.parts[0]!.text).toContain("Revenue 5 million.");
    expect(proposal.source).toBe("https://example.org/ir");
  });

  it("erkennt ein PDF hinter einer Adresse auch ohne passenden Inhaltstyp", async () => {
    const { client, params } = clientWith(response());
    const fetcher = vi.fn(async () => new Response("%PDF-1.4 …", { headers: { "content-type": "application/octet-stream" } }));
    await proposeFromReport(subject, [], { kind: "url", url: "https://example.org/ar" }, { client, fetcher });
    expect(params().contents[0]!.parts[0]!.inlineData?.mimeType).toBe("application/pdf");
  });

  it("meldet eine Zeitüberschreitung verständlich und reicht andere Fehler durch", async () => {
    const pdf = { kind: "pdf", name: "a.pdf", data: new Uint8Array([1]) } as const;
    const failing = (error: Error) => ({ models: { generateContent: async () => Promise.reject(error) } }) as unknown as GeminiClient;
    const timeout = Object.assign(new Error("timed out"), { name: "TimeoutError" });
    await expect(proposeFromReport(subject, [], pdf, { client: failing(timeout) })).rejects.toThrow("nicht binnen 8 Minuten");
    await expect(proposeFromReport(subject, [], pdf, { client: failing(new Error("503")) })).rejects.toThrow("503");
  });

  it("verlangt ohne eigenen Client einen Schlüssel", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    await expect(proposeFromReport(subject, [], { kind: "pdf", name: "a.pdf", data: new Uint8Array([1]) })).rejects.toThrow(
      "Schlüssel für Gemini fehlt",
    );
    vi.unstubAllEnvs();
  });

  it("meldet Ladefehler, leere Seiten, Ablehnung, Abbruch und leere Antworten", async () => {
    const url = { kind: "url", url: "https://example.org/x" } as const;
    const pdf = { kind: "pdf", name: "a.pdf", data: new Uint8Array([1]) } as const;
    const { client } = clientWith(response());
    await expect(proposeFromReport(subject, [], url, { client, fetcher: async () => new Response("", { status: 404 }) })).rejects.toThrow(
      "HTTP 404",
    );
    await expect(
      proposeFromReport(subject, [], url, {
        client,
        fetcher: async () => new Response("<p>kurz</p>", { headers: { "content-type": "text/html" } }),
      }),
    ).rejects.toThrow("kaum Text");
    await expect(
      proposeFromReport(subject, [], url, {
        client,
        fetcher: async () => new Response("x", { headers: { "content-length": String(30 * 1024 * 1024) } }),
      }),
    ).rejects.toThrow("20 MB");
    await expect(
      proposeFromReport(subject, [], pdf, { client: clientWith(response({ candidates: [{ finishReason: "SAFETY" }] })).client }),
    ).rejects.toThrow("abgelehnt (SAFETY)");
    await expect(
      proposeFromReport(subject, [], pdf, { client: clientWith(response({ promptFeedback: { blockReason: "OTHER" } })).client }),
    ).rejects.toThrow("abgelehnt (OTHER)");
    await expect(
      proposeFromReport(subject, [], pdf, { client: clientWith(response({ candidates: [{ finishReason: "MAX_TOKENS" }] })).client }),
    ).rejects.toThrow("abgeschnitten");
    await expect(
      proposeFromReport(subject, [], pdf, { client: clientWith(response({ text: JSON.stringify({ years: [], remarks: "" }) })).client }),
    ).rejects.toThrow("keine Jahreszahlen");
  });
});

describe("Stand des laufenden Vorschlags", () => {
  const now = new Date("2026-12-21T10:00:00Z");
  it("läuft bis zur Wartezeit, danach gilt er als abgebrochen; ein Fehler bleibt stehen", () => {
    expect(runStatus(null, now)).toBeNull();
    expect(runStatus({ source: "a.pdf", startedAt: "2026-12-21T09:55:00Z" }, now)).toEqual({ status: "läuft" });
    expect(runStatus({ source: "a.pdf", startedAt: "2026-12-21T09:30:00Z" }, now)).toMatchObject({ status: "gescheitert" });
    expect(runStatus({ source: "a.pdf", startedAt: "2026-12-21T09:59:00Z", error: "kaputt" }, now)).toEqual({
      status: "gescheitert",
      reason: "kaputt",
    });
  });
  it("liest nur gültige Stände", () => {
    expect(parseStoredRun(undefined)).toBeNull();
    expect(parseStoredRun("{")).toBeNull();
    expect(parseStoredRun("{}")).toBeNull();
    expect(parseStoredRun(JSON.stringify({ source: "a", startedAt: "x" }))).toEqual({ source: "a", startedAt: "x" });
  });
});
