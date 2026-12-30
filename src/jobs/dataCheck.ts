// Lauf „Daten nachprüfen“ (Spezifikation 4.3): vergleicht unbestätigte Titel erst mit der SEC (kostenlos), dann mit dem
// Geschäftsbericht, dessen Zahlen Gemini heraussucht. Eingestellt vom täglichen Abgleich, nach „Kandidaten vorbereiten“ und mit dem
// Knopf auf der Aktien- und der Portfolioseite.

import { z } from "zod";
import { dataStatus } from "../data/dataStatus.ts";
import type { Database, Job } from "../data/db.ts";
import { checkWithReport, dueReportChecks, lookUpReport, reportCanSettle, reportCheckBlocker } from "../data/reportCheck.ts";
import { checkWithSec } from "../data/sec.ts";
import { eachParallel, type JobContext, type JobResult, reason, Slots } from "./context.ts";
import { costLabel, usageCost } from "./judgeCost.ts";

export const DATA_CHECK_JOB = "data-check" as const;
/**
 * Arten von Läufen, die der Worker neben allen anderen ausführt: Sie warten fast nur auf Gemini, brauchen kein Tagesbudget von
 * EODHD und schreiben nur ihren Prüfvermerk.
 */
export const SIDE_KINDS: readonly string[] = [DATA_CHECK_JOB];
/** Gleichzeitige Titel über alle diese Läufe zusammen; eine Suche dauert eine halbe bis drei Minuten. */
export const DATA_CHECK_SLOTS = 6;
const slots = new Slots(DATA_CHECK_SLOTS);

const Queued = z.object({ ids: z.array(z.string()) });
/** Titel eines Laufs „Daten nachprüfen“; leer bei anderen Läufen. */
export const dataCheckIds = (job: Pick<Job, "kind" | "args">): string[] =>
  job.kind === DATA_CHECK_JOB ? (Queued.safeParse(job.args).data?.ids ?? []) : [];

/** Stellt den Lauf für die Titel ein, die eine Prüfung brauchen und nicht schon in einem Lauf stehen; gibt ihre Zahl zurück. */
export function enqueueDataChecks(db: Database, ids: readonly string[], today: string, now = new Date()): number {
  if (reportCheckBlocker() !== null) return 0;
  const queued = new Set(db.activeJobs().flatMap(dataCheckIds));
  const due = dueReportChecks(
    db,
    [...new Set(ids)].filter((id) => !queued.has(id)),
    today,
    now,
  );
  if (due.length > 0) db.enqueueJob(DATA_CHECK_JOB, { ids: due });
  return due.length;
}

/** Wartender oder laufender Lauf, der einen dieser Titel prüft, sonst `null`. */
export const activeDataCheck = (db: Database, ids: readonly string[]): Job | null =>
  db.activeJobs().find((job) => dataCheckIds(job).some((id) => ids.includes(id))) ?? null;

export async function checkData(ctx: JobContext, ids: readonly string[], lookUp: typeof lookUpReport = lookUpReport): Promise<JobResult> {
  const { db, today } = ctx;
  const blocker = reportCheckBlocker();
  let confirmed = 0;
  let contradicted = 0;
  let spent = 0;
  let searched = 0;
  let unpriced = 0;
  const line = (id: string, text: string) => ctx.log(`ok     ${id.padEnd(14)} ${text}`);
  const result = await eachParallel(
    ctx,
    ids,
    slots,
    async (id) => {
      const stock = db.stock(id);
      if (!stock) throw new Error("unbekannter Titel");
      const status = () => dataStatus(db, stock, today);
      if (status().state !== "bestätigt") {
        try {
          await checkWithSec(db, id, new Date(), ctx.fetchFn);
        } catch (error) {
          // Fällt die SEC aus, bleibt der Geschäftsbericht.
          ctx.log(`fehlt  ${id.padEnd(14)} Vergleich mit der SEC: ${reason(error)}`);
        }
      }
      const before = status();
      if (before.state === "bestätigt") {
        confirmed++;
        return line(id, before.confirmed?.source === "sec" ? "bestätigt, Vergleich mit der SEC" : "schon bestätigt");
      }
      if (!reportCanSettle(before, stock)) {
        return line(id, `offen: ${before.findings.map((f) => f.text).join(" ") || "kein Abschluss zum Vergleichen"}`);
      }
      if (blocker) throw new Error(blocker);
      const checked = await checkWithReport(db, stock, new Date(), lookUp);
      searched++;
      const cost = usageCost({ judge: checked.usage, research: null }, { judge: checked.model, research: null }, today);
      if (cost === null) unpriced++;
      else spent += cost;
      const after = status();
      if (after.state === "bestätigt") confirmed++;
      else if (after.state === "widersprüchlich") contradicted++;
      const why = [...after.findings.map((f) => f.text), ...checked.open].join(" ");
      line(id, `${after.state}${after.report?.document ? `, ${after.report.document}` : ""}${why ? `: ${why}` : ""}`);
    },
    (id) => id,
  );
  const parts = [`${confirmed} von ${ids.length} Titeln bestätigt`];
  if (contradicted > 0) parts.push(`${contradicted} widersprüchlich`);
  if (result.failed > 0) parts.push(`${result.failed} fehlgeschlagen`);
  if (result.stopped) parts.push("abgebrochen");
  // Die Suchen selbst meldet Gemini bei dieser Art Antwort nicht, deshalb „mindestens“.
  if (searched > unpriced) parts.push(`mindestens ${costLabel(spent)} laut Listenpreis`);
  return { summary: parts.join(", "), ok: result.failed === 0 };
}
