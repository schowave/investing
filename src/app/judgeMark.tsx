// Am Namen einer Aktie, was der Einstufer gerade tut: ein Spinner, solange sie in einem Lauf wartet oder dran ist, danach ein
// Funkeln, solange der Vorschlag jünger ist als die gespeicherte Bewertung (Datenvorrat V6, Watchlist R6).

import type { JudgeState } from "../jobs/judge.ts";

export function JudgeMark({ state }: { state: JudgeState | undefined }) {
  if (state === "läuft") {
    return (
      <span className="judge-mark" title="Wird eingestuft">
        <span className="spinner" aria-hidden="true" />
        <span className="sr-only">wird eingestuft</span>
      </span>
    );
  }
  if (state === "neu") {
    return (
      <span className="judge-mark fresh" title="Neuer Vorschlag des Einstufers, noch nicht gespeichert">
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6Z" />
        </svg>
        <span className="sr-only">neuer Vorschlag</span>
      </span>
    );
  }
  return null;
}
