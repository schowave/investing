// Recherche im Netz mit Claude oder Gemini (`src/data/models.ts`): sammelt datierte Belege zu den Urteilsfaktoren, vergibt aber
// keine Werte. Sie liefert dem Einstufer, was nicht in den Zahlen von EODHD steht.

import type Anthropic from "@anthropic-ai/sdk";
import { askClaude, claudeUsage, providerReady } from "../../../data/claude.ts";
import { chosenModel, keyName, PROVIDER_NAME, providerOf } from "../../../data/models.ts";
import { researchWithGemini } from "./researchGemini.ts";
import { sectionStart } from "./researchHeading.ts";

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

/** Recherchiert ein Unternehmen mit dem gewählten Modell. */
export async function researchCompany(subject: ResearchSubject): Promise<Research> {
  const prompt = researchPrompt(subject);
  const model = chosenModel("recherche");
  if (providerOf(model) === "gemini") return researchWithGemini(model, SYSTEM, prompt);
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: "user", content: prompt }];
  const texts: string[] = [];
  const sources = new Map<string, Source>();
  const usage: ResearchUsage = { inputTokens: 0, outputTokens: 0, searches: 0 };

  for (let round = 0; ; round++) {
    const response = await askClaude("recherche", {
      model,
      max_tokens: 32000,
      output_config: { effort: "medium" },
      system: SYSTEM,
      tools: [{ type: "web_search_20260318", name: "web_search", max_uses: MAX_SEARCHES }],
      messages,
    });
    const used = claudeUsage(response);
    usage.inputTokens += used.inputTokens;
    usage.outputTokens += used.outputTokens;
    usage.searches += used.searches;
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

/** Recherche ist möglich, wenn das gewählte Modell seinen Schlüssel hat. */
export const researchAvailable = () => providerReady(providerOf(researchModelName()));

/** Modell der Recherche, z. B. „gemini-helium“; für die Kostenschätzung. */
export const researchModelName = () => chosenModel("recherche");

/** Wer recherchiert, für die Oberfläche: z. B. "Gemini (gemini-helium)". */
export const researchModelLabel = () => `${PROVIDER_NAME[providerOf(researchModelName())]} (${researchModelName()})`;

/** Der Schlüssel, den die Recherche mit dem gewählten Modell braucht, für den Hinweis, wenn er fehlt. */
export const researchKeyName = () => keyName(providerOf(researchModelName()));
