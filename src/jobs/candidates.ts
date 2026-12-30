// Lauf „Kandidaten vorbereiten“ (Spezifikation 6.7): sucht für ein Portfolio die besten neuen Titel aus dem Datenvorrat, frischt
// ihre Daten auf, lässt sie einstufen, speichert die Bewertung und nimmt auf die Watchlist, was danach Kandidat ist. Gehaltene
// und beobachtete Titel, denen nur das Urteil fehlt, stuft er vorher ein. Orders gibt er nicht auf: Die schlägt das Zielportfolio
// vor, und aufgegeben werden sie auf der Portfolioseite mit einem Knopf.

import { dataStatus } from "../data/dataStatus.ts";
import type { Database, Portfolio, Stock } from "../data/db.ts";
import { findIsin } from "../data/isinByLei.ts";
import { germanPercent } from "../numbers.ts";
import { loadPortfolio } from "../portfolio/portfolioRun.ts";
import { EXCLUSION_SCORE } from "../portfolio/target.ts";
import { dailyProfile, strategyOf } from "../strategies/index.ts";
import { RISK_FACTORS, type RiskFactorId, ruledOut } from "../strategies/rueckflussrendite/calc/risk.ts";
import { RUECKFLUSSRENDITE } from "../strategies/rueckflussrendite/index.ts";
import {
  coversFactors,
  currentProposals,
  judgedFactorsOf,
  judgeName,
  LEVELS_VERSION,
} from "../strategies/rueckflussrendite/judgement/factors.ts";
import { judgeStock } from "../strategies/rueckflussrendite/judgement/judge.ts";
import { assess, computeValuation, type InputUpdate } from "../strategies/rueckflussrendite/valuation/run.ts";
import type { InputKey } from "../strategies/rueckflussrendite/valuation/valuation.ts";
import { type JobContext, type JobResult, reason } from "./context.ts";
import { enqueueDataChecks } from "./dataCheck.ts";
import { refreshStock } from "./fundamentals.ts";
import { JUDGE_MAX, judgeBlocker } from "./judge.ts";

/** Höchstens so viele neue Kandidaten je Lauf: Jeder kostet 13 Abrufe beim Anbieter und eine Einstufung mit Recherche. */
export const CANDIDATES_MAX = 10;
/** So viele der renditestärksten Titel des Datenvorrats sieht der Lauf durch, bis er genug gefunden hat. */
const POOL = 300;
/** So lange gilt eine Einstufung: Ein Titel, der danach nicht aufgenommen wurde, wird nicht gleich wieder eingestuft und bezahlt. */
const REJUDGE_AFTER_DAYS = 30;

/** Eingaben, die der Einstufer für diesen Titel vorschlägt: sechs Urteilsfaktoren, bei einem Finanzwert drei dazu (Strategie 6.4). */
const judgedKeys = (stock: Stock): ReadonlySet<string> => new Set(judgedFactorsOf(stock.isFinancial).map((factor) => `risk.${factor}`));

export interface CandidateOptions {
  portfolioId: number;
  /** Neue Titel aus dem Datenvorrat, die der Lauf höchstens einstuft. */
  count: number;
  /** Mit Recherche im Netz einstufen. */
  research: boolean;
}

/** Was der Lauf von außen braucht; Tests setzen eigene ein. */
export interface CandidateDeps {
  judge: typeof judgeStock;
  refresh: (ctx: JobContext, stockId: string) => Promise<JobResult>;
  /** ISIN einer Notiz, `null`, wenn sie sich nicht belegen lässt. */
  isin: typeof findIsin;
}

const NO_ISIN = "ohne ISIN";
/** Höchstens so viele fehlende ISINs schlägt ein Lauf nach, je ein bis zehn Abrufe. */
const ISIN_LOOKUPS = 40;

const percent = (value: number | null) => (value === null ? "–" : germanPercent(value));
/** Name einer Eingabe, wie die Aktienseite ihn zeigt. */
const inputName = (key: InputKey): string =>
  key === "payoutLevel" ? "Rückflussniveau" : key === "growth" ? "Wachstum" : RISK_FACTORS[key.slice("risk.".length) as RiskFactorId].label;
const named = (keys: readonly InputKey[]) => keys.map(inputName).join(", ");
const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from.slice(0, 10))) / 86_400_000;

/** Widersprüche im Datenstand als Text: Gekauft würde der Titel nicht, seine Einstufung wäre Geld für nichts (Spezifikation 4.3). */
function contradictions(db: Database, stock: Stock, date: string): string | null {
  const { state, findings } = dataStatus(db, stock, date);
  return state === "widersprüchlich" ? findings.map((finding) => finding.text).join(" ") : null;
}

