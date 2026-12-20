// Mehrere Titel auf einmal vom Einstufer einstufen lassen (Szenarien V6 im Datenvorrat, R6 in der Rangliste): Knopf für die
// gewählten Titel, auf der Rangliste dazu einer für alle offenen ohne Vorschlag, und das Kästchen für die Recherche im Netz.
// Der Lauf schreibt nur Vorschläge; Fortschritt und Abbruch auf /abgleich.

import Link from "next/link";
import { JUDGE_MAX } from "../jobs/judge.ts";
import { chosenJudgeName } from "../strategies/rueckflussrendite/judgement/judge.ts";
import { startJudging, startJudgingOpen } from "./actions.ts";

export function JudgeControls(props: {
  /** Formular, zu dem die Felder gehören, wenn sie nicht darin stehen (Attribut `form`). */
  form?: string;
  returnTo: string;
  /** Knopf für die gewählten Titel nur in breiten Ansichten, wenn die Kästchen am Telefon fehlen. */
  selectionWideOnly?: boolean;
  /** Offene Titel ohne Vorschlag; mit Wert erscheint der Knopf „alle offenen“. */
  open?: number;
}) {
  const judge = chosenJudgeName();
  return (
    <div className="judge-controls">
      <input type="hidden" name="zurueck" value={props.returnTo} form={props.form} />
      <button type="submit" className={`quiet${props.selectionWideOnly ? " wide-only" : ""}`} formAction={startJudging} form={props.form}>
        Auswahl mit {judge} einstufen
      </button>
      {props.open !== undefined && props.open > 0 && (
        <button type="submit" className="quiet" formAction={startJudgingOpen} form={props.form}>
          {props.open === 1
            ? `Den offenen Titel ohne Vorschlag mit ${judge} einstufen`
            : `${Math.min(props.open, JUDGE_MAX)} offene ohne Vorschlag mit ${judge} einstufen`}
        </button>
      )}
      <label className="meta">
        <input type="checkbox" name="recherche" defaultChecked form={props.form} /> mit Recherche im Netz
      </label>
      <span className="meta">
        Nur Vorschläge, sie gelten erst nach dem Speichern auf der Aktienseite; höchstens {JUDGE_MAX} Titel je Lauf, Stand auf der Seite
        Abgleich.
      </span>
    </div>
  );
}

/** Hinweis nach dem Einstellen eines Laufs „Einstufen“. */
export function JudgingNotice() {
  return (
    <div className="notice ok">
      Die Titel werden im Hintergrund von {chosenJudgeName()} eingestuft; danach steht in der Spalte Bewertung „Vorschlag“. Stand und
      Abbruch auf der Seite <Link href="/abgleich">Abgleich</Link>.
    </div>
  );
}
