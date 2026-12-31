// Stufen der Urteilsfaktoren (Strategie 6.3) und wie Jev sie vorschlägt (Spezifikation Abschnitt 3).
// Jev wählt keine Prozentzahl, sondern schätzt für jede Stufe eine Wahrscheinlichkeit. Der Vorschlag ist der
// danach gewichtete Abzug. Die Stufen stehen auf Englisch, weil Jev und die Unterlagen englisch sind.
//
// Maßstab ist das Buch (Kap. 5.8, Abb. 32): Wer die Anforderung erfüllt, bekommt 0 %. Ein Abzug braucht einen
// benannten Befund; fehlende Information ist keiner. Was andere Faktoren schon messen (Regulierung, Zyklik,
// Verschuldung, Land), zählt hier nicht noch einmal. Geeicht an Titeln, die das Buch selbst einstuft
// (Wal-Mart, BASF), und an Qualitätswerten: Deren Urteilsfaktoren ergeben zusammen etwa 0 %.

import { PROVIDER_NAME, providerOf } from "../../../data/models.ts";
import { RISK_FACTORS } from "../calc/risk.ts";

/** Urteilsfaktoren jedes Titels, für die der Einstufer einen Vorschlag macht. */
export const JUDGED_FACTORS = ["sector", "moat", "management", "forecast", "dependencies", "situation"] as const;
/** Bei Finanzwerten sind auch diese drei ein Urteil (Strategie 6.4); der Einstufer schlägt sie nach eigenen Stufen vor. */
export const FINANCIAL_FACTORS = ["financing", "returnOnCapital", "ebitMargin"] as const;
type FinancialFactor = (typeof FINANCIAL_FACTORS)[number];
export type JudgedFactor = (typeof JUDGED_FACTORS)[number] | FinancialFactor;

/** Die Faktoren, die der Einstufer für einen Titel vorschlägt: sechs für jeden, bei einem Finanzwert drei dazu. */
export const judgedFactorsOf = (isFinancial: boolean): readonly JudgedFactor[] =>
  isFinancial ? [...JUDGED_FACTORS, ...FINANCIAL_FACTORS] : JUDGED_FACTORS;

interface Level {
  /** Abzug als Anteil (0.1 = 10 %), negativ als Bonus. */
  value: number;
  criterion: string;
}

export interface FactorQuestion {
  instructions: string;
  /** Vom besten zum schlechtesten Fall; Jev nummeriert ab 0. */
  levels: Level[];
}