/** Eingaben, die außer dem Urteil noch offen sind; mit ihnen wird ein Titel auch nach dem Einstufen nicht vollständig. */
function openByHand(db: Database, stock: Stock, date: string, user: number): InputKey[] {
  const judged = judgedKeys(stock);
  return computeValuation(db, stock, date, { user }).valuation.missing.filter((key) => !judged.has(key));
}

/**
 * Übernimmt die Vorschläge der jüngsten Einstufung für die Urteilsfaktoren, die noch keinen Wert haben, und speichert die
 * Bewertung (`assess`, derselbe Weg wie „Bewertung speichern“). Werte von Hand und frühere Einschätzungen bleiben stehen.
 */
function saveJudgement(db: Database, stock: Stock, date: string): void {
  const proposals = currentProposals(db.judgement(stock.id));
  const set = new Set(db.manualInputs(stock.id).map((input) => input.key));
  const updates: InputUpdate[] = judgedFactorsOf(stock.isFinancial).flatMap((factor) => {
    const key: InputKey = `risk.${factor}`;
    const proposal = proposals[factor];
    return proposal !== undefined && !set.has(key) ? [{ key, value: proposal.value }] : [];
  });
  assess(db, stock, updates, date);
}

/** Ob die jüngste Einstufung nach den heutigen Stufen noch gilt (`REJUDGE_AFTER_DAYS`). */
function freshJudgement(db: Database, stock: Stock, date: string): string | null {
  const stamp = db.judgeStamps([stock.id], LEVELS_VERSION).get(stock.id);
  if (!stamp?.judgedAt || !stamp.current || daysBetween(stamp.judgedAt, date) > REJUDGE_AFTER_DAYS) return null;
  // Einer älteren Einstufung fehlen bei einem Finanzwert die drei Faktoren aus 6.4; sie zählt dann nicht.
  return coversFactors(db.judgement(stock.id), stock.isFinancial) ? stamp.judgedAt.slice(0, 10) : null;
}

export interface CandidatePick {
  /** Neue Titel aus dem Datenvorrat, die besten zuerst. */
  picked: Stock[];
  /** Warum weiter vorn stehende Titel nicht genommen wurden. */
  skipped: { id: string; why: string }[];
  /** Ab dieser inneren Rendite lohnt ein neuer Titel: die Hürde, bei vollem Zielportfolio dessen schwächster Titel. */
  threshold: number;
}

/**
 * Sucht die neuen Titel für ein Portfolio: im Datenvorrat außerhalb der Watchlist, nach innerer Rendite aus den Zahlen, über
 * der Schwelle, im Wikifolio handelbar, je Unternehmen eine Notierung, ohne offene Werte von Hand und ohne zweifelhafte Zahlen.
 */
export function pickCandidates(db: Database, portfolio: Portfolio, date: string, count: number): CandidatePick {
  const choice = strategyOf(portfolio);
  const { strategy } = choice;
  const user = portfolio.userId;
  const cache = new Map();
  const { view, stocks } = loadPortfolio(db, portfolio, date, cache);
  const minReturn = dailyProfile(db, choice).minReturn;
  const targets = view.rows.filter((row) => row.targetWeight > 0);
  const metrics = targets.flatMap((row) => {
    const stock = stocks.find((s) => s.id === row.id);
    const metric = stock ? strategy.score(db, stock, date, cache, user).metric : null;
    return metric === null ? [] : [metric];
  });
  // Ist das Zielportfolio voll investiert, verdrängt ein neuer Titel nur, wenn er mehr bringt als dessen schwächster.
  const full = targets.length > 0 && view.targetCashWeight < 0.01;
  const threshold = full && metrics.length > 0 ? Math.max(minReturn, Math.min(...metrics)) : minReturn;

  const tradable = portfolio.wikifolio === null ? null : (db.tradable(portfolio.id)?.stockIds ?? null);
  const taken = new Set(stocks.flatMap((stock) => (stock.isin ? [stock.isin] : [])));
  const picked: Stock[] = [];
  const skipped: { id: string; why: string }[] = [];
  for (const { stock, row } of db.screening({ outsideWatchlist: strategy.id, user }, POOL)) {
    if (picked.length >= count || row.innerReturn === null || row.innerReturn <= threshold) break;
    const skip = (why: string) => skipped.push({ id: stock.id, why });
    if (ruledOut({ riskFloor: row.riskScore, complete: false })) continue;
    if (stocks.some((known) => known.id === stock.id)) continue;
    if (!stock.isin) skip(NO_ISIN);
    else if (taken.has(stock.isin)) skip("andere Notierung desselben Unternehmens ist schon dabei");
    else if (tradable !== null && !tradable.has(stock.id)) skip("nicht im Anlageuniversum des Wikifolios");
    else {
      const judgedOn = freshJudgement(db, stock, date);
      const open = openByHand(db, stock, date, user);
      const doubtful = strategy.score(db, stock, date, cache, user).doubtful;
      if (judgedOn !== null) skip(`am ${judgedOn} eingestuft und nicht aufgenommen`);
      else if (open.length > 0) skip(`braucht Werte von Hand: ${named(open)}`);
      else if (doubtful !== null) skip(`Zahlen zweifelhaft: ${doubtful}`);
      else if (contradictions(db, stock, date) !== null) skip(`Daten widersprüchlich: ${contradictions(db, stock, date)}`);
      else {
        picked.push(stock);
        taken.add(stock.isin);
      }
    }
  }
  return { picked, skipped, threshold };
}

