// Vorschlag von Abschlüssen aus einem Geschäftsbericht (Spezifikation 4, „Abschlüsse aus dem Geschäftsbericht“): Gemini liest
// den Bericht (PDF oder Seite des Unternehmens) und schlägt Jahreszeilen vor. Gespeichert wird erst, wenn der Verwalter die
// Zeilen als CSV geprüft hat (src/app/fundamentalsActions.ts). Nur auf Anstoß, weil jeder Aufruf Geld kostet.

import { type GenerateContentParameters, type GenerateContentResponse, GoogleGenAI, type Part, ThinkingLevel } from "@google/genai";
import { z } from "zod";
import { FUNDAMENTAL_FIELDS, type FundamentalField, type FundamentalsYear, type Stock, toColumn } from "./db.ts";
import { CSV_HEADER } from "./fundamentalsCsv.ts";

/** Gemini-Modell für den Vorschlag: dasselbe wie für Recherche und Einstufung (`GEMINI_MODEL`, sonst der Standard). */
export const reportModel = () => process.env.GEMINI_MODEL || "gemini-3.8-flash";
/**
 * Höchstgröße eines Berichts. Das PDF geht inline (Base64, ein Drittel größer) in der Anfrage an Gemini mit; 20 MB reichen für
 * jeden üblichen Geschäftsbericht.
 */
export const MAX_REPORT_BYTES = 20 * 1024 * 1024;
/** Art im Rohdatenspeicher (`raw_documents`): der letzte Vorschlag je Titel, bis zum Speichern oder zum nächsten. */
export const PROPOSAL_KIND = "bericht-vorschlag";
const FETCH_TIMEOUT_MS = 60_000;
/** Längste Wartezeit auf Gemini; ein Geschäftsbericht braucht meist zwei bis vier Minuten. */
const REPORT_TIMEOUT_MS = 8 * 60_000;
/**
 * Art im Rohdatenspeicher für den laufenden Vorschlag: Er läuft nach der Antwort an den Browser weiter (Cloudflare bricht
 * Anfragen nach 100 Sekunden ab), die Seite zeigt diesen Stand, bis der Vorschlag oder ein Fehler da ist.
 */
export const RUN_KIND = "bericht-lauf";

/** Stand des Vorschlags, der gerade läuft oder zuletzt scheiterte. */
export interface ReportRun {
  source: string;
  startedAt: string;
  error?: string;
}

const StoredRun = z.object({ source: z.string(), startedAt: z.string(), error: z.string().optional() });

