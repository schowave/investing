// Arbeitet die Warteschlange ab, immer nur einen Lauf zur Zeit (Tagesbudget, Schreibzugriffe); nur „Daten nachprüfen“ läuft daneben,
// auch mehrfach (`SIDE_KINDS`).
// Läuft als eigener Prozess (scripts/worker.ts), damit lange Läufe die Oberfläche nicht ausbremsen.

import type { Database } from "../data/db.ts";
import { recordGeminiCalls } from "../data/gemini.ts";
import { alarmAfterSync, sendDigests } from "../notify/nightly.ts";
import type { SyncReport } from "../sync/dailySync.ts";
import { enqueueRecomputeIfOutdated } from "../sync/recompute.ts";
import { type JobContext, reason } from "./context.ts";
import { DATA_CHECK_SLOTS, SIDE_KINDS } from "./dataCheck.ts";
import { isJobKind, JOB_KINDS, type JobKind, runJob } from "./registry.ts";
import { resumeOrphans } from "./resume.ts";

const SYNC_JOB: JobKind = "sync";

/** So viele Zeilen Protokoll bleiben je Lauf gespeichert. */
const LOG_LINES = 400;
const FLUSH_MS = 1000;

export interface WorkerDeps {
  token: string | null;
  fetchFn: typeof fetch;
  now: () => Date;
}

/** Führt den ältesten wartenden Lauf (dieser Arten) aus. `false`, wenn keiner wartet. */
export async function runNextJob(db: Database, deps: WorkerDeps, kinds?: Parameters<Database["claimNextJob"]>[0]): Promise<boolean> {
  const job = db.claimNextJob(kinds);
  if (!job) return false;
  const lines: string[] = [];
  let done: number | null = null;
  let total: number | null = null;
  let flushedAt = 0;
  const text = () => lines.slice(-LOG_LINES).join("\n");
  const flush = (force = false) => {
    const now = deps.now().getTime();
    if (!force && now - flushedAt < FLUSH_MS) return;
    flushedAt = now;
    db.updateJobProgress(job.id, { done, total, log: text() });
  };
  const cancellable = isJobKind(job.kind) && JOB_KINDS[job.kind].cancellable;
  const ctx: JobContext = {
    db,
    token: deps.token,
    fetchFn: deps.fetchFn,
    today: deps.now().toISOString().slice(0, 10),
    log: (line) => {
      lines.push(line);
      flush();
    },
    progress: (d, t) => {
      done = d;
      total = t;
      flush();
    },
    shouldStop: () => cancellable && db.isJobCancelRequested(job.id),
  };
  try {
    const result = await runJob(ctx, job.kind, job.args);
    const status = ctx.shouldStop() ? "cancelled" : result.ok ? "done" : "failed";
    flush(true);
    db.finishJob(job.id, status, result.summary, text());
  } catch (error) {
    lines.push(`Fehler: ${reason(error)}`);
    flush(true);
    db.finishJob(job.id, "failed", reason(error), text());
    if (job.kind === SYNC_JOB) await afterSync(db, null, deps);
    return true;
  }
  if (job.kind === SYNC_JOB) await afterSync(db, db.latestSyncRun()?.report ?? null, deps);
  return true;
}

/** Nachrichten nach dem Abgleich (Spezifikation 6.6). Sie sind ein Nebenprodukt: Ein Fehler hält den Worker nicht auf. */
async function afterSync(db: Database, report: unknown, deps: WorkerDeps): Promise<void> {
  try {
    await alarmAfterSync(db, report as Partial<SyncReport> | null, deps.now(), deps.fetchFn);
    if (report !== null) await sendDigests(db, deps.now(), deps.fetchFn);
  } catch (error) {
    console.warn(`Nachricht nach dem Abgleich: ${reason(error)}`);
  }
}

/** Wartet auf Läufe, bis `signal` abbricht. */
export async function runWorker(db: Database, deps: WorkerDeps, signal: AbortSignal, pollMs = 2000): Promise<void> {
  recordGeminiCalls(db);
  for (const line of resumeOrphans(db, deps.now())) console.log(line);
  // Neue Version der Rechnung (Deployment): gespeicherte Stände neu rechnen, bevor jemand den Datenvorrat ansieht.
  if (enqueueRecomputeIfOutdated(db)) console.log("Neue Version der Rechnung: Neurechnen eingestellt");
  const lane = async (kinds: Parameters<Database["claimNextJob"]>[0]) => {
    while (!signal.aborted) {
      const ran = await runNextJob(db, deps, kinds);
      if (!ran) await new Promise((resolve) => setTimeout(resolve, pollMs));
    }
  };
  // Wie viele Titel die Läufe daneben gleichzeitig suchen, begrenzen ihre gemeinsamen Plätze.
  await Promise.all([lane({ except: SIDE_KINDS }), ...Array.from({ length: DATA_CHECK_SLOTS }, () => lane({ only: SIDE_KINDS }))]);
}
