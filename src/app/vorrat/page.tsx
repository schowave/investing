import Link from "next/link";
import type { RatingGap } from "../../data/db.ts";
import { judgeEstimates, judgeStates } from "../../jobs/judge.ts";
import { FINANCIAL_STAND_INS } from "../../strategies/rueckflussrendite/calc/risk.ts";
import { LEVELS_VERSION } from "../../strategies/rueckflussrendite/judgement/factors.ts";
import { MAX_PAYOUT_YIELD, MIN_PRICE_TO_EARNINGS } from "../../strategies/rueckflussrendite/valuation/valuation.ts";
import { addStocks, setWatched, startJudging } from "../actions.ts";
import { admissionPicks } from "../admission.ts";
import { AutoRefresh } from "../autoRefresh.tsx";
import { amount, isoDate, percent, SOURCE_LABEL } from "../format.ts";
import { JudgeControls, JudgingNotice } from "../judgeControls.tsx";
import { JudgeMark } from "../judgeMark.tsx";
import { stockPath } from "../origin.ts";
import { PendingButton } from "../pendingButton.tsx";
import { SuggestField } from "../search.tsx";
import { SelectAll } from "../selectAll.tsx";
import { chosenStrategy, database, today, watchlistRanking } from "../server.ts";
import { StockMarks } from "../stockMarks.tsx";
import { WatchChip } from "../watchChip.tsx";
import { ASSESSED_OPTIONS, LIMIT, RETURN_OPTIONS, RISK_OPTIONS, stockpileFilter } from "./filter.ts";

/** So viele der besten Titel des Datenvorrats rechnet die Empfehlung mit; ein fokussiertes Ziel braucht ein bis zwei Dutzend. */
const ADMISSION_POOL = 100;

import { StockpileTabs } from "./stockpileTabs.tsx";

export const dynamic = "force-dynamic";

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

