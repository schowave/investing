// Holt Vorschläge für die Urteilsfaktoren: erst die Lage am Markt und die Mitteilungen an die SEC (bei US-Werten), dann die
// Recherche im Netz (falls möglich), die beides kennt, dann die Einstufung. Einstufer ist Gemini, wenn GEMINI_API_KEY gesetzt ist
// (mit Begründung und Belegen je Faktor), sonst Jev; `JUDGE_LLM=jev` oder `gemini` legt ihn fest (Spezifikation 3).

import type { Database, Stock, StoredJudgement } from "../../../data/db.ts";
import type { EodhdSnapshot } from "../../../data/eodhdSnapshot.ts";
import { storedSnapshot } from "../../../data/eodhdSnapshot.ts";
import { geminiModel } from "../../../data/gemini.ts";
import type { JudgementUsage } from "../../../data/schema.ts";
import type { Filing } from "./edgar.ts";
import { cikOf, fetchFilings } from "./edgar.ts";
import { buildEvidence, type Evidence } from "./evidence.ts";
import { FACTOR_QUESTIONS, type FactorProposal, type JudgedFactor, judgedFactorsOf, LEVELS_VERSION, proposalFromScore } from "./factors.ts";
import { askGeminiJudge } from "./geminiJudge.ts";
import type { ScoreQuestion } from "./jev.ts";
import { askJev } from "./jev.ts";
import type { Research, ResearchSubject, ResearchUsage } from "./research.ts";
import { hasFinancialSection, researchAvailable, researchCompany } from "./research.ts";
import type { MarketFacts } from "./situation.ts";
import { marketFacts, marketWarnings } from "./situation.ts";

/** Die Fragen an den Einstufer, je Urteilsfaktor Anweisung und Stufen; bei einem Finanzwert drei Faktoren mehr (Strategie 6.4). */
export const questionsFor = (isFinancial: boolean): Record<string, ScoreQuestion> =>
  Object.fromEntries(
    judgedFactorsOf(isFinancial).map((factor) => {
      const { instructions, levels } = FACTOR_QUESTIONS[factor];
      return [factor, { type: "score", instructions, criteria: levels.map((level) => level.criterion) }];
    }),
  );

/**
 * Mitteilungen an die SEC, falls der Titel eine CIK hat. Ein Ausfall von EDGAR verhindert die Einstufung nicht;
 * dann fehlen die Mitteilungen, und das Protokoll nennt den Grund.
 */
async function secFilings(cik: string | null, asOf: string): Promise<Filing[] | null> {
  if (cik === null) return null;
  try {
    return await fetchFilings(cik, asOf);
  } catch (error) {
    console.warn(`EDGAR (CIK ${cik}): ${error instanceof Error ? error.message : error}`);
    return null;
  }
}

/** Was über einen Titel vorliegt, bevor recherchiert und eingestuft wird. */
interface Context {
  snapshot: EodhdSnapshot | null;
  market: MarketFacts | null;
  filings: Filing[] | null;
}

/** Rohdaten, Lage am Markt und Mitteilungen an die SEC zu einem Titel. */
export async function gatherContext(db: Database, stock: Stock, asOf: string): Promise<Context> {
  const snapshot = storedSnapshot(db, stock.id);
  const latest = db.latestPrice(stock.id);
  // Das 52-Wochen-Hoch von EODHD steht in der Börseneinheit (z. B. Pence), der gespeicherte Kurs ist schon umgerechnet.
  const price = latest === null ? null : { date: latest.date, close: latest.close * stock.priceDivisor };
  return {
    snapshot,
    market: marketFacts({ snapshot, price, isFinancial: stock.isFinancial, asOf }),
    filings: await secFilings(cikOf(snapshot), asOf),
  };
}

/** Was die Recherche über den Titel erfährt: Kennung, Einordnung, Beschreibung, Warnsignale, bekannte Mitteilungen. */
export function researchSubject(stock: Stock, context: Context, asOf: string): ResearchSubject {
  return {
    name: stock.name,
    ticker: stock.id,
    country: stock.country,
    asOf,
    isin: stock.isin ?? null,
    sector: stock.sector,
    industry: context.snapshot?.company.industry ?? null,
    description: context.snapshot?.company.description ?? null,
    warnings: marketWarnings(context.market),
    secFilings: context.filings,
  };
}

type Judge = "gemini" | "jev";

/** Wer einstuft: `JUDGE_LLM`, sonst Gemini, wenn sein Schlüssel gesetzt ist, sonst Jev. */
export function chosenJudge(): Judge {
  const chosen = process.env.JUDGE_LLM?.toLowerCase();
  if (chosen === "gemini" || chosen === "jev") return chosen;
  return process.env.GEMINI_API_KEY ? "gemini" : "jev";
}

/** Name des heute gewählten Einstufers für die Oberfläche. */
export const chosenJudgeName = () => (chosenJudge() === "gemini" ? "Gemini" : "Jev");

/** Ob der gewählte Einstufer seinen Schlüssel hat. */
export function judgeAvailable(): boolean {
  return chosenJudge() === "gemini" ? Boolean(process.env.GEMINI_API_KEY) : Boolean(process.env.TYPESAFE_API_KEY);
}

/** Modell des gewählten Einstufers, z. B. „gemini-3.8-flash“; für die Kostenschätzung. */
export const judgeModelName = () => (chosenJudge() === "gemini" ? geminiModel() : "jev-latest");

/** Schlüssel des gewählten Einstufers, für den Hinweis, wenn er fehlt. */
export const judgeKeyName = () => (chosenJudge() === "gemini" ? "GEMINI_API_KEY" : "TYPESAFE_API_KEY");

