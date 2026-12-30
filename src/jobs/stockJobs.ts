// Läufe, die einen einzelnen Titel betreffen (Daten aktualisieren, Einstufen, Daten nachprüfen): Die Aktienseite zeigt, was gerade läuft, lädt
// sich selbst nach, bis es fertig ist, und meldet dann, was herauskam (Spezifikation 6, Läufe im Hintergrund).

import { z } from "zod";
import type { Database, Job } from "../data/db.ts";
import { type DATA_CHECK_JOB, dataCheckIds } from "./dataCheck.ts";

/** Läufe, die die Aktienseite beobachtet. */
type StockJobKind = "stock-refresh" | "judge" | typeof DATA_CHECK_JOB;

export interface StockJob {
  id: number;
  kind: StockJobKind;
  status: Job["status"];
  summary: string | null;
}

export interface StockJobs {
  /** Wartende und laufende Läufe für den Titel, älteste zuerst. */
  active: StockJob[];
  /** Jüngster beendeter Lauf für den Titel, `null` ohne einen. */
  latest: StockJob | null;
}

/** So viele jüngste Läufe werden nach dem letzten beendeten für den Titel durchsucht. */
const RECENT = 50;

const RefreshArgs = z.object({ id: z.string() });
const JudgeArgs = z.object({ ids: z.array(z.string()) });

/** Ob ein Lauf den Titel betrifft. */
function concerns(job: Job, stockId: string): job is Job & { kind: StockJobKind } {
  if (job.kind === "stock-refresh") return RefreshArgs.safeParse(job.args).data?.id === stockId;
  if (job.kind === "judge") return JudgeArgs.safeParse(job.args).data?.ids.includes(stockId) ?? false;
  return dataCheckIds(job).includes(stockId);
}

const view = (job: Job & { kind: StockJobKind }): StockJob => ({ id: job.id, kind: job.kind, status: job.status, summary: job.summary });

export function stockJobs(db: Database, stockId: string): StockJobs {
  const active = db
    .activeJobs()
    .filter((job) => concerns(job, stockId))
    .map(view);
  const finished = db
    .jobs(RECENT)
    .filter((job) => job.status !== "queued" && job.status !== "running")
    .find((job): job is Job & { kind: StockJobKind } => concerns(job, stockId));
  return { active, latest: finished ? view(finished) : null };
}
