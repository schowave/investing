// „Dein Urteil“ im Reiter Bewertung (Szenarien C1–C8 der Aktienseite, Vorgabe 20.12.2026): eine Karte je Urteilsfaktor. Was
// Aufmerksamkeit braucht, steht oben; die Grundlage ist nur bei offenen Faktoren mit unsicherem Vorschlag aufgeklappt (ohne
// solche beim ersten offenen). Sichere Vorschläge liegen gesammelt zugeklappt und lassen sich zusammen übernehmen. Ist alles
// gesetzt, wird daraus eine knappe Liste zum Prüfen, eine Zeile je Faktor. Hinweise zu einem Faktor (etwa „Lage selbst prüfen“)
// stehen an seiner Karte. Gesendet werden `risk.<faktor>`, `notiz.risk.<faktor>` und für die sicheren Vorschläge `nur`.

import type { ReactNode } from "react";
import type { JudgedFactor } from "../../../strategies/rueckflussrendite/judgement/factors.ts";
import { isoDate, percent } from "../../format.ts";
import { allSet, type FactorView, historyLines, openBases, SAFE_CONFIDENCE } from "./assessment.ts";

interface FactorMeta {
  label: string;
  requirement: string;
  range: { min: number; max: number; text: string };
}

interface CardProps {
  view: FactorView;
  meta: FactorMeta;
  judge: string;
  judgedOn: string | null;
  notice: ReactNode;
}

const fieldValue = (value: number | undefined) => (value === undefined ? "" : String(Math.round(value * 10000) / 100));
/** Datum eines Belegs: ein Tag als TT.MM.JJJJ, sonst wie geliefert („2025“, „Q3 2026“). */
const citationDate = (date: string | null) => (!date ? "ohne Datum" : /^\d{4}-\d{2}-\d{2}/.test(date) ? isoDate(date.slice(0, 10)) : date);
const signed = (value: number) => (value > 0 ? `+${percent(value, 1)}` : percent(value, 1));

/** Ein Satz zu C1: geltende Stufe in Worten oder, solange offen, die vorgeschlagene. */
function levelLine(view: FactorView): string {
  if (view.level) return view.level.text;
  if (view.proposal?.level) return `Vorschlag: ${view.proposal.level.text}`;
  return "offen";
}

function ProposalChip({ view, judge }: { view: FactorView; judge: string }) {
  if (!view.proposal) return <span className="meta">kein Vorschlag</span>;
  const unsure = view.proposal.confidence < SAFE_CONFIDENCE;
  return (
    <span className={`proposal-chip${unsure ? " unsure" : ""}`} title={`Vorschlag von ${judge} und wie sicher ${judge} sich ist`}>
      {judge} {signed(view.proposal.value)} · {percent(view.proposal.confidence, 0)}
    </span>
  );
}

function ValueField({ view, meta }: { view: FactorView; meta: FactorMeta }) {
  const key = `risk.${view.factor}`;
  return (
    <span className="field">
      <input
        id={key}
        name={key}
        type="number"
        inputMode="decimal"
        min={meta.range.min}
        max={meta.range.max}
        step={0.5}
        autoComplete="off"
        defaultValue={fieldValue(view.value ?? view.proposal?.value)}
        placeholder="offen"
        aria-label={meta.label}
      />
      <span className="unit">%</span>
    </span>
  );
}

function Current({ view }: { view: FactorView }) {
  if (view.value === undefined) return <span className="tag warn">offen</span>;
  return (
    <>
      <strong>{percent(view.value, 1)}</strong>
      <small title={view.note ?? undefined}>{view.origin}</small>
    </>
  );
}

function Reason({ view, judge, tag = true }: { view: FactorView; judge: string; tag?: boolean }) {
  if (!view.proposal?.reason) return null;
  return (
    <p className="factor-reason">
      <strong>{judge}:</strong> {view.proposal.reason}
      {tag && view.deviates && <span className="tag warn">weicht ab</span>}
    </p>
  );
}

/** Stufenleiter mit den Wahrscheinlichkeiten des Einstufers, markiert, was er vorschlägt und was gilt (C2). */
function Ladder({ view, judge }: { view: FactorView; judge: string }) {
  const p = view.proposal;
  return (
    <div>
      <p className="section-label">Stufen</p>
      <ol className="ladder">
        {(p?.ladder ?? []).map((step) => {
          const chosen = p?.level?.value === step.value;
          const current = view.level?.value === step.value;
          return (
            <li key={step.value} className={chosen ? "chosen" : undefined}>
              <span className="ladder-value">{percent(step.value, 0)}</span>
              <span className="ladder-text">
                {step.text}
                {chosen && <span className="tag">{judge}</span>}
                {current && view.origin && <span className="tag ok">es gilt</span>}
              </span>
              <span
                className="ladder-bar"
                title={step.probability === null ? undefined : `Wahrscheinlichkeit ${percent(step.probability, 0)}`}
              >
                {step.probability !== null && <span style={{ width: `${Math.round(step.probability * 100)}%` }} />}
              </span>
            </li>
          );
        })}
      </ol>
      {p?.ladder.every((step) => step.probability === null) && (
        <p className="meta">Wahrscheinlichkeiten je Stufe liegen für diesen Vorschlag nicht vor.</p>
      )}
    </div>
  );
}

