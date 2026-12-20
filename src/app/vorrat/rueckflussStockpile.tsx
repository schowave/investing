// Was der Datenvorrat bei der Rückflussrendite mehr zeigt (stockpileView.tsx): Rückfluss, Wachstum, Risiko und Bewertung je
// Titel, Einstufen mit Gemini (Szenario V6), Filter nach Risiko, Rendite und Bewertung, und die Listen der Titel ohne
// berechenbare Rendite mit ihren Gründen.

import Link from "next/link";
import type { RatingGap, ScreeningRow } from "../../data/db.ts";
import { judgeEstimates, judgeStates } from "../../jobs/judge.ts";
import { FINANCIAL_STAND_INS } from "../../strategies/rueckflussrendite/calc/risk.ts";
import { LEVELS_VERSION } from "../../strategies/rueckflussrendite/judgement/factors.ts";
import { MAX_PAYOUT_YIELD, MIN_PRICE_TO_EARNINGS } from "../../strategies/rueckflussrendite/valuation/valuation.ts";
import { setWatched, startJudging } from "../actions.ts";
import { AutoRefresh } from "../autoRefresh.tsx";
import { amount, isoDate, percent, SOURCE_LABEL } from "../format.ts";
import { JudgeControls } from "../judgeControls.tsx";
import { JudgeMark } from "../judgeMark.tsx";
import { stockPath } from "../origin.ts";
import { today } from "../server.ts";
import { StockMarks } from "../stockMarks.tsx";
import { WatchChip } from "../watchChip.tsx";
import { ASSESSED_OPTIONS, LIMIT, RETURN_OPTIONS, RISK_OPTIONS } from "./filter.ts";
import { Pager, pageOf } from "./pager.tsx";
import type { StockpileRow } from "./source.ts";
import type { StockpileContext, StockpileExtension, StockpileParts } from "./stockpileView.tsx";

const GAP_LABELS: Record<RatingGap, { title: string; hint: string }> = {
  "kurs-nicht-abrufbar": {
    title: "Kurs nicht abrufbar",
    hint: "der Abruf bei EODHD ist gescheitert, meist ein eingestellter Titel oder ein unbekanntes Symbol; der Abgleich versucht es höchstens alle 30 Tage",
  },
  "rueckfluss-null": { title: "Rückfluss 0", hint: "keine Dividende, keine Rückkäufe: ohne Rückfluss gibt es keine Rendite" },
  "kein-kurs": { title: "Kein Kurs", hint: "es liegt kein Kurs oder kein Wechselkurs vor" },
  "wachstum-fehlt": { title: "Wachstum unbekannt", hint: "aus den Zahlen ergibt sich kein Vorschlag für das Wachstum" },
  "rueckfluss-fehlt": { title: "Rückfluss unbekannt", hint: "aus den Zahlen ergibt sich kein Vorschlag für den Rückfluss" },
  "keine-loesung": { title: "Keine Lösung", hint: "die Eingaben ergeben keine Rendite" },
};
const GAP_ORDER = Object.keys(GAP_LABELS) as RatingGap[];
const number = (value: number) => value.toLocaleString("de-DE");
const isGap = (value: string | undefined): value is RatingGap => value !== undefined && value in GAP_LABELS;
const detail = (row: StockpileRow) => row.detail as ScreeningRow;

/** Woher die Werte von Hand stammen; ohne Bewertung ein Strich. */
function AssessmentTag({ value }: { value: { source: keyof typeof SOURCE_LABEL; date: string | null } | undefined }) {
  if (!value) return <span className="meta">–</span>;
  const label = SOURCE_LABEL[value.source];
  if (value.source === "vorschlag")
    return (
      <span className="meta" title="Eingestuft, übernommen ist nichts">
        {label}
      </span>
    );
  return (
    <span
      className={`tag ${value.source === "opus" ? "ok" : ""}`}
      title={value.date ? `zuletzt gesetzt am ${isoDate(value.date)}` : undefined}
    >
      {label}
      {value.date ? ` ${isoDate(value.date).slice(0, 6)}` : ""}
    </span>
  );
}

