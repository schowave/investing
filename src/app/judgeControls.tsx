// Mehrere Titel auf einmal vom Einstufer einstufen lassen (Szenarien V6 im Datenvorrat, R6 auf der Watchlist): Knopf für die
// gewählten Titel, auf der Watchlist dazu einer für alle offenen ohne Vorschlag, und das Kästchen für die Recherche im Netz.
// Der Lauf schreibt nur Vorschläge; Fortschritt und Abbruch auf /abgleich.

import Link from "next/link";
import type { RunQuota } from "../data/runQuota.ts";
import { JUDGE_MAX, type JudgeEstimate } from "../jobs/judge.ts";
import { costLabel } from "../jobs/judgeCost.ts";
import { chosenJudgeName } from "../strategies/rueckflussrendite/judgement/judge.ts";
import { startJudging, startJudgingOpen } from "./actions.ts";
import { isoDate } from "./format.ts";
import { Help } from "./help.tsx";
import { LiveUpdate } from "./liveUpdate.tsx";

export function JudgeControls(props: {
  /** Formular, zu dem die Felder gehören, wenn sie nicht darin stehen (Attribut `form`). */
  form?: string;
  returnTo: string;
  /** Offene Titel ohne Vorschlag; mit Wert erscheint der Knopf „alle offenen“. */
  open?: number;
  /** Kostenschätzung: je Titel, auf der Watchlist auch für die offenen (mit und ohne Recherche). */
  estimate: { withResearch: JudgeEstimate; withoutResearch: JudgeEstimate };
  /** Kontingent des Nutzers (Spezifikation 6.2); fehlt beim Verwalter. */
  quota?: RunQuota | null | undefined;
}) {
  const judge = chosenJudgeName();
  return (
    <div className="judge-controls">
      <input type="hidden" name="zurueck" value={props.returnTo} form={props.form} />
      <button type="submit" className="quiet" formAction={startJudging} form={props.form}>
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
      <Help label="Was kostet das Einstufen?">
        <p>
          Nur Vorschläge, sie gelten erst nach dem Speichern auf der Aktienseite; höchstens {JUDGE_MAX} Titel je Lauf, Stand auf der Seite
          Abgleich.
        </p>
        <CostLine judge={judge} open={props.open} estimate={props.estimate} />
      </Help>
      {props.quota && <QuotaLine quota={props.quota} />}
    </div>
  );
}

/** Was vom Kontingent dieses Monats übrig ist; jeder eingestufte Titel kostet einen Lauf. */
export function QuotaLine({ quota }: { quota: RunQuota }) {
  return (
    <span className="meta">
      Noch {quota.remaining} von {quota.base + quota.granted} Läufen diesen Monat, je Titel einer
      {quota.remaining === 0 ? ". " : "; "}
      <Link href="/konto#laeufe">{quota.remaining === 0 ? "Mehr Läufe erfragen" : "mehr erfragen"}</Link>.
    </span>
  );
}

/** Hinweis nach dem Einstellen eines Laufs „Einstufen“. */
/**
 * Solange Titel dieser Seite eingestuft werden: Hinweis mit Spinner, und die Seite tauscht die Werte selbst aus (Spinner weg,
 * Funkeln da); danach eine Meldung unten. Ohne Umleiten nach dem Start bleibt die Seite, wo sie war.
 */
export function JudgingLive({ running }: { running: number }) {
  return (
    <LiveUpdate
      active={running > 0}
      running={`${chosenJudgeName()} stuft ${running === 1 ? "einen Titel" : `${running} Titel`} ein. Die Seite tauscht die Werte selbst aus; Stand und Abbruch auf der Seite Abgleich.`}
      done="Einstufen fertig; bei den Titeln steht jetzt ein Vorschlag."
      seconds={5}
    />
  );
}

/** Kostenschätzung vor dem Lauf: gemessener Verbrauch der letzten Einstufungen mal Listenpreis. */
function CostLine(props: { judge: string; open?: number; estimate: { withResearch: JudgeEstimate; withoutResearch: JudgeEstimate } }) {
  const { withResearch, withoutResearch } = props.estimate;
  const per = withResearch.perTitle;
  if (!withResearch.priced) {
    return <p className="cost-line">Für {props.judge} ist kein Listenpreis hinterlegt; die Kosten lassen sich nicht schätzen.</p>;
  }
  if (per.judge === null) {
    return (
      <p className="cost-line">
        Kosten noch nicht gemessen: je Titel ein Aufruf von {props.judge}, mit Recherche ein zweiter mit Google-Suche. Nach dem ersten Lauf
        steht hier eine Schätzung.
      </p>
    );
  }
  const parts = [
    `Je Titel etwa ${costLabel(per.judge)}${per.research === null ? ", die Recherche ist noch nicht gemessen" : `, mit neuer Recherche ${costLabel(per.judge + per.research)}`}`,
  ];
  if (props.open !== undefined && props.open > 0) {
    const count = Math.min(props.open, JUDGE_MAX);
    const withText =
      withResearch.total === null ? "" : `etwa ${costLabel(withResearch.total)} mit Recherche (${withResearch.researching} neu), `;
    parts.push(`die ${count} offenen ${withText}${costLabel(withoutResearch.total ?? 0)} ohne`);
  }
  return (
    <p className="cost-line">
      {parts.join("; ")}. Median aus {per.samples} {per.samples === 1 ? "Einstufung" : "Einstufungen"} zum Listenpreis
      {withResearch.priceChange ? `, ab ${isoDate(withResearch.priceChange)} gilt ein anderer Preis` : ""}.
    </p>
  );
}