/** Gehaltene und beobachtete Titel des Portfolios, denen nur das Urteil fehlt. */
export function awaitingJudgement(db: Database, portfolio: Portfolio, date: string): Stock[] {
  const { stocks } = loadPortfolio(db, portfolio, date);
  return stocks.filter((stock) => {
    const { missing, riskFloor } = computeValuation(db, stock, date, { user: portfolio.userId }).valuation;
    const judged = judgedKeys(stock);
    return missing.length > 0 && missing.every((key) => judged.has(key)) && !ruledOut({ riskFloor, complete: false });
  });
}

const DEPS: CandidateDeps = {
  judge: judgeStock,
  refresh: refreshStock,
  isin: findIsin,
};

/**
 * Wählt die neuen Titel und schlägt vorher nach, was an ISINs fehlt: Ohne sie weiß die Anwendung weder, ob ein Wikifolio den Titel
 * handeln darf, noch ob dasselbe Unternehmen schon dabei ist. Nur für Titel, die sonst an der Reihe wären; bringt eine ISIN einen
 * neuen Titel nach vorn, wählt sie neu.
 */
async function pickWithIsins(ctx: JobContext, portfolio: Portfolio, count: number, deps: CandidateDeps): Promise<CandidatePick> {
  const asked = new Set<string>();
  for (;;) {
    const pick = pickCandidates(ctx.db, portfolio, ctx.today, count);
    if (ctx.token === null) return pick;
    const missing = pick.skipped.filter(({ id, why }) => why === NO_ISIN && !asked.has(id)).slice(0, ISIN_LOOKUPS - asked.size);
    let found = 0;
    for (const { id } of missing) {
      if (ctx.shouldStop()) return pick;
      asked.add(id);
      try {
        const isin = await deps.isin(id, ctx.token, ctx.fetchFn);
        if (isin === null) continue;
        ctx.db.setIsin(id, isin);
        found++;
        ctx.log(`ISIN   ${id.padEnd(14)} ${isin}`);
      } catch (error) {
        ctx.log(`fehlt  ${id.padEnd(14)} ISIN: ${reason(error)}`);
      }
    }
    if (found === 0) return pick;
  }
}