export default async function Stockpile(props: {
  searchParams: Promise<{
    q?: string;
    region?: string;
    risiko?: string;
    rendite?: string;
    alle?: string;
    neu?: string;
    bewertung?: string;
    seite?: string;
    luecke?: string;
    lauf?: string;
    fehler?: string;
    aufnehmen?: string;
  }>;
}) {
  const params = await props.searchParams;
  const strategy = await chosenStrategy();
  const { query, region, filter, assessed } = stockpileFilter(params, strategy.id);
  const db = database();
  const activeFilters = [
    region,
    params.risiko,
    params.rendite,
    assessed,
    filter.includeImplausible ? "1" : "",
    filter.outsideWatchlist ? "1" : "",
  ].filter(Boolean).length;
  const held = db.heldStockIds();
  const watched = db.watchlistIds(strategy.id);
  // Die Rückflussrendite reiht mit ihren Eingaben und Lücken (`screening`), jede andere Strategie nach ihrer Kennzahl.
  const own = strategy.id === "rueckflussrendite";
  const gap = own && isGap(params.luecke) ? params.luecke : undefined;
  const total = gap ? 0 : own ? db.countScreening(filter) : db.countStrategyScreening(strategy.id, filter);
  const pages = Math.max(1, Math.ceil(total / LIMIT));
  const rawPage = Number(params.seite);
  const page = Number.isInteger(rawPage) ? Math.min(Math.max(rawPage, 1), pages) : 1;
  const ranked = gap || !own ? [] : db.screening(filter, LIMIT, (page - 1) * LIMIT);
  const byMetric = own ? [] : db.strategyScreening(strategy.id, filter, LIMIT, (page - 1) * LIMIT);
  const sources = db.assessmentSources(
    ranked.map((r) => r.stock.id),
    LEVELS_VERSION,
  );
  const judging = judgeStates(
    db,
    ranked.map((r) => r.stock.id),
  );
  // Empfehlung „Aufnehmen?“ (Szenario V7): Titel, die das Zielportfolio nähme, wenn sie auf der Watchlist stünden. Der Vorrat dafür
  // sind die besten Titel nach den Standardfiltern, unabhängig von Suche und Seite.
  const profile = strategy.profiles[0]!.values;
  const picks = own
    ? admissionPicks(watchlistRanking(), db.screening(stockpileFilter({}, strategy.id).filter, ADMISSION_POOL), watched, profile)
    : new Set<string>();
  const barHint =
    "Käme mit seiner vorläufigen inneren Rendite und dem bisherigen Risiko ins Zielportfolio (erstes Profil, ohne Bestand), wenn er auf der Watchlist stünde";
  // Die Listen ohne Rendite gehören zur Rückflussrendite; für jede andere Strategie bleibt die Zählung über den Datenvorrat aus.
  const gaps = own ? db.ratingGaps(filter) : (Object.fromEntries(GAP_ORDER.map((key) => [key, 0])) as ReturnType<typeof db.ratingGaps>);
  const gapTotal = GAP_ORDER.reduce((sum, key) => sum + gaps[key], 0);
  const gapPage = gap ? db.unrated(gap, filter, LIMIT, (page - 1) * LIMIT) : [];
  const gapPages = gap ? Math.max(1, Math.ceil(gaps[gap] / LIMIT)) : 1;
  // Leere Liste: Ist gar nichts gerechnet (frische Datenbank) oder passt nur nichts zu Suche und Filter?
  const listed = own ? ranked.length : byMetric.length;
  const nothingComputed = !gap && listed === 0 && (own ? db.countScreening({}) : db.countStrategyScreening(strategy.id, {})) === 0;
  // Titel ohne berechenbare Rendite (kein Kurs, zu wenige Jahre) erscheinen nur bei einer Suche.
  const rankedIds = new Set([...ranked, ...byMetric].map((r) => r.stock.id));
  const others = query.length >= 2 ? db.searchStocks(query, 40).filter((h) => !rankedIds.has(h.stock.id)) : [];
  const startedJob = params.lauf ? db.job(Number(params.lauf)) : null;
  const base = {
    q: query,
    region,
    risiko: params.risiko ?? "",
    rendite: params.rendite ?? "",
    alle: params.alle ?? "",
    neu: filter.outsideWatchlist ? "1" : "",
    bewertung: assessed ?? "",
    // Die Aktienseite blättert in derselben Liste (stockpileNeighbours); sie liest die Strategie aus der Rückkehradresse.
    ...(own ? {} : { strategie: strategy.id }),
  };
  /** Adresse dieser Seite mit den Filtern; `extra` setzt Seite oder Lücke. */
  const here = (extra: Record<string, string> = {}) => `/vorrat?${new URLSearchParams({ ...base, ...extra })}`;
  const returnTo = here({ ...(gap ? { luecke: gap } : {}), ...(page > 1 ? { seite: String(page) } : {}) });
  const lastPage = gap ? gapPages : pages;
  const first = (page - 1) * LIMIT + 1;
  const pager = (count: number) =>
    lastPage > 1 && (
      <nav className="pager" aria-label="Seiten">
        <span className="meta">
          Treffer {number(first)}–{number(first + count - 1)} von {number(gap ? gaps[gap] : total)}
        </span>
        {page > 1 ? <Link href={here({ ...(gap ? { luecke: gap } : {}), seite: String(page - 1) })}>← Vorherige</Link> : <span />}
        {page < lastPage ? <Link href={here({ ...(gap ? { luecke: gap } : {}), seite: String(page + 1) })}>Weitere →</Link> : <span />}
      </nav>
    );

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

  return (
    <>
      <div className="title-row">
        <div>
          <h1>Datenvorrat</h1>
          <p className="finding">
            {own
              ? "Alle gespeicherten Titel nach vorläufiger innerer Rendite der Rückflussrendite, gerechnet allein aus den Vorschlägen."
              : `Alle gespeicherten Titel nach ${strategy.metricLabel} (${strategy.name}), Stand des letzten Abgleichs.`}
          </p>
          {!own && <p className="meta">{strategy.metricNote}.</p>}
          {own && (
            <details className="explain">
              <summary>Warum vorläufig?</summary>
              <p>
                Dein Urteil fehlt noch, der Risikowert ist deshalb eine Untergrenze. Ausnahme Finanzwerte: Für Finanzierung, Kapitalrendite
                und EBIT-Marge gibt es dort keinen Vorschlag, bis zu deinem Urteil zählen sie mit einem Ersatzabzug von zusammen{" "}
                {percent(Object.values(FINANCIAL_STAND_INS).reduce((sum, value) => sum + value, 0))}.
              </p>
            </details>
          )}
        </div>
      </div>
      <StockpileTabs current="/vorrat" />
      {params.fehler && <div className="notice error">{params.fehler}</div>}
      {startedJob?.kind === "judge" && <JudgingNotice />}
      {params.lauf && startedJob?.kind !== "judge" && (
        <div className="notice ok">
          Die Titel werden im Hintergrund geladen und kommen auf die Watchlist. Stand auf der Seite <Link href="/abgleich">Abgleich</Link>.
        </div>
      )}
      {/* Von der Watchlist („Titel aufnehmen“) kommt man mit ?aufnehmen=1 und landet gleich im offenen Feld. */}
      <details className="card" id="aufnehmen" open={params.aufnehmen === "1"}>
        <summary className="card-head">
          <h2>Titel aufnehmen</h2>
          <span className="meta">über ISIN oder Symbol mit Börse, je Titel rund 11 Abrufe</span>
        </summary>
        <form className="card-body stack" action={addStocks}>
          <textarea
            name="titel"
            rows={4}
            aria-label="ISINs oder Symbole"
            placeholder={"GB0004544929 US16119P1084\noder KAP.IL KSPI.US – eine kopierte Depotliste geht auch"}
          />
          <PendingButton label="Laden und auf die Watchlist" pendingLabel="Wird eingestellt …" />
        </form>
      </details>
      <form className="card card-body filter-form" action="/vorrat">
        <div className="row">
          <SuggestField
            key={query}
            defaultValue={query}
            placeholder="Name, Symbol oder ISIN"
            label="Datenvorrat durchsuchen: Name, Symbol oder ISIN"
          />
          <button type="submit">Anzeigen</button>
        </div>
        {/* Die Suche reicht meist; die übrigen Filter aufklappbar, offen, sobald einer gesetzt ist. */}
        <details className="filters" open={activeFilters > 0}>
          <summary>Filter{activeFilters > 0 ? ` (${activeFilters} gesetzt)` : ""}</summary>
          <div className="row">
            <select name="region" defaultValue={region} aria-label="Region">
              <option value="">alle Regionen</option>
              {db.regions().map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            {own && (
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
                <label className="meta">
                  <input type="checkbox" name="alle" value="1" defaultChecked={filter.includeImplausible} /> auch Titel mit unplausiblen
                  Zahlen
                </label>
              </>
            )}
            {!own && (
              <label className="meta">
                <input type="checkbox" name="alle" value="1" defaultChecked={filter.includeImplausible} /> auch zweifelhafte Werte
              </label>
            )}
            <label className="meta">
              <input type="checkbox" name="neu" value="1" defaultChecked={filter.outsideWatchlist !== undefined} /> nur Titel außerhalb der
              Watchlist
            </label>
          </div>
        </details>
      </form>

      {gap && gapsCard}

      {gap && (
        <section className="card">
          <div className="card-head">
            <h2>
              {GAP_LABELS[gap].title}: {number(gaps[gap])} Titel
            </h2>
            <Link href={here()}>← Zur Watchlist</Link>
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
                {gapPage.map(({ stock, row }) => (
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
                      <form action={setWatched.bind(null, strategy.id, stock.id, !watched.has(stock.id), returnTo)}>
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
      )}
      {gap && pager(gapPage.length)}

      {!own && (
        <>
          <section className="card">
            <div className="card-head">
              <h2>{query ? `Treffer für „${query}"` : `Höchste ${strategy.metricLabel}`}</h2>
              <span className="meta">
                {nothingComputed
                  ? `Keine Titel mit ${strategy.metricLabel}. Der Datenvorrat wird beim täglichen Abgleich nach ${strategy.name} gerechnet.`
                  : byMetric.length === 0
                    ? "Kein Titel passt zu Suche und Filter."
                    : `${number(total)} Titel, höchste ${strategy.metricLabel} zuerst.`}
              </span>
            </div>
            {byMetric.length === 0 ? (
              <p className="empty">Nichts gefunden. Ohne Filter erscheinen die Titel mit der höchsten {strategy.metricLabel}.</p>
            ) : (
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Aktie</th>
                      <th className="num">{strategy.metricLabel}</th>
                      <th className="num">Kurs</th>
                      <th>Watchlist</th>
                    </tr>
                  </thead>
                  <tbody>
                    {byMetric.map(({ stock, row }) => {
                      const price = db.latestPrice(stock.id);
                      return (
                        <tr key={stock.id}>
                          <td>
                            <WatchChip watched={watched.has(stock.id)} />
                            <Link className="name" href={stockPath(stock.id, returnTo)}>
                              {stock.name}
                            </Link>
                            <StockMarks held={held.has(stock.id)} />
                            <small>
                              {stock.id} · {stock.sector} · {stock.region}
                            </small>
                          </td>
                          <td className="num">
                            <span className="return">{percent(row.metric)}</span>
                            {row.doubtful && <small title={row.doubtful}>zweifelhaft</small>}
                          </td>
                          <td className="num">
                            {price ? amount(price.close) : "–"}
                            {price && (
                              <small>
                                {stock.priceCurrency}, {isoDate(price.date)}
                              </small>
                            )}
                          </td>
                          <td>
                            <form action={setWatched.bind(null, strategy.id, stock.id, !watched.has(stock.id), returnTo)}>
                              <button className="quiet small" type="submit">
                                {watched.has(stock.id) ? "Entfernen" : "Aufnehmen"}
                              </button>
                            </form>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          {pager(byMetric.length)}
        </>
      )}

      {own && !gap && (
        <>
          <section className="card">
            <div className="card-head">
              <h2>{query ? `Treffer für „${query}"` : "Höchste vorläufige Rendite"}</h2>
              <span className="meta">
                {nothingComputed
                  ? "Keine Titel mit berechenbarer Rendite. Der Datenvorrat wird beim täglichen Abgleich bewertet."
                  : ranked.length === 0
                    ? "Kein Titel passt zu Suche und Filter."
                    : `${number(total)} Titel, höchste vorläufige Rendite zuerst.`}
              </span>
            </div>
            {ranked.length === 0 ? (
              <p className="empty">Nichts gefunden. Ohne Filter erscheinen die Titel mit der höchsten vorläufigen Rendite.</p>
            ) : (
              <div className="scroll">
                {/* Die Zeilen haben eigene Formulare (Watchlist); die Kästchen gehören über `form` zu diesem (Szenario V6). */}
                <form id="einstufen" action={startJudging} />
                <JudgeControls form="einstufen" returnTo={returnTo} estimate={judgeEstimates(db, [], today())} />
                {/* Solange ein Lauf Titel dieser Seite einstuft, lädt sie sich neu: Spinner weg, Funkeln da. */}
                <AutoRefresh active={[...judging.values()].includes("läuft")} seconds={5} />
                <table>
                  <thead>
                    <tr>
                      <th className="select" scope="col">
                        <SelectAll name="ids" label="Alle Titel dieser Seite auswählen" form="einstufen" />
                      </th>
                      <th>Aktie</th>
                      <th className="num">Innere Rendite</th>
                      <th className="num">Kurs</th>
                      <th className="num">Rückfluss</th>
                      <th className="num">Wachstum</th>
                      <th className="num">Risiko bisher</th>
                      <th>Bewertung</th>
                      <th>Watchlist</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ranked.map(({ stock, row }) => (
                      <tr key={stock.id}>
                        <td className="select">
                          <input type="checkbox" name="ids" value={stock.id} form="einstufen" aria-label={`${stock.name} auswählen`} />
                        </td>
                        <td>
                          <WatchChip watched={watched.has(stock.id)} suggested={picks.has(stock.id)} hint={barHint} />
                          <Link className="name" href={stockPath(stock.id, returnTo)}>
                            {stock.name}
                          </Link>
                          <JudgeMark state={judging.get(stock.id)} />
                          <StockMarks held={held.has(stock.id)} />
                          <small>
                            {stock.id} · {stock.sector} · {stock.region}
                          </small>
                        </td>
                        <td className="num">
                          <span className="return">{percent(row.innerReturn)}</span>
                          {row.implausible && <small>unplausibel</small>}
                        </td>
                        <td className="num">
                          {amount(row.price)}
                          <small>
                            {stock.reportingCurrency}, {isoDate(row.priceDate)}
                          </small>
                        </td>
                        <td className="num">{amount(row.payoutLevel)}</td>
                        <td className="num">{percent(row.growth)}</td>
                        <td className="num">{percent(row.riskScore, 0)}</td>
                        <td>
                          <AssessmentTag value={sources.get(stock.id)} />
                        </td>
                        <td>
                          <form action={setWatched.bind(null, strategy.id, stock.id, !watched.has(stock.id), returnTo)}>
                            <button className={!watched.has(stock.id) && picks.has(stock.id) ? "small" : "quiet small"} type="submit">
                              {watched.has(stock.id) ? "Entfernen" : "Aufnehmen"}
                            </button>
                          </form>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          {pager(ranked.length)}
          <p className="meta" style={{ marginTop: 10 }}>
            Ausgeblendet sind Titel, deren Rückfluss über {percent(MAX_PAYOUT_YIELD, 0)} des Kurses oder deren Kurs unter dem{" "}
            {MIN_PRICE_TO_EARNINGS}-Fachen des Gewinnniveaus liegt, und Titel mit unbereinigtem Aktiensplit. Das sind meist Datenfehler.
          </p>
        </>
      )}

      {others.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>{own ? "Weitere Treffer ohne berechenbare Rendite" : `Weitere Treffer ohne ${strategy.metricLabel}`}</h2>
            {!own && (
              <span className="meta">
                Titel der Suche ohne {strategy.metricLabel} über null{filter.includeImplausible ? "" : " oder mit zweifelhaftem Wert"}
              </span>
            )}
          </div>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Aktie</th>
                  <th>Branche</th>
                  {own && <th className="num">Geschäftsjahre</th>}
                  <th>Watchlist</th>
                </tr>
              </thead>
              <tbody>
                {others.map(({ stock, fiscalYears }) => (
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
                    {own && <td className="num">{fiscalYears < 10 ? <span className="tag warn">{fiscalYears}</span> : fiscalYears}</td>}
                    <td>
                      <form action={setWatched.bind(null, strategy.id, stock.id, !watched.has(stock.id), returnTo)}>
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
      )}

      {!gap && gapsCard}
    </>
  );
}