/** Belege des Einstufers mit Datum und Quelle, dazu der passende Abschnitt der Recherche (C2, C6). */
function Evidence({ view, judge }: { view: FactorView; judge: string }) {
  const p = view.proposal;
  return (
    <div>
      <p className="section-label">Belege</p>
      {p?.evidence?.length ? (
        <ul className="notes">
          {p.evidence.map((item) => (
            <li key={item.fact}>
              {item.fact}
              <span className="meta">
                {" "}
                · {citationDate(item.date)}
                {item.source ? `, ${item.source}` : ""}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="meta">{p ? `${judge} nennt keinen Befund; ohne Befund gilt die erfüllte Anforderung.` : "Noch nicht eingestuft."}</p>
      )}
      {view.research && (
        <details className="research-details">
          <summary>Abschnitt der Recherche</summary>
          <p className="research">{view.research}</p>
        </details>
      )}
    </div>
  );
}

/** Eigene Begründung (C5) und Verlauf (C7). */
function NoteAndHistory({ view, meta, judge, judgedOn }: Omit<CardProps, "notice">) {
  const p = view.proposal;
  const noteKey = `notiz.risk.${view.factor}`;
  const history = historyLines(view, judgedOn);
  return (
    <div className="basis-note">
      <label className="section-label" htmlFor={noteKey}>
        Deine Begründung
      </label>
      <input
        id={noteKey}
        name={noteKey}
        type="text"
        autoComplete="off"
        defaultValue={view.origin === "von Hand" ? (view.note ?? "") : ""}
        placeholder={p ? `Vorschlag ${percent(p.value, 1)}, ich … weil …` : "warum dieser Wert"}
      />
      <p className="section-label">Verlauf</p>
      <ul className="notes history">
        {history.map((line, index) =>
          line.kind === "proposal" ? (
            <li key="proposal">
              {isoDate(line.date)} · Vorschlag {judge}: {percent(line.value, 1)}{" "}
              <span className="meta">· sicher {percent(line.confidence, 0)}</span>
            </li>
          ) : (
            // biome-ignore lint/suspicious/noArrayIndexKey: Der Verlauf ändert sich nur mit einem neuen Laden der Seite.
            <li key={index}>
              {isoDate(line.date)} ·{" "}
              {line.value === null ? (
                "gelöscht, es galt wieder der Vorschlag"
              ) : (
                <>
                  {line.origin}: {percent(line.value, 1)}
                  {line.note ? <span className="meta"> · {line.note}</span> : null}
                </>
              )}
            </li>
          ),
        )}
        {history.length === 0 && <li className="meta">noch nichts gesetzt</li>}
      </ul>
      <p className="meta">Erlaubt {meta.range.text}.</p>
    </div>
  );
}

function BasisBody(props: Omit<CardProps, "notice">) {
  return (
    <div className="basis-body">
      <Ladder view={props.view} judge={props.judge} />
      <Evidence view={props.view} judge={props.judge} />
      <NoteAndHistory {...props} />
    </div>
  );
}

function basisSummary(view: FactorView): string {
  const count = view.proposal?.evidence?.length ?? 0;
  return `Grundlage${count === 0 ? "" : count === 1 ? " · ein Beleg" : ` · ${count} Belege`}`;
}

/** Karte zum Abarbeiten: Kopfzeile mit Vorschlag und Feld, Begründung des Einstufers, Grundlage zum Aufklappen. */
function FactorCard({ open, notice, ...props }: CardProps & { open: boolean }) {
  const { view, meta, judge } = props;
  return (
    <div className={`factor-card${view.value === undefined ? " open-factor" : ""}`} id={`faktor-${view.factor}`}>
      <div className="factor-head">
        <div>
          <label htmlFor={`risk.${view.factor}`} className="factor">
            {meta.label}
          </label>
          <span className="hint">{levelLine(view)}</span>
        </div>
        <ProposalChip view={view} judge={judge} />
        <ValueField view={view} meta={meta} />
        <div className="num current">
          <Current view={view} />
        </div>
      </div>
      {notice && <div className="notice factor-notice">{notice}</div>}
      <Reason view={view} judge={judge} />
      <details className="basis" open={open}>
        <summary>{basisSummary(view)}</summary>
        <BasisBody {...props} />
      </details>
    </div>
  );
}

/** Zeile der Liste zum Prüfen: geltender Wert mit Stufe und Herkunft; aufgeklappt Feld, Begründung und Grundlage. */
function FactorLine({ notice, ...props }: CardProps) {
  const { view, meta, judge } = props;
  return (
    <details className="factor-card factor-line" id={`faktor-${view.factor}`}>
      <summary className="factor-head">
        <div>
          <span className="factor">{meta.label}</span>
          <span className="hint">
            {levelLine(view)}
            {view.deviates && <span className="tag warn">weicht ab</span>}
            {notice && <span className="tag warn">Lage prüfen</span>}
          </span>
        </div>
        <ProposalChip view={view} judge={judge} />
        <div className="num current">
          <Current view={view} />
        </div>
      </summary>
      <div className="factor-line-body">
        <ValueField view={view} meta={meta} />
        {notice && <div className="notice factor-notice">{notice}</div>}
        <Reason view={view} judge={judge} tag={false} />
        <BasisBody {...props} />
      </div>
    </details>
  );
}

export function JudgementCards(props: {
  views: FactorView[];
  meta: Record<string, FactorMeta>;
  judge: string;
  judgedOn: string | null;
  /** Hinweis an der Karte eines Faktors; ein Faktor mit Hinweis steht nie bei den sicheren. */
  notices: Partial<Record<JudgedFactor, ReactNode>>;
  /** Urteilsfaktoren ohne Vorschlag des Einstufers (Finanzwerte: 2, 8, 9) in der gewohnten Form. */
  extraRows: ReactNode;
}) {
  const { views, meta, judge, judgedOn, notices, extraRows } = props;
  const card = (view: FactorView) => ({ view, meta: meta[view.factor]!, judge, judgedOn, notice: notices[view.factor] });

  if (allSet(views)) {
    return (
      <div className="factor-cards">
        {views.map((view) => (
          <FactorLine key={view.factor} {...card(view)} />
        ))}
        {extraRows}
      </div>
    );
  }

  const attention = (view: FactorView) => !view.safe || notices[view.factor] !== undefined;
  const open = openBases(views, attention);
  const first = views.filter(attention);
  const safe = views.filter((view) => !attention(view));
  const safeOpen = safe.filter((view) => view.value === undefined);
  return (
    <div className="factor-cards">
      {first.map((view) => (
        <FactorCard key={view.factor} {...card(view)} open={open.has(view.factor)} />
      ))}
      {safe.length > 0 && (
        <details className="safe-group">
          <summary>
            {safe.length === 1 ? "Ein sicherer Vorschlag" : `${safe.length} sichere Vorschläge`}
            <span className="meta">
              {" "}
              · ab {percent(SAFE_CONFIDENCE, 0)} Sicherheit, ohne Abzug: {safe.map((view) => meta[view.factor]!.label).join(", ")}
            </span>
          </summary>
          {safe.map((view) => (
            <FactorCard key={view.factor} {...card(view)} open={false} />
          ))}
        </details>
      )}
      {safeOpen.length > 0 && (
        <div className="row take-safe">
          <button type="submit" className="quiet" name="nur" value={safeOpen.map((view) => `risk.${view.factor}`).join(",")}>
            {safeOpen.length === 1 ? "Den sicheren Vorschlag übernehmen" : `Alle ${safeOpen.length} sicheren übernehmen`}
          </button>
        </div>
      )}
      {extraRows}
    </div>
  );
}

/** Was den Risikowert treibt (C8): Beitrag je Faktor als Balken; Urteilsfaktoren springen zu ihrer Karte. */
export function RiskDrivers(props: {
  drivers: { id: string; label: string; value: number; standIn: boolean; anchor: string | null }[];
  total: number;
}) {
  const max = Math.max(0.01, ...props.drivers.map((driver) => Math.abs(driver.value)));
  return (
    <section className="card">
      <details className="drivers" open>
        <summary className="card-head">
          <h2>Was den Risikowert treibt</h2>
          <span className="meta">zusammen {percent(props.total, 0)}</span>
        </summary>
        <ul className="driver-list">
          {props.drivers.map((driver) => (
            <li key={driver.id}>
              {driver.anchor ? <a href={driver.anchor}>{driver.label}</a> : <span>{driver.label}</span>}
              <span className={`driver-bar${driver.value < 0 ? " bonus" : ""}`}>
                <span style={{ width: `${Math.round((Math.abs(driver.value) / max) * 100)}%` }} />
              </span>
              <span className="num">
                {signed(driver.value)}
                {driver.standIn && <small> Ersatz</small>}
              </span>
            </li>
          ))}
        </ul>
        {props.drivers.length === 0 && <p className="card-body meta">Kein Faktor bringt einen Abzug.</p>}
      </details>
    </section>
  );
}