export const FACTOR_QUESTIONS: Record<JudgedFactor, FactorQuestion> = {
  sector: {
    instructions:
      "Rate only how fast the company's industry changes and whether it lives on state subsidies. Do not rate regulation, cyclicality, leverage, country or the company's current results: other factors cover them. Banks, insurers, utilities, telecoms, healthcare providers, tobacco, energy, retail, industrials and consumer staples are ordinary industries here. Choose the first level unless the description shows a fast-changing, trend-driven or subsidised business.",
    levels: [
      { value: 0, criterion: "Ordinary industry: products and business model change slowly; no dependence on subsidies" },
      {
        value: 0.08,
        criterion:
          "Faster-changing or trend-dependent industry, but the company sells several products and has kept its position through earlier shifts (e.g. established diversified software or internet platforms)",
      },
      {
        value: 0.15,
        criterion:
          "Fast-changing industry where leaders are regularly displaced (e.g. hardware, semiconductors, consumer electronics, fashion), or a business that materially depends on state subsidies",
      },
      {
        value: 0.25,
        criterion: "Essentially one product in a fast-changing industry, or a business that would not exist without subsidies",
      },
    ],
  },
  moat: {
    instructions:
      "Rate the company's durable competitive advantages (brand, network effects, switching costs, cost advantages, scale, licences, local monopoly) against its competitors. Use the multi-year margins and returns as evidence. Most companies are average; choose another level only when the evidence clearly shows it. A weak recent year or a low share price is not evidence of a weak position.",
    levels: [
      {
        value: -0.2,
        criterion:
          "Extraordinary advantage and pricing power: no real competition or dominant for many years, with consistently high returns",
      },
      { value: -0.1, criterion: "Durable advantage, clearly stronger than its competitors" },
      { value: 0, criterion: "Average company, comparable to typical competitors" },
      { value: 0.1, criterion: "Weaker than its competitors: persistently lower margins or steadily losing market share" },
      { value: 0.2, criterion: "Clearly below average: no advantage at all, price taker in a commodity-like business, easily replaced" },
    ],
  },
  management: {
    instructions:
      "Rate whether there are indications of poor or dishonest management. Absence of information is not an indication: choose 'no indications' unless the evidence names a specific event. Routine insider sales, ordinary executive pay, a departing CEO or CFO, a weak year and ordinary lawsuits or fines of a large company are not indications.",
    levels: [
      {
        value: -0.1,
        criterion:
          "Specific evidence of exceptionally capable and committed management: long record of excellent capital allocation, founders or managers holding a large stake",
      },
      { value: 0, criterion: "No indications of poor or dishonest management" },
      {
        value: 0.15,
        criterion:
          "Specific indications of poor management: repeated value-destroying acquisitions or repeated strategic failures, reported profits that never reach the owners",
      },
      {
        value: 0.4,
        criterion:
          "Serious indications: dealings that favour insiders over owners, sanctions for misconduct attributable to management, statements to investors that proved misleading",
      },
      {
        value: 1,
        criterion: "Suspicion of dishonesty or corruption: fraud, manipulated or restated accounts, criminal charges against leadership",
      },
    ],
  },
  forecast: {
    instructions:
      "Rate how reliably the company's earnings level and growth over the coming years can be estimated. Judge the business, not analysts or quarterly results: is the multi-year record steady enough to read a level from it, and is there a known upcoming event that puts future earnings in doubt (patent expiry, expiring concession or licence, pending regulation or litigation that threatens the core business, a business model in transition)? Country and currency are rated elsewhere.",
    levels: [
      { value: 0, criterion: "Largely reliable: steady record and no known event that puts future earnings in doubt" },
      {
        value: 0.05,
        criterion: "Somewhat harder to estimate: cyclical or lumpy earnings, but the level over a cycle is clear",
      },
      {
        value: 0.12,
        criterion:
          "Noticeable uncertainty: a known structural shift or upcoming event will move earnings, but within a limited range (e.g. a slowly shrinking core business with stable cash flows)",
      },
      {
        value: 0.25,
        criterion:
          "High uncertainty: a business in transition with an open outcome, a short or broken record, or an event that could remove a large part of earnings",
      },
      {
        value: 0.4,
        criterion: "Large uncertainty about the company's value: the future earnings level cannot be estimated with any confidence",
      },
    ],
  },
  dependencies: {
    instructions:
      "Rate strong dependence on a single commodity (on the revenue or the cost side), a single supplier or a single customer. Dependence on a country, on regulation or on the economy is rated elsewhere. Choose 'no dependence' unless the evidence names the commodity, supplier, customer, licence or concession.",
    levels: [
      { value: 0, criterion: "No dependence: no single customer, supplier or commodity matters much" },
      {
        value: 0.1,
        criterion: "Noticeable dependence: one customer, supplier, partner or commodity stands for a large part of revenue or costs",
      },
      {
        value: 0.2,
        criterion:
          "Strong dependence: the business rests on one commodity price, customer, supplier, licence or concession, and losing it would be devastating",
      },
    ],
  },
  situation: {
    instructions:
      "Rate whether the company is in an immediately recognisable crisis as of the given date. A weaker year, cost pressure, a soft market, a fallen share price or an ordinary lawsuit is not a crisis.",
    levels: [
      { value: 0, criterion: "No crisis: business as usual, including ordinary headwinds" },
      {
        value: 0.1,
        criterion:
          "Serious difficulties: results have dropped sharply, or a significant legal, regulatory or strategic threat is unresolved",
      },
      { value: 0.2, criterion: "Crisis: losses, forced restructuring, covenant or refinancing problems" },
      { value: 0.3, criterion: "Severe crisis: survival or the core business is at stake" },
    ],
  },
  financing: {
    instructions:
      "Financial companies only. Rate capital strength and funding against what the regulator or lenders require, using the latest reported figures in the evidence: for a bank the CET1 ratio and its requirement, for an insurer the Solvency II or risk-based capital ratio, for a securities firm or broker-dealer its regulatory capital ratio against the requirement (rate it like a bank by the size of the buffer; liabilities from client and repo business are not debt here), for any other financial company (lender, asset manager, exchange, payment or holding company) debt relative to equity and how the debt is funded. Do not rate profitability, the country or a current crisis: other factors cover them. Without a reported capital figure choose 'adequate' unless the evidence names a weakness.",
    levels: [
      {
        value: 0,
        criterion:
          "Strong: bank CET1 at least 3 points above its requirement (or at least 14 % where no requirement is stated); insurer solvency ratio at least 200 %; other financial company with debt below equity or no net debt",
      },
      {
        value: 0.05,
        criterion:
          "Adequate: bank CET1 1.5 to 3 points above its requirement (or 12 to 14 %); insurer solvency ratio 150 to 200 %; other financial company with debt of one to three times equity, funded long-term",
      },
      {
        value: 0.1,
        criterion:
          "Thin: bank CET1 less than 1.5 points above its requirement (or 10 to 12 %); insurer solvency ratio 120 to 150 %; lender with debt of three to six times equity or reliant on wholesale, securitisation or short-term funding",
      },
      {
        value: 0.2,
        criterion:
          "Weak: capital at or barely above the minimum, sub-investment-grade rating, debt above six times equity outside a deposit-taking bank, or funding that rests on a few credit lines",
      },
      {
        value: 0.35,
        criterion:
          "Shortfall: capital below requirement, a capital raise or dividend ban forced by the regulator, deposit or funding outflows",
      },
      { value: 0.5, criterion: "Dependent on outside support: state aid, emergency liquidity or a rescue by a stronger owner" },
    ],
  },
  returnOnCapital: {
    instructions:
      "Financial companies only. Rate the return on equity (net income to shareholders' equity; return on tangible equity where reported) as the average of the last five fiscal years in the evidence, not the best or the latest year. A return that is high only because equity is very small (after buybacks, write-offs or losses) earns no bonus: choose the 10 to 15 % level. Do not rate capital strength or cost efficiency: other factors cover them.",
    levels: [
      { value: -0.05, criterion: "Average return on equity of 15 % or more, with no loss year" },
      { value: 0, criterion: "Average return on equity of 10 to 15 %" },
      { value: 0.05, criterion: "Average return on equity of 7 to 10 %" },
      { value: 0.1, criterion: "Average return on equity of 4 to 7 %, or a higher average with a loss year" },
      { value: 0.15, criterion: "Average return on equity below 4 %, or negative" },
    ],
  },
  ebitMargin: {
    instructions:
      "Financial companies only. Rate cost efficiency as the average of the last three to five years: for a bank the cost-income ratio, for an insurer the combined ratio (life insurers: pre-tax margin), for any other financial company the pre-tax profit margin on net revenue (after interest expense). Do not rate the return on equity or capital strength: other factors cover them. Without a reported figure, and for an investment company or trust whose revenue is mostly valuation gains, choose the level with 0.",
    levels: [
      {
        value: -0.05,
        criterion:
          "Bank cost-income ratio below 45 %; insurer combined ratio below 90 %; other operating financial company pre-tax margin above 35 % (never an investment company, investment trust or fund: their margin only reflects valuation gains)",
      },
      {
        value: 0,
        criterion:
          "Bank cost-income ratio 45 to 60 %; insurer combined ratio 90 to 97 %; other financial company pre-tax margin 20 to 35 %; every investment company, investment trust or fund whose revenue is mostly valuation gains",
      },
      {
        value: 0.05,
        criterion:
          "Bank cost-income ratio 60 to 70 %; insurer combined ratio 97 to 101 %; other financial company pre-tax margin 10 to 20 %",
      },
      {
        value: 0.1,
        criterion:
          "Bank cost-income ratio 70 to 80 %; insurer combined ratio 101 to 105 %; other financial company pre-tax margin 5 to 10 %",
      },
      {
        value: 0.15,
        criterion:
          "Bank cost-income ratio above 80 %; insurer combined ratio above 105 %; other financial company pre-tax margin below 5 % or negative",
      },
    ],
  },
};

