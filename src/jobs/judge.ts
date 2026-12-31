// Lauf „Einstufen“: der Einstufer (Gemini, sonst Jev; Spezifikation 3) schlägt für mehrere Titel die Urteilsfaktoren vor,
// auf Wunsch mit Recherche im Netz (eine höchstens 30 Tage alte wird wiederverwendet). Gespeichert werden nur Vorschläge;
// sie gelten erst, wenn du sie auf der Aktienseite übernimmst (Szenarien V6 im Datenvorrat, R6 in der Rangliste).

import { z } from "zod";
import type { Database } from "../data/db.ts";
import { germanPercent } from "../numbers.ts";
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
import { costLabel, type JudgeCost, judgeCost, nextPriceChange, priceOf, searchesFree, totalCost, usageCost } from "./judgeCost.ts";

export interface JudgeOptions {
  ids: string[];
  research: boolean;
  /** Auch eine höchstens 30 Tage alte Recherche nicht wiederverwenden („neu recherchieren“ auf der Aktienseite). */
  fresh?: boolean | undefined;
  /** Nutzer, der den Lauf aus seinem Kontingent angestoßen hat (Spezifikation 6.2). */
  user?: number | undefined;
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
  /** Ob für das Modell des Einstufers ein Listenpreis hinterlegt ist; ohne ihn gibt es nie eine Schätzung (Jev, neues Modell). */
  priced: boolean;
}

/** Was ein Lauf für diese Titel kosten dürfte, mit und ohne Recherche (Szenarien V6, R6); ohne Titel nur die Kosten je Titel. */
export function judgeEstimates(
  db: Database,
  ids: readonly string[],
  today: string,
): { withResearch: JudgeEstimate; withoutResearch: JudgeEstimate } {
  const models = { judge: judgeModelName(), research: researchModelName() };
  const judgePrice = priceOf(models.judge, today);
  const researchPrice = priceOf(models.research, today);
  // Je Teil die jüngsten Messungen genau dieses Modells; ein kurzer Wechsel des Modells oder Läufe ohne Recherche
  // verdrängen sie nicht.
  const samples = [
    ...(judgePrice ? db.judgementUsages("judge", judgePrice.prefix, COST_SAMPLES) : []),
    ...(researchPrice ? db.judgementUsages("research", researchPrice.prefix, COST_SAMPLES) : []),
  ];
  const perTitle = judgeCost(samples, models, today, searchesFree(db, today));
  const researched = db.researchDates(ids);
  const researching = ids.filter((id) => {
    const known = researched.get(id);
    return !known || reusableResearchDate(known, today) === null;
  }).length;
  const judgeChange = nextPriceChange(models.judge, today);
  const changes = [judgeChange, nextPriceChange(models.research, today)].filter((d): d is string => d !== null).sort();
  return {
    withResearch: {
      perTitle,
      researching,
      total: totalCost(perTitle, ids.length, researching),
      priceChange: changes[0] ?? null,
      priced: judgePrice !== null,
    },
    withoutResearch: {
      perTitle,
      researching: 0,
      total: totalCost(perTitle, ids.length, 0),
      priceChange: judgeChange,
      priced: judgePrice !== null,
    },
  };
}

/** „läuft“: in einem wartenden oder laufenden Lauf und dort noch nicht eingestuft; „neu“: Vorschlag jünger als die gespeicherte Bewertung. */
export type JudgeState = "läuft" | "neu";

const QueuedJudge = z.object({ ids: z.array(z.string()) });

/** Zustand des Einstufens je Titel für Spinner und Merker am Namen (Datenvorrat V6, Watchlist R6); Titel ohne beides fehlen. */
export function judgeStates(db: Database, ids: readonly string[]): Map<string, JudgeState> {
  const states = new Map<string, JudgeState>();
  const stamps = db.judgeStamps(ids, LEVELS_VERSION);
  const wanted = new Set(ids);
  for (const job of db.activeJobs()) {
    if (job.kind !== "judge") continue;
    for (const id of QueuedJudge.safeParse(job.args).data?.ids ?? []) {
      const judgedAt = stamps.get(id)?.judgedAt;
      // Was der Lauf schon eingestuft hat, ist neuer als der Lauf selbst.
      if (wanted.has(id) && (!judgedAt || judgedAt < job.createdAt)) states.set(id, "läuft");
    }
  }
  for (const [id, { judgedAt, current, assessedOn }] of stamps) {
    if (states.has(id) || !judgedAt || !current) continue;
    if (assessedOn === null || judgedAt.slice(0, 10) > assessedOn) states.set(id, "neu");
  }
  return states;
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
      const judgement = await judgeStock(ctx.db, stock, ctx.today, { research: options.research, freshResearch: options.fresh === true });
      const reused = judgement.researchedAt !== null && judgement.researchedAt !== ctx.today;
      // Eine wiederverwendete Recherche trägt ihre alte Messung, bezahlt wurde sie in diesem Lauf nicht.
      const paid = judgement.usage && reused ? { ...judgement.usage, research: null } : judgement.usage;
      const cost = usageCost(
        paid,
        { judge: judgement.judgeModel, research: judgement.researchModel },
        ctx.today,
        searchesFree(ctx.db, ctx.today),
      );
      if (cost === null) unpriced++;
      else spent += cost;
      const values = Object.entries(judgement.proposals)
        .map(([factor, p]) => `${factor} ${germanPercent(p.value)}`)
        .join(", ");
      ctx.log(`ok     ${id.padEnd(14)} ${values}${reused ? ` (Recherche vom ${judgement.researchedAt})` : ""}`);
    },
    (id) => id,
  );
  const parts = [`${result.done} von ${options.ids.length} Titeln eingestuft`];
  if (result.failed > 0) parts.push(`${result.failed} fehlgeschlagen`);
  if (result.stopped) parts.push("abgebrochen");
  // Fehlgeschlagene Titel können schon eine Recherche bezahlt haben, Titel ohne Preis fehlen in der Summe: dann „mindestens“.
  if (result.done > 0 && unpriced < result.done) {
    parts.push(`${unpriced > 0 || result.failed > 0 ? "mindestens" : "etwa"} ${costLabel(spent)} laut Listenpreis`);
  }
  return { summary: `${parts.join(", ")}; Vorschläge gelten erst nach dem Speichern`, ok: result.failed === 0 };
}