function build(context: StockpileContext): StockpileParts {
  const { db, params, filter, here, watched, held, rows, strategyId } = context;
  const ids = rows.map((row) => row.stock.id);
  const sources = db.assessmentSources(ids, LEVELS_VERSION);
  const judging = judgeStates(db, ids);
  const gap = isGap(params.luecke) ? params.luecke : undefined;
  const gaps = db.ratingGaps(filter);
  const gapTotal = GAP_ORDER.reduce((sum, key) => sum + gaps[key], 0);
  const assessed = filter.assessed;

  // Die Listen ohne Rendite sind Wege zu Randfällen: unter der Hauptliste, oben nur, solange man in einer von ihnen blättert.
  const gapsCard = gapTotal > 0 && (
    <section className="card">
      <div className="card-head">
        <h2>Ohne berechenbare Rendite</h2>
        <span className="meta">{number(gapTotal)} Titel, die nur über diese Listen oder die Suche zu finden sind</span>
      </div>
      <ul className="gap-list">
        {GAP_ORDER.filter((key) => gaps[key] > 0).map((key) => (
          <li key={key}>
            <Link href={here({ luecke: key })} aria-current={gap === key ? "true" : undefined}>
              <strong>{GAP_LABELS[key].title}</strong> <span className="num">{number(gaps[key])}</span>
            </Link>
            <span className="meta">{GAP_LABELS[key].hint}</span>
          </li>
        ))}
      </ul>
    </section>
  );

  let list: StockpileParts["list"];
  if (gap) {
    const { page, pages } = pageOf(params.seite, gaps[gap], LIMIT);
    const gapRows = db.unrated(gap, filter, LIMIT, (page - 1) * LIMIT);
    const returnTo = here({ luecke: gap, ...(page > 1 ? { seite: String(page) } : {}) });
    list = (
      <>
        {gapsCard}
        <section className="card">
          <div className="card-head">
            <h2>
              {GAP_LABELS[gap].title}: {number(gaps[gap])} Titel
            </h2>
            <Link href={here()}>← Zur Liste</Link>
          </div>
          <p className="hint" style={{ padding: "4px var(--pad) 0" }}>
            {GAP_LABELS[gap].hint}. Öffne einen Titel und trage selbst einen Wert ein, wenn du ihn trotzdem bewerten willst.
          </p>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Aktie</th>
                  <th>Branche</th>
                  <th className="num">Kurs</th>
                  <th>Watchlist</th>
                </tr>
              </thead>
              <tbody>
                {gapRows.map(({ stock, row }) => (
                  <tr key={stock.id}>
                    <td>
                      <WatchChip watched={watched.has(stock.id)} />
                      <Link className="name" href={stockPath(stock.id, returnTo)}>
                        {stock.name}
                      </Link>
                      <StockMarks held={held.has(stock.id)} />
                      <small>
                        {stock.id} · {stock.region}
                      </small>
                    </td>
                    <td>{stock.sector}</td>
                    <td className="num">{amount(row.price)}</td>
                    <td>
                      <form action={setWatched.bind(null, strategyId, stock.id, !watched.has(stock.id), returnTo)}>
                        <button className="quiet small" type="submit">
                          {watched.has(stock.id) ? "Entfernen" : "Aufnehmen"}
                        </button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <Pager
          page={page}
          pages={pages}
          count={gapRows.length}
          total={gaps[gap]}
          perPage={LIMIT}
          href={(p) => here({ luecke: gap, seite: String(p) })}
        />
      </>
    );
  }

  return {
    finding: "Alle gespeicherten Titel nach vorläufiger innerer Rendite der Rückflussrendite, gerechnet allein aus den Vorschlägen.",
    explain: (
      <details className="explain">
        <summary>Warum vorläufig?</summary>
        <p>
          Dein Urteil fehlt noch, der Risikowert ist deshalb eine Untergrenze. Ausnahme Finanzwerte: Für Finanzierung, Kapitalrendite und
          EBIT-Marge gibt es dort keinen Vorschlag, bis zu deinem Urteil zählen sie mit einem Ersatzabzug von zusammen{" "}
          {percent(Object.values(FINANCIAL_STAND_INS).reduce((sum, value) => sum + value, 0))}.
        </p>
      </details>
    ),
    ranked: "vorläufige Rendite",
    filterCount: [params.risiko, params.rendite, assessed].filter(Boolean).length,
    filters: (
      <>
        <select name="risiko" defaultValue={params.risiko ?? ""} aria-label="Risiko">
          {RISK_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <select name="rendite" defaultValue={params.rendite ?? ""} aria-label="Rendite">
          {RETURN_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <select name="bewertung" defaultValue={assessed ?? ""} aria-label="Bewertung">
          {ASSESSED_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </>
    ),
    // Die Zeilen haben eigene Formulare (Watchlist); die Kästchen gehören über `form` zu diesem (Szenario V6).
    selection: {
      form: "einstufen",
      controls: (
        <>
          <form id="einstufen" action={startJudging} />
          <JudgeControls
            form="einstufen"
            returnTo={here(params.seite ? { seite: params.seite } : {})}
            estimate={judgeEstimates(db, [], today())}
          />
          {/* Solange ein Lauf Titel dieser Seite einstuft, lädt sie sich neu: Spinner weg, Funkeln da. */}
          <AutoRefresh active={[...judging.values()].includes("läuft")} seconds={5} />
        </>
      ),
    },
    nameMark: (row) => <JudgeMark state={judging.get(row.stock.id)} />,
    pickHint:
      "Käme mit seiner vorläufigen inneren Rendite und dem bisherigen Risiko ins Zielportfolio (erstes Profil, ohne Bestand), wenn er auf der Watchlist stünde",
    columns: {
      head: (
        <>
          <th className="num">Rückfluss</th>
          <th className="num">Wachstum</th>
          <th className="num">Risiko bisher</th>
          <th>Bewertung</th>
        </>
      ),
      cells: (row) => (
        <>
          <td className="num">{amount(detail(row).payoutLevel)}</td>
          <td className="num">{percent(detail(row).growth)}</td>
          <td className="num">{percent(row.riskScore, 0)}</td>
          <td>
            <AssessmentTag value={sources.get(row.stock.id)} />
          </td>
        </>
      ),
    },
    list,
    footnote: (
      <>
        Ausgeblendet sind Titel, deren Rückfluss über {percent(MAX_PAYOUT_YIELD, 0)} des Kurses oder deren Kurs unter dem{" "}
        {MIN_PRICE_TO_EARNINGS}-Fachen des Gewinnniveaus liegt, und Titel mit unbereinigtem Aktiensplit. Das sind meist Datenfehler.
      </>
    ),
    after: !gap && gapsCard,
    otherColumn: {
      head: "Geschäftsjahre",
      cell: ({ fiscalYears }) => (fiscalYears < 10 ? <span className="tag warn">{fiscalYears}</span> : fiscalYears),
    },
  };
}

export const rueckflussStockpile: StockpileExtension = {
  replacesList: (params) => isGap(params.luecke),
  build,
};