/** Liest den gespeicherten Stand; `null`, wenn keiner da oder er unlesbar ist. */
export function parseStoredRun(body: string | undefined): ReportRun | null {
  if (body === undefined) return null;
  try {
    const parsed = StoredRun.safeParse(JSON.parse(body));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * Was die Seite zum Stand zeigt: läuft noch, gescheitert (mit Grund) oder abgebrochen, weil länger als die Wartezeit ohne
 * Ergebnis (etwa nach einem Neustart des Servers).
 */
export function runStatus(run: ReportRun | null, now: Date): { status: "läuft" | "gescheitert"; reason?: string } | null {
  if (!run) return null;
  if (run.error !== undefined) return { status: "gescheitert", reason: run.error };
  if (now.getTime() - Date.parse(run.startedAt) <= REPORT_TIMEOUT_MS + 60_000) return { status: "läuft" };
  return { status: "gescheitert", reason: "Der Vorschlag kam nicht zurück (Server neu gestartet?); bitte neu holen." };
}

/** Bedeutung und Einheit jeder Kennzahl, wie sie die übrigen Abschlüsse tragen (eodhdFundamentals.ts). */
const FIELD_NOTES: Record<FundamentalField, string> = {
  epsDiluted: "diluted earnings per share",
  dividendPerShare: "dividends paid per share for the fiscal year",
  shares: "shares outstanding at year end, absolute count (not millions)",
  repurchases: "cash spent on share buybacks, positive number",
  issuance: "cash received from issuing shares, positive number",
  stockBasedCompensation: "stock-based compensation expense",
  revenue: "total revenue",
  ebit: "operating income (EBIT)",
  totalAssets: "total assets",
  equity: "total shareholders' equity",
  currentAssets: "total current assets",
  currentLiabilities: "total current liabilities",
  longTermDebt: "long-term debt",
  cash: "cash and cash equivalents",
  operatingCashFlow: "cash flow from operating activities",
  freeCashFlow: "operating cash flow minus capital expenditure",
  netDebt: "total debt minus cash",
  interestExpense: "interest expense, positive number",
  ebitda: "EBITDA",
};

const SYSTEM = `You extract annual financial statement figures from a company's annual report for a database.

Rules:
- Report only figures stated in the document or directly derivable from stated figures (e.g. free cash flow = operating cash flow minus capital expenditure). Use null for anything the document does not give; never estimate.
- One entry per fiscal year the document covers, including prior-year comparatives.
- Amounts are absolute numbers in the reporting currency: convert "in millions" or "in thousands" to full units. Per-share values stay per share.
- fiscal_year is the calendar year in which the fiscal year ends.
- For each year, say in source_note where the figures come from (statement and page numbers).
- Put anything the reader must know (restatements, changed currency or units, adjusted versus reported figures) in remarks.`;

/** Was Gemini über den Titel erfährt; dazu die gespeicherten Jahre, damit Einheiten und Größenordnung passen. */
export function reportPrompt(stock: Pick<Stock, "id" | "name" | "reportingCurrency">, existing: readonly FundamentalsYear[]): string {
  const lines = [
    `Company: ${stock.name} (${stock.id}), reporting currency ${stock.reportingCurrency}.`,
    "",
    "Fields:",
    ...FUNDAMENTAL_FIELDS.map((field) => `- ${toColumn(field)}: ${FIELD_NOTES[field]}`),
  ];
  const recent = existing.slice(-3);
  if (recent.length > 0) {
    lines.push("", "Already stored for this company (to match units and scale; correct them if the report says otherwise):", CSV_HEADER);
    lines.push(...recent.map(csvLine));
  }
  return lines.join("\n");
}

const nullableNumber = { type: ["number", "null"] };

/** Schema der Antwort (JSON-Modus von Gemini): alle Felder Pflicht, fehlende Werte als `null`. */
export const PROPOSAL_SCHEMA = {
  type: "object",
  properties: {
    years: {
      type: "array",
      items: {
        type: "object",
        properties: {
          fiscal_year: { type: "integer" },
          ...Object.fromEntries(FUNDAMENTAL_FIELDS.map((field) => [toColumn(field), nullableNumber])),
          source_note: { type: "string" },
        },
        required: ["fiscal_year", ...FUNDAMENTAL_FIELDS.map(toColumn), "source_note"],
        additionalProperties: false,
      },
    },
    remarks: { type: "string" },
  },
  required: ["years", "remarks"],
  additionalProperties: false,
};

const Answer = z.object({
  years: z.array(
    z.object({
      fiscal_year: z.number().int().min(1900).max(2200),
      ...Object.fromEntries(FUNDAMENTAL_FIELDS.map((field) => [toColumn(field), z.number().finite().nullable()])),
      source_note: z.string(),
    }),
  ),
  remarks: z.string(),
});

interface ReportUsage {
  inputTokens: number;
  outputTokens: number;
}

/** Ein gespeicherter Vorschlag: die Zeilen als CSV zum Prüfen, die Fundstellen je Jahr und woher der Bericht kam. */
export interface ReportProposal {
  /** URL oder Dateiname des Berichts. */
  source: string;
  createdAt: string;
  model: string;
  csv: string;
  notes: Record<string, string>;
  remarks: string;
  usage: ReportUsage;
  /** Wann die geprüften Zeilen gespeichert wurden; fehlt, solange der Vorschlag nur zur Prüfung liegt. */
  savedAt?: string;
}

const StoredProposal = z.object({
  source: z.string(),
  createdAt: z.string(),
  model: z.string(),
  csv: z.string(),
  notes: z.record(z.string(), z.string()),
  remarks: z.string(),
  usage: z.object({ inputTokens: z.number(), outputTokens: z.number() }),
  savedAt: z.string().optional(),
});

/** Liest einen gespeicherten Vorschlag; `null`, wenn keiner da oder er unlesbar ist. */
export function parseStoredProposal(body: string | undefined): ReportProposal | null {
  if (body === undefined) return null;
  try {
    const parsed = StoredProposal.safeParse(JSON.parse(body));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Eine Jahreszeile im CSV-Format des Imports (Komma, Dezimalpunkt); leere Zellen für fehlende Werte. */
function csvLine(year: FundamentalsYear): string {
  return [year.fiscalYear, ...FUNDAMENTAL_FIELDS.map((field) => year[field] ?? "")].join(",");
}

/** Jahre als CSV mit Kopfzeile, das älteste zuerst. */
export function toCsv(years: readonly FundamentalsYear[]): string {
  return [CSV_HEADER, ...[...years].sort((a, b) => a.fiscalYear - b.fiscalYear).map(csvLine)].join("\n");
}

/** Antwort von Gemini in Jahre, Fundstellen und Hinweise; wirft, wenn sie nicht dem Schema folgt. */
export function mapAnswer(text: string): { years: FundamentalsYear[]; notes: Record<string, string>; remarks: string } {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error("Die Antwort ist kein JSON.");
  }
  const parsed = Answer.safeParse(json);
  if (!parsed.success) throw new Error(`Die Antwort passt nicht zum Schema: ${parsed.error.issues[0]?.message ?? ""}`);
  const byYear = new Map<number, FundamentalsYear>();
  const notes: Record<string, string> = {};
  for (const entry of parsed.data.years) {
    const row = entry as Record<string, number | string | null>;
    const year = { fiscalYear: entry.fiscal_year } as FundamentalsYear;
    for (const field of FUNDAMENTAL_FIELDS) year[field] = (row[toColumn(field)] as number | null) ?? null;
    // Ein Jahr doppelt (etwa aus zwei Übersichten): das erste gilt, wie im Bericht zuerst genannt.
    if (byYear.has(year.fiscalYear)) continue;
    byYear.set(year.fiscalYear, year);
    if (entry.source_note) notes[String(entry.fiscal_year)] = entry.source_note;
  }
  return { years: [...byYear.values()].sort((a, b) => a.fiscalYear - b.fiscalYear), notes, remarks: parsed.data.remarks };
}

/** Der Bericht: hochgeladenes PDF oder Adresse einer Seite oder eines PDFs. */
export type ReportInput = { kind: "pdf"; name: string; data: Uint8Array } | { kind: "url"; url: string };

type Document = { kind: "pdf"; data: Uint8Array } | { kind: "text"; text: string };

/** Text einer HTML-Seite ohne Skripte, Stile und Auszeichnung; Tabellenzellen bleiben getrennt. */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/(td|th)>/gi, "\t")
    .replace(/<\/(tr|p|div|li|h\d)>|<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/ +/g, " ")
    .replace(/ *([\t\n]) */g, "$1")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

/** Lädt den Bericht von einer Adresse: ein PDF so, wie es ist, eine Seite als Text. */
async function fetchReport(url: string, fetcher: typeof fetch): Promise<Document> {
  const response = await fetcher(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), redirect: "follow" });
  if (!response.ok) throw new Error(`Der Bericht ließ sich nicht laden (HTTP ${response.status}).`);
  const length = Number(response.headers.get("content-length") ?? 0);
  if (length > MAX_REPORT_BYTES) throw new Error("Der Bericht ist größer als 20 MB.");
  const data = new Uint8Array(await response.arrayBuffer());
  if (data.byteLength > MAX_REPORT_BYTES) throw new Error("Der Bericht ist größer als 20 MB.");
  const type = response.headers.get("content-type") ?? "";
  const isPdf = type.includes("pdf") || new TextDecoder().decode(data.subarray(0, 5)) === "%PDF-";
  if (isPdf) return { kind: "pdf", data };
  const text = htmlToText(new TextDecoder().decode(data));
  if (text.length < 200) throw new Error("Die Seite enthält kaum Text; besser das PDF des Berichts angeben.");
  return { kind: "text", text };
}