/** Fragt den gewählten Einstufer und macht aus seinen Antworten die Vorschläge je Faktor. */
async function askJudge(
  evidence: Evidence,
  factors: readonly JudgedFactor[],
  questions: Record<string, ScoreQuestion>,
): Promise<{
  model: string;
  proposals: Record<string, FactorProposal>;
  usage: JudgementUsage["judge"];
}> {
  const proposals: Record<string, FactorProposal> = {};
  if (chosenJudge() === "gemini") {
    const result = await askGeminiJudge(evidence, questions);
    for (const factor of factors) {
      const { probabilities, confidence, reason, evidence: citations } = result.answers[factor]!;
      proposals[factor] = { ...proposalFromScore(factor, probabilities, confidence), reason, evidence: citations };
    }
    return { model: result.model, proposals, usage: result.usage };
  }
  const result = await askJev(evidence, questions);
  for (const factor of factors) {
    const answer = result.answers[factor]!;
    proposals[factor] = proposalFromScore(factor, answer.probabilities, answer.confidence);
  }
  // Jev meldet keinen Verbrauch.
  return { model: result.model, proposals, usage: null };
}

/** So viele Tage alt darf eine gespeicherte Recherche sein, um sie für ein neues Urteil wiederzuverwenden. */
export const RESEARCH_MAX_AGE_DAYS = 30;

/** Tag der Recherche eines Urteils, wenn sie höchstens `RESEARCH_MAX_AGE_DAYS` alt ist und wiederverwendet würde. */
export function reusableResearchDate(
  judgement: (Pick<StoredJudgement, "researchModel" | "researchedAt" | "createdAt"> & { research: unknown }) | null,
  asOf: string,
): string | null {
  if (!judgement?.research || !judgement.researchModel) return null;
  // Urteile von vor der Spalte researched_at haben im selben Lauf recherchiert.
  const researchedAt = judgement.researchedAt ?? judgement.createdAt.slice(0, 10);
  return Date.parse(asOf) - Date.parse(researchedAt) > RESEARCH_MAX_AGE_DAYS * 86_400_000 ? null : researchedAt;
}

/** Die Recherche des letzten Urteils mit ihrem Tag, wenn sie wiederverwendet werden kann. */
function recentResearch(
  previous: StoredJudgement | null,
  asOf: string,
  isFinancial: boolean,
): { research: Research; researchedAt: string } | null {
  const researchedAt = reusableResearchDate(previous, asOf);
  if (!previous?.research || !previous.researchModel || researchedAt === null) return null;
  // Eine Recherche von vor dem 30.12.2026 kennt bei einem Finanzwert Kapital, Rendite und Kosten nicht (Abschnitt 7).
  if (isFinancial && !hasFinancialSection(previous.research)) return null;
  const sources = previous.sources.filter((source) => source.kind !== "sec").map(({ url, title, pageAge }) => ({ url, title, pageAge }));
  return { research: { model: previous.researchModel, text: previous.research, sources }, researchedAt };
}

/**
 * Stuft die Urteilsfaktoren einer Aktie ein (Gemini oder Jev, `chosenJudge`) und speichert die Vorschläge.
 * Eine Recherche, die höchstens `RESEARCH_MAX_AGE_DAYS` alt ist, wird wiederverwendet; das spart Suchen und Tokens.
 * @param options.research `false`: nur mit den gespeicherten Daten, ohne Suche im Netz.
 * @param options.freshResearch `true`: auch eine junge Recherche nicht wiederverwenden.
 */
export async function judgeStock(
  db: Database,
  stock: Stock,
  asOf: string,
  options: { research?: boolean; freshResearch?: boolean } = {},
): Promise<StoredJudgement> {
  const context = await gatherContext(db, stock, asOf);
  const filings = context.filings;
  let research: Research | null = null;
  let researchedAt: string | null = null;
  // Eine wiederverwendete Recherche kostet in diesem Lauf nichts (der Lauf zählt sie nicht, `researchedAt` liegt zurück); ihre
  // Messung von damals bleibt aber stehen, sonst verlöre die Kostenschätzung mit jeder erneuten Einstufung eine Messung.
  let researchUsage: ResearchUsage | null = null;
  if (options.research !== false) {
    const previous = db.judgement(stock.id);
    const recent = options.freshResearch ? null : recentResearch(previous, asOf, stock.isFinancial);
    if (recent) {
      ({ research, researchedAt } = recent);
      researchUsage = previous?.usage?.research ?? null;
    } else if (researchAvailable()) {
      research = await researchCompany(researchSubject(stock, context, asOf));
      researchedAt = asOf;
      researchUsage = research.usage ?? null;
    }
  }
  const evidence = buildEvidence({
    stock,
    years: db.fundamentals(stock.id),
    snapshot: context.snapshot,
    research: research?.text ?? null,
    researchedAt,
    market: context.market,
    secFilings: filings,
    asOf,
  });
  const { model, proposals, usage } = await askJudge(evidence, judgedFactorsOf(stock.isFinancial), questionsFor(stock.isFinancial));
  const judgement: StoredJudgement = {
    createdAt: new Date().toISOString(),
    judgeModel: model,
    researchModel: research?.model ?? null,
    research: research?.text ?? null,
    researchedAt,
    // Die Mitteilungen stehen bei den Quellen; ihr Datum dort, wo die Recherche das Alter der Seite nennt.
    sources: [
      ...(filings ?? []).map((f) => ({ url: f.url, title: `${f.form}: ${f.description}`, pageAge: f.date, kind: "sec" as const })),
      ...(research?.sources ?? []),
    ],
    proposals,
    levelsVersion: LEVELS_VERSION,
    usage: usage || researchUsage ? { judge: usage, research: researchUsage } : null,
  };
  db.saveJudgement(stock.id, judgement);
  return judgement;
}
