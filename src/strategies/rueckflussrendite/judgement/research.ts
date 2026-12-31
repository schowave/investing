// Recherche im Netz mit Claude: sammelt datierte Belege zu den Urteilsfaktoren, vergibt aber keine Werte.
// Die Einstufung übernimmt Jev; die Recherche liefert ihm, was nicht in den Zahlen von EODHD steht.

import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { geminiResearchModel } from "../../../data/gemini.ts";
import { researchWithGemini } from "./researchGemini.ts";
import { sectionStart } from "./researchHeading.ts";

const RESEARCH_MODEL = "claude-opus-5-5";
/** Höchstzahl der Suchen je Titel; jede Suche kostet extra. */
const MAX_SEARCHES = 8;
/** So oft wird eine vom Server unterbrochene Recherche fortgesetzt. */
const MAX_CONTINUATIONS = 4;

interface Source {
  url: string;
  title: string;
  /** Alter der Seite laut Suche, z. B. "3 days ago"; nicht immer bekannt. */
  pageAge: string | null;
}

/** Verbrauch einer Recherche, über alle Runden summiert; Denktokens zählen zur Ausgabe. */
export interface ResearchUsage {
  inputTokens: number;
  outputTokens: number;
  searches: number;
}

export interface Research {
  model: string;
  text: string;
  sources: Source[];
  /** Nur bei einer frischen Recherche bekannt, nicht bei einer gespeicherten. */
  usage?: ResearchUsage;
}

const SYSTEM = `You research listed companies for a long-term value investor. You collect evidence; you do not rate or recommend.

Search the web and report dated facts for each of these headings, in this order:
1. Industry: pace of change in the industry (technology shifts, short product cycles, trends); dependence on state subsidies.
2. Competitive position: market share, pricing power, competitors, signs of a durable advantage or of erosion.
3. Management: track record, capital allocation, insider buying or selling, pay, governance, lawsuits, regulatory actions, accounting issues, executive turnover.
4. Predictability: known upcoming events that put future earnings in doubt (patent expiries, expiring concessions or licences, pending regulation or litigation that threatens the core business, a business model in transition); guidance cuts over the last three years.
5. Dependencies: concentration on a single customer, supplier, partner, licence, concession or commodity, with percentages where disclosed (10-K, annual report).
6. Current situation: anything from the last twelve months that changes the picture, such as takeover offers and their status, profit warnings, liquidity, litigation.
7. Capital and efficiency (only for banks, insurers, lenders, asset managers and other financial companies; leave it out otherwise): the latest reported capital ratio with its requirement (bank: CET1; insurer: Solvency II or risk-based capital ratio), debt to equity and the funding mix for other financial companies, credit ratings; return on equity for each of the last five years; cost-income ratio (bank), combined ratio (insurer) or pre-tax margin for each of the last five years.

The request identifies the company by ISIN, exchange ticker, sector and a short description. Make sure every fact is about this company, not a namesake or a former parent. If the request lists warning signs, find out what lies behind them and report it under the fitting heading. If it lists filings with the SEC, they are already known: do not search for them again, but report their context and consequences where they matter.

Rules:
- Prefer primary sources (annual reports, 10-K/10-Q, company releases, regulators) and reputable financial press.
- Give the date of each fact. Say plainly when you found nothing on a heading; do not fill gaps with general knowledge.
- Search in English and in the company's own language, but write the report in German, for a German reader: clear, plain sentences, no word-for-word translation. Keep names, product names and established technical terms (CET1, Combined Ratio) as they are.
- German number format (114,7 Mrd. US$, 48,5 %) and dates as TT.MM.JJJJ (30.11.2026) or month and year (November 2026).
- At most 600 words (700 with heading 7). Use exactly these numbered headings, each on its own line: 1. Branche, 2. Wettbewerbsposition, 3. Management, 4. Vorhersehbarkeit, 5. Abhängigkeiten, 6. Aktuelle Lage, and only for financial companies 7. Kapital und Effizienz.`;

/** Ob eine Recherche den Abschnitt 7 (Kapital, Rendite, Kosten eines Finanzwerts) enthält. */
export const hasFinancialSection = (research: string): boolean => sectionStart(7).test(research);

/** Was die Recherche über das Unternehmen erfährt, damit sie den richtigen Titel findet und gezielt sucht. */
export interface ResearchSubject {
  name: string;
  ticker: string;
  country: string;
  asOf: string;
  isin?: string | null;
  sector?: string | null;
  industry?: string | null;
  description?: string | null;
  /** Warnsignale aus den Marktzahlen, englische Sätze (`marketWarnings`). */
  warnings?: readonly string[];
  /** Schon bekannte Mitteilungen an die SEC; `null` oder fehlend, wenn nicht abgefragt. */
  secFilings?: readonly { date: string; form: string; description: string }[] | null;
}