/** Der Teil des Clients, den der Vorschlag braucht; Tests geben einen eigenen. */
export interface ReportClient {
  models: { generateContent(params: GenerateContentParameters): Promise<GenerateContentResponse> };
}

/** Gründe, aus denen Gemini eine Antwort verweigert oder abbricht, statt zu antworten. */
const BLOCKED = new Set(["SAFETY", "RECITATION", "BLOCKLIST", "PROHIBITED_CONTENT", "SPII", "LANGUAGE", "OTHER"]);

/**
 * Lässt Gemini die Abschlüsse aus dem Bericht vorschlagen. Speichert nichts; das Ergebnis geht als CSV zur Prüfung.
 * Benötigt GEMINI_API_KEY (wie der Einstufer).
 */
export async function proposeFromReport(
  stock: Pick<Stock, "id" | "name" | "reportingCurrency">,
  existing: readonly FundamentalsYear[],
  input: ReportInput,
  deps: { client?: ReportClient; fetcher?: typeof fetch; now?: () => Date } = {},
): Promise<ReportProposal> {
  if (!deps.client && !process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY fehlt (in .env.local eintragen).");
  const document: Document = input.kind === "pdf" ? { kind: "pdf", data: input.data } : await fetchReport(input.url, deps.fetcher ?? fetch);
  const source = input.kind === "pdf" ? input.name : input.url;
  const part: Part =
    document.kind === "pdf"
      ? { inlineData: { mimeType: "application/pdf", data: Buffer.from(document.data).toString("base64") } }
      : { text: `# Report: ${source}\n\n${document.text}` };
  const model = reportModel();
  const client = deps.client ?? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const response = await client.models
    .generateContent({
      model,
      contents: [{ role: "user", parts: [part, { text: reportPrompt(stock, existing) }] }],
      config: {
        systemInstruction: SYSTEM,
        thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
        maxOutputTokens: 32000,
        abortSignal: AbortSignal.timeout(REPORT_TIMEOUT_MS),
        responseMimeType: "application/json",
        responseJsonSchema: PROPOSAL_SCHEMA,
      },
    })
    .catch((error: unknown) => {
      if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
        throw new Error(`Gemini hat nicht binnen ${REPORT_TIMEOUT_MS / 60_000} Minuten geantwortet.`);
      }
      throw error;
    });
  const blocked = response.promptFeedback?.blockReason;
  const finishReason = response.candidates?.[0]?.finishReason;
  if (blocked || (finishReason && BLOCKED.has(finishReason))) throw new Error(`Gemini hat abgelehnt (${blocked ?? finishReason}).`);
  if (finishReason === "MAX_TOKENS") throw new Error("Die Antwort wurde abgeschnitten (MAX_TOKENS).");
  const { years, notes, remarks } = mapAnswer(response.text ?? "");
  if (years.length === 0) throw new Error("Im Bericht fanden sich keine Jahreszahlen.");
  const u = response.usageMetadata;
  const usage = { inputTokens: u?.promptTokenCount ?? 0, outputTokens: (u?.candidatesTokenCount ?? 0) + (u?.thoughtsTokenCount ?? 0) };
  return {
    source,
    createdAt: (deps.now?.() ?? new Date()).toISOString(),
    model: response.modelVersion ?? model,
    csv: toCsv(years),
    notes,
    remarks,
    usage,
  };
}
