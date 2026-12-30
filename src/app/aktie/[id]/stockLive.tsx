// Läufe für diesen Titel auf der Aktienseite (Spezifikation 6, Läufe im Hintergrund): Solange „Daten aktualisieren“ oder das Einstufen läuft, steht
// oben ein Hinweis und die Seite tauscht die Werte selbst aus; ist der Lauf fertig, meldet sie unten, was herauskam.

import Link from "next/link";
import type { StockJob, StockJobs } from "../../../jobs/stockJobs.ts";
import { chosenJudgeName } from "../../../strategies/rueckflussrendite/judgement/judge.ts";
import { LiveUpdate } from "../../liveUpdate.tsx";

function runningText(active: StockJob[], judge: string): string {
  const waiting = active.every((job) => job.status === "queued") ? " Wartet auf einen anderen Lauf." : "";
  const parts = [
    active.some((job) => job.kind === "stock-refresh") && "Daten werden neu geladen und bewertet.",
    active.some((job) => job.kind === "judge") && `${judge} stuft ein (bis zu drei Minuten).`,
    active.some((job) => job.kind === "data-check") && "Daten werden mit SEC und Geschäftsbericht verglichen (meist ein bis drei Minuten).",
  ].filter(Boolean);
  return `${parts.join(" ")}${waiting}`;
}

function doneText(job: StockJob, bewertung: string) {
  if (job.status === "cancelled") return <>Der Lauf wurde abgebrochen.</>;
  if (job.status === "failed") {
    return (
      <>
        Nicht gelungen{job.summary ? `: ${job.summary}` : "."} <Link href="/abgleich">Protokoll</Link>
      </>
    );
  }
  if (job.kind === "judge") {
    return (
      <>
        Neue Vorschläge sind da. <Link href={bewertung}>Zur Bewertung</Link>
      </>
    );
  }
  if (job.kind === "data-check") return <>Daten nachgeprüft; der Datenstand oben ist aktuell.</>;
  return <>Neue Zahlen geladen.</>;
}

/** Welche Läufe für den Titel gerade laufen: die Knöpfe dazu sind so lange gesperrt und sagen es. */
export function busyWith(jobs: StockJobs): { refreshing: boolean; judging: boolean; checking: boolean } {
  return {
    refreshing: jobs.active.some((job) => job.kind === "stock-refresh"),
    judging: jobs.active.some((job) => job.kind === "judge"),
    checking: jobs.active.some((job) => job.kind === "data-check"),
  };
}

export function StockLive({ jobs, bewertung }: { jobs: StockJobs; bewertung: string }) {
  const { active, latest } = jobs;
  return (
    <LiveUpdate
      active={active.length > 0}
      running={runningText(active, chosenJudgeName())}
      done={latest ? doneText(latest, bewertung) : null}
      failed={latest?.status === "failed"}
    />
  );
}