/** Anfrage an das Modell; gleich für Claude und Gemini. Der feste Teil steht in `SYSTEM`, damit er im Cache bleibt. */
export function researchPrompt(subject: ResearchSubject): string {
  const classification = [subject.sector, subject.industry].filter(Boolean).join(" / ");
  const lines = [
    `Company: ${subject.name}`,
    `Ticker: ${subject.ticker}${subject.isin ? `, ISIN ${subject.isin}` : ""}, country ${subject.country}`,
    ...(classification ? [`Sector: ${classification}`] : []),
    ...(subject.description ? [`Description: ${subject.description}`] : []),
    `Today is ${subject.asOf}.`,
  ];
  if (subject.warnings?.length) lines.push("", "Warning signs from market data:", ...subject.warnings.map((w) => `- ${w}`));
  if (subject.secFilings?.length) {
    lines.push("", "Filings with the SEC in the last twelve months (already known):");
    lines.push(...subject.secFilings.map((f) => `- ${f.date} ${f.form}: ${f.description}`));
  }
  return lines.join("\n");
}

/** Testweise: `RESEARCH_LLM=gemini` recherchiert mit Gemini statt mit Claude. */
const geminiChosen = () => process.env.RESEARCH_LLM === "gemini";

/**
 * Recherchiert ein Unternehmen. Benötigt ANTHROPIC_API_KEY oder eine Anmeldung per `ant auth login`,
 * mit RESEARCH_LLM=gemini stattdessen GEMINI_API_KEY.
 */
export async function researchCompany(subject: ResearchSubject): Promise<Research> {
  const prompt = researchPrompt(subject);
  if (geminiChosen()) return researchWithGemini(SYSTEM, prompt);
  const client = new Anthropic();
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: prompt }];
  const texts: string[] = [];
  const sources = new Map<string, Source>();
  const usage: ResearchUsage = { inputTokens: 0, outputTokens: 0, searches: 0 };

  for (let round = 0; ; round++) {
    const response = await client.beta.messages
      .stream({
        model: RESEARCH_MODEL,
        max_tokens: 32000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "medium" },
        system: SYSTEM,
        tools: [{ type: "web_search_20260318", name: "web_search", max_uses: MAX_SEARCHES }],
        messages,
      })
      .finalMessage();

    const u = response.usage;
    usage.inputTokens += (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
    usage.outputTokens += u.output_tokens ?? 0;
    usage.searches += u.server_tool_use?.web_search_requests ?? 0;
    if (response.stop_reason === "refusal") {
      const explanation = response.stop_details?.type === "refusal" ? response.stop_details.explanation : null;
      throw new Error(`Die Recherche wurde abgelehnt${explanation ? `: ${explanation}` : "."}`);
    }
    for (const block of response.content) {
      if (block.type === "text") texts.push(block.text);
      if (block.type === "web_search_tool_result" && Array.isArray(block.content)) {
        for (const result of block.content) sources.set(result.url, { url: result.url, title: result.title, pageAge: result.page_age });
      }
    }
    // Der Server hat die Suche unterbrochen: Antwort anhängen und ohne neue Nachricht fortsetzen.
    if (response.stop_reason === "pause_turn" && round < MAX_CONTINUATIONS) {
      messages.push({ role: "assistant", content: response.content });
      continue;
    }
    if (response.stop_reason === "max_tokens") throw new Error("Die Recherche wurde abgeschnitten (max_tokens).");
    return { model: response.model, text: texts.join("").trim(), sources: [...sources.values()], usage };
  }
}

/**
 * Anmeldung per `ant auth login`: ein Profil mit Zugangsdaten unter `$ANTHROPIC_CONFIG_DIR/credentials/` (sonst
 * `~/.config/anthropic`, unter Windows `%APPDATA%\Anthropic`). Das SDK findet es selbst, ohne Umgebungsvariable.
 */
function signedInWithAnt(): boolean {
  const configDir =
    process.env.ANTHROPIC_CONFIG_DIR ||
    (process.platform === "win32" && process.env.APPDATA
      ? join(process.env.APPDATA, "Anthropic")
      : join(homedir(), ".config", "anthropic"));
  const credentials = join(configDir, "credentials");
  return existsSync(credentials) && readdirSync(credentials).some((file) => file.endsWith(".json"));
}

/** Recherche ist möglich, wenn ein Schlüssel für das gewählte Modell gesetzt ist oder (bei Claude) `ant auth login` lief. */
export const researchAvailable = () =>
  geminiChosen()
    ? Boolean(process.env.GEMINI_API_KEY)
    : Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_PROFILE) || signedInWithAnt();

/** Modell der Recherche, z. B. „gemini-helium“; für die Kostenschätzung. */
export const researchModelName = () => (geminiChosen() ? geminiResearchModel() : RESEARCH_MODEL);

/** Wer recherchiert, für die Oberfläche: z. B. "Gemini (gemini-helium)". */
export const researchModelLabel = () => (geminiChosen() ? `Gemini (${geminiResearchModel()})` : `Claude (${RESEARCH_MODEL})`);

/** Name des Schlüssels, den die Recherche mit dem gewählten Modell braucht. */
export const researchKeyName = () => (geminiChosen() ? "GEMINI_API_KEY" : "ANTHROPIC_API_KEY (oder ant auth login)");