/**
 * Fassung der Stufen. Bei jeder Änderung an Stufen oder Anweisungen erhöhen: Gespeicherte Vorschläge einer
 * älteren Fassung beziehen sich auf andere Stufen und gelten nicht mehr (`currentProposals`).
 * 1: erste Fassung. 2: am Buch geeicht, Prognosen als Planbarkeit statt als Treffsicherheit der Analysten.
 */
export const LEVELS_VERSION = 2;

/**
 * Ob eine Einstufung alle Faktoren des Titels vorschlägt: Bei einem Finanzwert fehlen einer von vor dem 30.12.2026 die drei
 * Faktoren aus 6.4, obwohl ihre Fassung der Stufen noch gilt.
 */
export function coversFactors(
  judgement: { levelsVersion: number; proposals: Record<string, unknown> } | null,
  isFinancial: boolean,
): boolean {
  const proposals = currentProposals(judgement);
  return judgedFactorsOf(isFinancial).every((factor) => factor in proposals);
}

/** Vorschläge einer Einstufung, sofern sie nach den heutigen Stufen entstanden ist; sonst keine. */
export function currentProposals<P>(judgement: { levelsVersion: number; proposals: Record<string, P> } | null): Record<string, P> {
  return judgement !== null && judgement.levelsVersion === LEVELS_VERSION ? judgement.proposals : {};
}

