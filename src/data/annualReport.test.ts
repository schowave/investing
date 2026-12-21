import { describe, expect, it, vi } from "vitest";
import {
  htmlToText,
  mapAnswer,
  PROPOSAL_SCHEMA,
  parseStoredProposal,
  proposeFromReport,
  type ReportClient,
  reportPrompt,
  toCsv,
} from "./annualReport.ts";
import { compareYears, costEstimate } from "./annualReportView.ts";
import { FUNDAMENTAL_FIELDS, type FundamentalsYear, toColumn } from "./db.ts";
import { CSV_HEADER, parseFundamentalsCsv } from "./fundamentalsCsv.ts";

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
    expect(costEstimate({ inputTokens: 500_000, outputTokens: 10_000 })).toBeCloseTo(2.2);
  });
});

describe("Vorschlag holen", () => {
  const response = (overrides: Record<string, unknown> = {}) => ({
    model: "claude-opus-5-5",
    stop_reason: "end_turn",
    stop_details: null,
    usage: { input_tokens: 1000, output_tokens: 200, cache_creation_input_tokens: 0, cache_read_input_tokens: 50 },
    content: [{ type: "text", text: JSON.stringify({ years: [answerYear(2024, { revenue: 5 })], remarks: "" }) }],
    ...overrides,
  });
  const clientWith = (message: unknown) => {
    const stream = vi.fn((_params: unknown) => ({ finalMessage: async () => message }));
    return { client: { beta: { messages: { stream } } } as unknown as ReportClient, stream };
  };

  it("schickt ein hochgeladenes PDF als Dokument mit Schema und Fallback und gibt CSV mit Verbrauch zurück", async () => {
    const { client, stream } = clientWith(response());
    const proposal = await proposeFromReport(
      subject,
      [],
      { kind: "pdf", name: "bericht.pdf", data: new TextEncoder().encode("%PDF-1.7") },
      { client, now: () => new Date("2026-12-21T10:00:00Z") },
    );
    const params = stream.mock.calls[0]![0] as {
      model: string;
      fallbacks: string;
      output_config: { format: { type: string } };
      messages: { content: { type: string; source?: { type: string; data: string } }[] }[];
    };
    expect(params.model).toBe("claude-opus-5-5");
    expect(params.fallbacks).toBe("default");
    expect(params.output_config.format.type).toBe("json_schema");
    expect(params.messages[0]!.content[0]!.source).toEqual({
      type: "base64",
      media_type: "application/pdf",
      data: Buffer.from("%PDF-1.7").toString("base64"),
    });
    expect(proposal).toMatchObject({
      source: "bericht.pdf",
      createdAt: "2026-12-21T10:00:00.000Z",
      usage: { inputTokens: 1050, outputTokens: 200 },
      notes: { "2024": "S. 12" },
    });
    expect(proposal.csv.split("\n")[1]).toBe("2024,,,,,,,5,,,,,,,,,,,,");
  });

  it("lädt eine Seite selbst und schickt ihren Text", async () => {
    const { client, stream } = clientWith(response());
    const html = `<html><body><h1>Annual report</h1><p>${"Revenue 5 million. ".repeat(20)}</p></body></html>`;
    const fetcher = vi.fn(async () => new Response(html, { headers: { "content-type": "text/html" } }));
    const proposal = await proposeFromReport(subject, [], { kind: "url", url: "https://example.org/ir" }, { client, fetcher });
    const params = stream.mock.calls[0]![0] as { messages: { content: { source?: { type: string; data: string } }[] }[] };
    expect(params.messages[0]!.content[0]!.source?.type).toBe("text");
    expect(params.messages[0]!.content[0]!.source?.data).toContain("Revenue 5 million.");
    expect(proposal.source).toBe("https://example.org/ir");
  });

  it("erkennt ein PDF hinter einer Adresse auch ohne passenden Inhaltstyp", async () => {
    const { client, stream } = clientWith(response());
    const fetcher = vi.fn(async () => new Response("%PDF-1.4 …", { headers: { "content-type": "application/octet-stream" } }));
    await proposeFromReport(subject, [], { kind: "url", url: "https://example.org/ar" }, { client, fetcher });
    const params = stream.mock.calls[0]![0] as { messages: { content: { source?: { type: string } }[] }[] };
    expect(params.messages[0]!.content[0]!.source?.type).toBe("base64");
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
      proposeFromReport(subject, [], pdf, {
        client: clientWith(response({ stop_reason: "refusal", stop_details: { explanation: "nein" } })).client,
      }),
    ).rejects.toThrow("abgelehnt: nein");
    await expect(
      proposeFromReport(subject, [], pdf, { client: clientWith(response({ stop_reason: "max_tokens" })).client }),
    ).rejects.toThrow("abgeschnitten");
    await expect(
      proposeFromReport(subject, [], pdf, {
        client: clientWith(response({ content: [{ type: "text", text: JSON.stringify({ years: [], remarks: "" }) }] })).client,
      }),
    ).rejects.toThrow("keine Jahreszahlen");
  });
});
