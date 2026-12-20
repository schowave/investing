// Lauf „Einstufen“: der Einstufer (Gemini, sonst Jev; Spezifikation 3) schlägt für mehrere Titel die Urteilsfaktoren vor,
// auf Wunsch mit Recherche im Netz (eine höchstens 30 Tage alte wird wiederverwendet). Gespeichert werden nur Vorschläge;
// sie gelten erst, wenn du sie auf der Aktienseite übernimmst (Szenarien V6 im Datenvorrat, R6 in der Rangliste).

import type { Database } from "../data/db.ts";
import { LEVELS_VERSION } from "../strategies/rueckflussrendite/judgement/factors.ts";
import {
  chosenJudgeName,
  judgeAvailable,
  judgeKeyName,
  judgeModelName,
  judgeStock,
  reusableResearchDate,
} from "../strategies/rueckflussrendite/judgement/judge.ts";
import { researchAvailable, researchKeyName, researchModelName } from "../strategies/rueckflussrendite/judgement/research.ts";
import { eachParallel, type JobContext, type JobResult } from "./context.ts";
import { costLabel, type JudgeCost, judgeCost, nextPriceChange, totalCost, usageCost } from "./judgeCost.ts";

export interface JudgeOptions {
  ids: string[];
  research: boolean;
}

/** Höchstens so viele Titel je Lauf: jeder kostet einen Aufruf des Einstufers, mit Recherche einen zweiten mit Suche. */
export const JUDGE_MAX = 50;

/** Gleichzeitige Titel; mehr bringt bei den Ratenlimits von Gemini wenig. */
const PARALLEL = 2;

/** Warum der Lauf nicht starten kann (fehlender Schlüssel), sonst `null`; die Oberfläche fragt das vor dem Einstellen. */
export function judgeBlocker(research: boolean): string | null {
  if (!judgeAvailable()) return `${judgeKeyName()} fehlt; ohne ihn kann ${chosenJudgeName()} nicht einstufen.`;
  // Ohne Recherche sieht der Einstufer keine Nachrichten; das soll eine bewusste Wahl sein, kein stiller Rückfall.
  if (research && !researchAvailable()) return `${researchKeyName()} fehlt für die Recherche; ohne Recherche einstufen geht.`;
  return null;
}

/** Titel ohne Vorschläge nach den heutigen Stufen: Für sie lohnt ein Lauf; die übrigen haben schon „Vorschlag liegt vor“. */
export function withoutProposals(db: Database, ids: readonly string[]): string[] {
  const judged = db.judgedIds(ids, LEVELS_VERSION);
  return ids.filter((id) => !judged.has(id));
}

/** So viele gemessene Einstufungen gehen in die Schätzung ein. */
const COST_SAMPLES = 20;

export interface JudgeEstimate {
  /** Kosten je Titel (Einstufer, neue Recherche) aus den gemessenen Einstufungen. */
  perTitle: JudgeCost;
  /** Titel, die eine neue Recherche bräuchten (ohne höchstens 30 Tage alte); nur für bekannte Titel. */
  researching: number;
  /** Geschätzte Kosten in US-Dollar für die Titel, `null` ohne Messung. */
  total: number | null;
  /** Tag, ab dem ein anderer Preis gilt. */
  priceChange: string | null;
}

/** Was ein Lauf für diese Titel kosten dürfte (Szenarien V6, R6); ohne Titel nur die Kosten je Titel. */
export function judgeEstimate(db: Database, ids: readonly string[], research: boolean, today: string): JudgeEstimate {
  const models = { judge: judgeModelName(), research: researchModelName() };
  const perTitle = judgeCost(db.judgementUsages(COST_SAMPLES), models, today);
  const researching = research ? ids.filter((id) => reusableResearchDate(db.judgement(id), today) === null).length : 0;
  return {
    perTitle,
    researching,
    total: totalCost(perTitle, ids.length, researching),
    priceChange: nextPriceChange(models.judge, today) ?? nextPriceChange(models.research, today),
  };
}

export async function judgeStocks(ctx: JobContext, options: JudgeOptions): Promise<JobResult> {
  const blocker = judgeBlocker(options.research);
  if (blocker) throw new Error(blocker);
  const judge = chosenJudgeName();
  ctx.log(`${options.ids.length} Titel, Einstufer ${judge}, ${options.research ? "mit Recherche im Netz" : "ohne Recherche"}`);
  let spent = 0;
  let unpriced = 0;
  const result = await eachParallel(
    ctx,
    options.ids,
    PARALLEL,
    async (id) => {
      const stock = ctx.db.stock(id);
      if (!stock) throw new Error("unbekannter Titel");
      const judgement = await judgeStock(ctx.db, stock, ctx.today, { research: options.research });
      const cost = usageCost(judgement.usage, { judge: judgement.judgeModel, research: judgement.researchModel }, ctx.today);
      if (cost === null) unpriced++;
      else spent += cost;
      const reused = judgement.researchedAt !== null && judgement.researchedAt !== ctx.today;
      const values = Object.entries(judgement.proposals)
        .map(([factor, p]) => `${factor} ${(p.value * 100).toFixed(1)} %`)
        .join(", ");
      ctx.log(`ok     ${id.padEnd(14)} ${values}${reused ? ` (Recherche vom ${judgement.researchedAt})` : ""}`);
    },
    (id) => id,
  );
  const parts = [`${result.done} von ${options.ids.length} Titeln eingestuft`];
  if (result.failed > 0) parts.push(`${result.failed} fehlgeschlagen`);
  if (result.stopped) parts.push("abgebrochen");
  if (result.done > 0 && unpriced < result.done) parts.push(`etwa ${costLabel(spent)} laut Listenpreis`);
  return { summary: `${parts.join(", ")}; Vorschläge gelten erst nach dem Speichern`, ok: result.failed === 0 };
}
