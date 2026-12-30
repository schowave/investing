// Läufe eines Portfolios (Abgleich mit wikifolio, Kandidaten vorbereiten), wie die Portfolioseite sie zeigt: was gerade läuft, wie weit er ist und was zuletzt herauskam
// (Spezifikation 6, Läufe im Hintergrund).

import { z } from "zod";
import type { Database, Job } from "../data/db.ts";
import { SIDE_KINDS } from "./dataCheck.ts";

export interface WikifolioRun {
  /** Wartender oder laufender Abgleich dieses Portfolios. */
  active: Job | null;
  /** Jüngster beendeter, `null` ohne einen. */
  latest: Job | null;
  /** Ein anderer Lauf ist vorher dran. */
  blocked?: boolean;
}

/** So viele jüngste Läufe werden nach dem letzten beendeten durchsucht. */
const RECENT = 50;
const Args = z.object({ portfolioId: z.number().optional() });

/** Der Lauf einer Art für ein Portfolio; ohne Portfolio in den Angaben gilt er für alle. */
function portfolioRun(db: Database, kind: string, portfolioId: number): WikifolioRun {
  const concerns = (job: Job) => {
    const args = job.kind === kind ? Args.safeParse(job.args).data : undefined;
    return args !== undefined && (args.portfolioId ?? portfolioId) === portfolioId;
  };
  // Was daneben läuft, hält niemanden auf.
  const queue = db.activeJobs().filter((job) => !SIDE_KINDS.includes(job.kind));
  const active = queue.find(concerns) ?? null;
  const latest = db.jobs(RECENT).find((job) => job.status !== "queued" && job.status !== "running" && concerns(job)) ?? null;
  return active?.status === "queued" && queue[0] !== active ? { active, latest, blocked: true } : { active, latest };
}

export const wikifolioRun = (db: Database, portfolioId: number): WikifolioRun => portfolioRun(db, "wikifolio", portfolioId);

/** „Kandidaten vorbereiten“ für dieses Portfolio (Spezifikation 6.7): was läuft und was zuletzt herauskam. */
export const candidatesRun = (db: Database, portfolioId: number): WikifolioRun => portfolioRun(db, "candidates", portfolioId);

/** Was der Abgleich gerade tut; `null`, wenn keiner läuft. Nur das Anlageuniversum meldet Fortschritt, der Bestand steht dann schon. */
export function wikifolioRunText({ active, blocked }: WikifolioRun): string | null {
  if (!active) return null;
  if (active.status === "queued")
    return blocked ? "Abgleich mit wikifolio wartet auf einen anderen Lauf …" : "Abgleich mit wikifolio startet …";
  if (!active.progressTotal) return "Bestand wird aus wikifolio geholt …";
  return `Bestand übernommen. Anlageuniversum wird geladen: Seite ${active.progressDone ?? 0} von ${active.progressTotal}.`;
}