export async function prepareCandidates(ctx: JobContext, options: CandidateOptions, deps: CandidateDeps = DEPS): Promise<JobResult> {
  const { db, today } = ctx;
  const portfolio = db.portfolio(options.portfolioId);
  if (!portfolio) throw new Error(`Portfolio ${options.portfolioId} gibt es nicht.`);
  const choice = strategyOf(portfolio);
  const { strategy } = choice;
  if (strategy.id !== RUECKFLUSSRENDITE.id)
    throw new Error(`${strategy.name} kennt keine Urteile; für sie gibt es nichts einzustufen. Ihre Titel nimmst du im Datenvorrat auf.`);
  if (portfolio.selection === "bestand") throw new Error("Das Portfolio folgt nur seinem Bestand; neue Kandidaten kämen nie ins Ziel.");
  if (portfolio.wikifolio !== null && db.tradable(portfolio.id) === null)
    throw new Error("Das Anlageuniversum des Wikifolios ist noch nicht geladen; erst abgleichen.");
  const blocker = judgeBlocker(options.research);
  if (blocker) throw new Error(blocker);
  const user = portfolio.userId;

  /** Einstufen (eine noch gültige Einstufung wird wiederverwendet) und die Bewertung speichern. */
  const judgeAndSave = async (stock: Stock): Promise<void> => {
    const known = freshJudgement(db, stock, today);
    if (known === null) await deps.judge(db, stock, today, { research: options.research });
    saveJudgement(db, stock, today);
    const judge = db.judgement(stock.id);
    ctx.log(
      `ok     ${stock.id.padEnd(14)} ${judge ? judgeName(judge.judgeModel) : "Einstufer"}${known ? ` vom ${known}` : ""}, Bewertung gespeichert`,
    );
  };

  // 1. Was schon im Portfolio oder auf der Watchlist steht und nur auf das Urteil wartet.
  const waiting = awaitingJudgement(db, portfolio, today).slice(0, JUDGE_MAX);
  let judged = 0;
  let failed = 0;
  for (const stock of waiting) {
    if (ctx.shouldStop()) break;
    try {
      await judgeAndSave(stock);
      judged++;
    } catch (error) {
      failed++;
      ctx.log(`fehlt  ${stock.id.padEnd(14)} ${reason(error)}`);
    }
  }

  // 2. Neue Titel aus dem Datenvorrat.
  const { picked, skipped, threshold } = await pickWithIsins(ctx, portfolio, options.count, deps);
  ctx.log(
    `${picked.length} neue Titel aus dem Datenvorrat über ${germanPercent(threshold)} ${strategy.metricLabel}${
      waiting.length ? `, ${waiting.length} im Portfolio warten auf das Urteil` : ""
    }`,
  );
  for (const { id, why } of skipped) ctx.log(`aus    ${id.padEnd(14)} ${why}`);
  const added: string[] = [];
  const declined: string[] = [];
  ctx.progress(0, picked.length);
  for (const [index, candidate] of picked.entries()) {
    if (ctx.shouldStop()) break;
    try {
      // Erst die Daten: Abschlüsse, Dividenden und Splits von heute. Das Screening kann Wochen alt sein, und eine Einstufung
      // auf alten Zahlen oder einem unbereinigten Split wäre Geld für nichts.
      if (ctx.token !== null) {
        const refreshed = await deps.refresh(ctx, candidate.id);
        if (!refreshed.ok) throw new Error(`Daten nicht aufgefrischt: ${refreshed.summary}`);
      }
      const stock = db.stock(candidate.id) ?? candidate;
      const before = strategy.score(db, stock, today, new Map(), user);
      const open = openByHand(db, stock, today, user);
      const contradicted = contradictions(db, stock, today);
      if (before.doubtful !== null || contradicted !== null || open.length > 0 || before.metric === null || before.metric <= threshold) {
        declined.push(stock.id);
        ctx.log(
          `aus    ${stock.id.padEnd(14)} nach dem Auffrischen kein Kandidat mehr: ${
            before.doubtful ??
            contradicted ??
            (open.length > 0 ? `braucht Werte von Hand: ${named(open)}` : `${strategy.metricLabel} ${percent(before.metric)}`)
          }`,
        );
      } else {
        await judgeAndSave(stock);
        judged++;
        const after = strategy.score(db, stock, today, new Map(), user);
        const fits =
          after.complete &&
          after.doubtful === null &&
          after.riskScore < EXCLUSION_SCORE &&
          after.metric !== null &&
          after.metric > threshold;
        if (fits) {
          db.setWatched(strategy.id, stock.id, true, user);
          added.push(stock.id);
          ctx.log(
            `neu    ${stock.id.padEnd(14)} auf der Watchlist: ${strategy.metricLabel} ${percent(after.metric)}, Risikowert ${germanPercent(after.riskScore)}`,
          );
        } else {
          declined.push(stock.id);
          const why = !after.complete
            ? "Bewertung unvollständig"
            : after.riskScore >= EXCLUSION_SCORE
              ? `Risikowert ${germanPercent(after.riskScore)}`
              : (after.doubtful ?? `${strategy.metricLabel} ${percent(after.metric)}`);
          ctx.log(`aus    ${stock.id.padEnd(14)} nach dem Urteil kein Kandidat: ${why}`);
        }
      }
    } catch (error) {
      failed++;
      ctx.log(`fehlt  ${candidate.id.padEnd(14)} ${reason(error)}`);
    }
    ctx.progress(index + 1, picked.length);
  }

  // Gekauft wird nur, was bestätigt ist: Neue Titel gleich mit dem Geschäftsbericht vergleichen lassen.
  const checking = enqueueDataChecks(db, added, today);

  const parts = [
    `${judged} Titel eingestuft und gespeichert`,
    `${added.length} auf die Watchlist genommen${added.length ? ` (${added.join(", ")})` : ""}`,
  ];
  if (declined.length > 0) parts.push(`${declined.length} nach Auffrischen oder Urteil kein Kandidat`);
  if (checking > 0) parts.push(`${checking} mit offenem Datenstand, Prüfung eingestellt`);
  if (failed > 0) parts.push(`${failed} fehlgeschlagen`);
  if (ctx.shouldStop()) parts.push("abgebrochen");
  return { summary: parts.join(", "), ok: failed === 0 };
}
