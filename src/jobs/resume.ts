// Läufe, die ein Neustart des Workers mittendrin traf (jedes Deployment startet ihn neu), gehen von selbst weiter
// (Spezifikation 6, Läufe im Hintergrund). Jeder Lauf lässt sich wiederholen; was schon erledigt ist, wird nicht noch einmal bezahlt.

import { z } from "zod";
import type { Database, Job } from "../data/db.ts";
import { LEVELS_VERSION } from "../strategies/rueckflussrendite/judgement/factors.ts";
import { isJobKind } from "./registry.ts";

/** Traf in dieser Zeit schon ein Neustart einen Lauf derselben Art, geht er nicht weiter: Vielleicht bringt er selbst den Worker um. */
const ONCE_WITHIN_MS = 3_600_000;
const RECENT = 50;

const Candidates = z.looseObject({ count: z.number() });
const Judge = z.looseObject({ ids: z.array(z.string()) });

/** Parameter für den Rest eines unterbrochenen Laufs; `null`, wenn nichts mehr zu tun ist. */
function remaining(db: Database, job: Job): unknown {
  if (job.kind === "candidates") {
    const args = Candidates.safeParse(job.args).data;
    return args ? { ...args, count: Math.max(0, args.count - (job.progressDone ?? 0)) } : null;
  }
  if (job.kind === "judge") {
    const args = Judge.safeParse(job.args).data;
    if (!args) return null;
    const stamps = db.judgeStamps(args.ids, LEVELS_VERSION);
    const ids = args.ids.filter((id) => (stamps.get(id)?.judgedAt ?? "") < (job.startedAt ?? job.createdAt));
    return ids.length > 0 ? { ...args, ids } : null;
  }
  return job.args;
}

/** Schließt die unterbrochenen Läufe ab und stellt ihren Rest neu ein. Liefert je Lauf eine Zeile fürs Protokoll des Workers. */
export function resumeOrphans(db: Database, now: Date): string[] {
  const orphans = db.activeJobs().filter((job) => job.status === "running");
  const since = new Date(now.getTime() - ONCE_WITHIN_MS).toISOString();
  const hitBefore = new Set(
    db.jobs(RECENT).flatMap((job) => (job.summary?.startsWith("unterbrochen: ") && (job.finishedAt ?? "") > since ? [job.kind] : [])),
  );
  return orphans.map((job) => {
    const finish = (status: "failed" | "cancelled", summary: string) => {
      db.finishJob(job.id, status, `unterbrochen: ${summary}`, job.log);
      return `Lauf ${job.id} (${job.kind}) unterbrochen: ${summary}`;
    };
    if (job.cancelRequested) return finish("cancelled", "abgebrochen");
    if (!isJobKind(job.kind) || hitBefore.has(job.kind)) return finish("failed", "der Worker wurde neu gestartet");
    const args = remaining(db, job);
    if (args === null) return finish("failed", "der Worker wurde neu gestartet, es war nichts mehr zu tun");
    // Erst abschließen: Solange er als laufend gilt, stellt die Warteschlange keinen zweiten mit denselben Parametern ein.
    finish("failed", "der Worker wurde neu gestartet");
    const { id } = db.enqueueJob(job.kind, args);
    return finish("failed", `der Worker wurde neu gestartet, Lauf ${id} macht weiter`);
  });
}
