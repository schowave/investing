// Abgleich mit wikifolio, wie ihn die Portfolioseite zeigt: was gerade läuft, wie weit er ist und was zuletzt herauskam
// (Spezifikation 6, Läufe im Hintergrund).

import { z } from "zod";
import type { Database, Job } from "../data/db.ts";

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

export function wikifolioRun(db: Database, portfolioId: number): WikifolioRun {
  // Ohne Portfolio in den Angaben gleicht der Lauf alle ab.
  const concerns = (job: Job) => {
    const args = job.kind === "wikifolio" ? Args.safeParse(job.args).data : undefined;
    return args !== undefined && (args.portfolioId ?? portfolioId) === portfolioId;
  };
  const queue = db.activeJobs();
  const active = queue.find(concerns) ?? null;
  const latest = db.jobs(RECENT).find((job) => job.status !== "queued" && job.status !== "running" && concerns(job)) ?? null;
  return active?.status === "queued" && queue[0] !== active ? { active, latest, blocked: true } : { active, latest };
}

/** Was der Abgleich gerade tut; `null`, wenn keiner läuft. Nur das Anlageuniversum meldet Fortschritt, der Bestand steht dann schon. */
export function wikifolioRunText({ active, blocked }: WikifolioRun): string | null {
  if (!active) return null;
  if (active.status === "queued")
    return blocked ? "Abgleich mit wikifolio wartet auf einen anderen Lauf …" : "Abgleich mit wikifolio startet …";
  if (!active.progressTotal) return "Bestand wird aus wikifolio geholt …";
  return `Bestand übernommen. Anlageuniversum wird geladen: Seite ${active.progressDone ?? 0} von ${active.progressTotal}.`;
}