/** Name des Einstufers einer gespeicherten Einstufung, aus ihrem Modell („gemini-3.8-flash“ → Gemini). */
export const judgeName = (model: string): string => PROVIDER_NAME[providerOf(model.toLowerCase())];

export interface FactorProposal {
  /** Gewichteter Abzug, auf 0,5 Prozentpunkte gerundet. */
  value: number;
  /** Sicherheit laut Jev, 0 bis 1. */
  confidence: number;
  /** Wahrscheinlichkeit je Stufe, Schlüssel wie bei Jev ("0", "1", …). */
  probabilities: Record<string, number>;
  /** Begründung in einem oder zwei Sätzen und die Belege dazu; von Gemini und Claude (Jev begründet nicht). */
  reason?: string;
  evidence?: { fact: string; date: string | null; source: string | null }[];
}

/** So weit darf die Summe der Wahrscheinlichkeiten von 1 abweichen (Rundung der Einstufer). */
const DISTRIBUTION_TOLERANCE = 0.1;

/**
 * Abzug aus den Wahrscheinlichkeiten der Stufen: der erwartete Abzug, gerundet auf 0,5 Prozentpunkte und auf den
 * erlaubten Bereich des Faktors begrenzt.
 */
export function proposalFromScore(factor: JudgedFactor, probabilities: Record<string, number>, confidence: number): FactorProposal {
  const { levels } = FACTOR_QUESTIONS[factor];
  let total = 0;
  let expected = 0;
  levels.forEach((level, index) => {
    const p = probabilities[String(index)] ?? 0;
    total += p;
    expected += p * level.value;
  });
  const unknown = Object.keys(probabilities).filter((key) => !(Number(key) >= 0 && Number(key) < levels.length));
  if (unknown.length > 0) throw new Error(`Wahrscheinlichkeiten für ${factor} nennen Stufen, die es nicht gibt (${unknown.join(", ")}).`);
  // Eine Verteilung summiert sich auf 1. Was weit davon liegt, ist keine: still normiert würde aus 1 % für die schlechteste Stufe
  // der volle Abzug.
  if (Math.abs(total - 1) > DISTRIBUTION_TOLERANCE)
    throw new Error(`Wahrscheinlichkeiten für ${factor} ergeben zusammen ${Math.round(total * 100)} % statt 100 %.`);
  const { maxDeduction, bonus } = RISK_FACTORS[factor];
  const rounded = Math.round((expected / total) * 200) / 200;
  const value = Math.min(maxDeduction, Math.max(-bonus, rounded)) + 0; // + 0 macht aus -0 eine 0
  return { value, confidence, probabilities };
}
