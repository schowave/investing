import Link from "next/link";
import { germanNumber } from "../../numbers.ts";
import { dailyProfile } from "../../strategies/index.ts";
import { addStocks, setWatched } from "../actions.ts";
import { admissionPicks } from "../admission.ts";
import { amount, isoDate, percent } from "../format.ts";
import { Help } from "../help.tsx";
import { stockPath } from "../origin.ts";
import { PendingButton } from "../pendingButton.tsx";
import { SuggestField } from "../search.tsx";
import { SelectAll } from "../selectAll.tsx";
import { chosenStrategy, database } from "../server.ts";
import { session } from "../session.ts";
import { StockMarks } from "../stockMarks.tsx";
import { requestStock } from "../userActions.ts";
import { WatchChip } from "../watchChip.tsx";
import { isCandidateRow } from "../watchlistRows.ts";
import { watchlistView } from "../watchlistView.tsx";
import { LIMIT, stockpileFilter } from "./filter.ts";
import { Pager, pageOf } from "./pager.tsx";
import { stockpileSource } from "./source.ts";
import { StockpileTabs } from "./stockpileTabs.tsx";
import { stockpileExtension } from "./stockpileView.tsx";

export const dynamic = "force-dynamic";

/** So viele der besten Titel des Datenvorrats rechnet die Empfehlung mit; ein fokussiertes Ziel braucht ein bis zwei Dutzend. */
const ADMISSION_POOL = 100;
const number = (value: number) => germanNumber(value, 3, 0);

function WishForm({ query, wished }: { query: string; wished: boolean }) {
  if (wished) return <p role="status">Gewünscht; der Verwalter entscheidet, den Stand siehst du unter „Konto“.</p>;
  return (
    <form action={requestStock}>
      <input type="hidden" name="titel" value={query} />
      <PendingButton className="quiet" label={`„${query.slice(0, 40)}“ wünschen`} pendingLabel="Wird gesendet …" />
    </form>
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
    strategie?: string;
  }>;
}) {
  const params = await props.searchParams;
  const strategy = await chosenStrategy(params.strategie);
  const { user, admin, viewing } = await session();
  const { query, region, filter, assessed } = stockpileFilter(params, strategy.id, user.id);
  const db = database();
  const held = db.heldStockIds(user.id);
  const watched = db.watchlistIds(strategy.id, user.id);
  // Dieselbe Seite für jede Strategie; was eine Strategie mehr zeigt, kommt aus ihrer Erweiterung (stockpileView.tsx).
  const source = stockpileSource(strategy.id);
  const extension = stockpileExtension(strategy.id);
  const replaced = extension.replacesList?.(params) ?? false;
  const total = replaced ? 0 : source.count(db, filter);
  const { page, pages } = pageOf(params.seite, total, LIMIT);
  const rows = replaced ? [] : source.rows(db, filter, LIMIT, (page - 1) * LIMIT);
  const base = {
    q: query,
    region,
    risiko: params.risiko ?? "",
    rendite: params.rendite ?? "",
    alle: params.alle ?? "",
    neu: filter.outsideWatchlist ? "1" : "",
    bewertung: assessed ?? "",
    // Die Aktienseite blättert in derselben Liste (stockpileNeighbours); sie liest die Strategie aus der Rückkehradresse.
    strategie: strategy.id,
  };
  /** Adresse dieser Seite mit den Filtern; `extra` setzt Seite oder Lücke. */
  const here = (extra: Record<string, string> = {}) => `/vorrat?${new URLSearchParams({ ...base, ...extra })}`;
  const returnTo = here(page > 1 ? { seite: String(page) } : {});
  const ext = extension.build({ db, params, filter, strategyId: strategy.id, here, watched, held, rows });
  const ranked = ext.ranked ?? strategy.metricLabel;
  // Einstufen ist Sache des Verwalters (Spezifikation 6); andere sehen die Liste ohne Auswahl.
  const selection = admin && !viewing ? ext.selection : undefined;
  const metricTitle = strategy.metricLabel[0]!.toUpperCase() + strategy.metricLabel.slice(1);
  const activeFilters =
    [region, filter.includeImplausible ? "1" : "", filter.outsideWatchlist ? "1" : ""].filter(Boolean).length + (ext.filterCount ?? 0);

  // Empfehlung „Aufnehmen?“ (Szenario V7): Titel, die das Zielportfolio nähme, wenn sie auf der Watchlist stünden. Der Vorrat dafür
  // sind die besten Titel nach den Standardfiltern, unabhängig von Suche und Seite; die Watchlist trägt ihre Kandidaten bei.
  const candidates = (await watchlistView(strategy.id)).rows
    .filter(isCandidateRow)
    .map((row) => ({ stock: row.stock, metric: row.score.metric, riskScore: row.score.riskScore, doubtful: null }));
  const pool = source.rows(db, stockpileFilter({}, strategy.id).filter, ADMISSION_POOL);
  const picks = admissionPicks(candidates, pool, watched, dailyProfile(db, { strategy, profile: strategy.profiles[0]! }));
  const pickHint = ext.pickHint ?? "Käme ins Zielportfolio (erstes Profil, ohne Bestand), wenn er auf der Watchlist stünde";

  // Leere Liste: Ist gar nichts gerechnet (frische Datenbank) oder passt nur nichts zu Suche und Filter?
  const nothingComputed = !replaced && rows.length === 0 && source.count(db, {}) === 0;
  // Titel ohne Kennzahl (kein Kurs, zu wenige Jahre) erscheinen nur bei einer Suche.
  const listedIds = new Set(rows.map((r) => r.stock.id));
  const others = query.length >= 2 ? db.searchStocks(query, 40, user.id).filter((h) => !listedIds.has(h.stock.id)) : [];
  // Wer nicht selbst aufnehmen darf, wünscht sich einen unbekannten Titel (Spezifikation 6.3).
  const wishable = !admin && !viewing && query.length >= 2 && others.length === 0;
  const wished = wishable && db.stockRequests({ userId: user.id, open: true }).some((r) => r.query.toLowerCase() === query.toLowerCase());
  const startedJob = params.lauf ? db.job(Number(params.lauf)) : null;
  const watchButton = (id: string, target: string) =>
    viewing ? null : (
      <form action={setWatched.bind(null, strategy.id, id, !watched.has(id), target)}>
        <button className={!watched.has(id) && picks.has(id) ? "small" : "quiet small"} type="submit">
          {watched.has(id) ? "Entfernen" : "Aufnehmen"}
        </button>
      </form>
    );

  return (
    <>
      <div className="title-row">
        <div>
          <div className="title-line">
            <h1>Datenvorrat</h1>
            <Help label="Was zeigt der Datenvorrat?">
              <p>
                {ext.finding ?? `Alle gespeicherten Titel nach ${strategy.metricLabel} (${strategy.name}), Stand des letzten Abgleichs.`}
              </p>
              {ext.explain ?? <p>{strategy.metricNote}.</p>}
            </Help>
          </div>
        </div>
      </div>
      <StockpileTabs current="/vorrat" />
      {params.fehler && <div className="notice error">{params.fehler}</div>}
      {params.lauf && startedJob?.kind !== "judge" && (
        <div className="notice ok">
          Titel werden geladen und kommen auf die Watchlist. Stand: <Link href="/abgleich">Abgleich</Link>.
        </div>
      )}
      {/* Von der Watchlist („Titel aufnehmen“) kommt man mit ?aufnehmen=1 und landet gleich im offenen Feld. */}
      {admin && !viewing && (
        <details className="card" id="aufnehmen" open={params.aufnehmen === "1"}>
          <summary className="card-head">
            <h2>Titel aufnehmen</h2>
            <span className="meta">ISIN oder Symbol mit Börse; rund 11 Abrufe je Titel</span>
          </summary>
          <form className="card-body stack" action={addStocks}>
            <textarea
              name="titel"
              rows={4}
              aria-label="ISINs oder Symbole"
              placeholder={"GB0004544929 KAP.IL KSPI.US …\nauch eine kopierte Depotliste"}
            />
            <PendingButton label="Aufnehmen" pendingLabel="Wird geladen …" />
          </form>
        </details>
      )}
      <form className="card card-body filter-form" action="/vorrat">
        <input type="hidden" name="strategie" value={strategy.id} />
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
            {ext.filters}
            <label className="meta">
              <input type="checkbox" name="alle" value="1" defaultChecked={filter.includeImplausible} /> auch zweifelhafte Werte
            </label>
            <label className="meta">
              <input type="checkbox" name="neu" value="1" defaultChecked={filter.outsideWatchlist !== undefined} /> nur Titel außerhalb der
              Watchlist
            </label>
          </div>
        </details>
      </form>

      {replaced ? (
        ext.list
      ) : (
        <>
          <section className="card">
            <div className="card-head">
              <h2>{query ? `Treffer für „${query}"` : `Höchste ${ranked}`}</h2>
              <span className="meta">
                {nothingComputed
                  ? "Noch nichts gerechnet; das macht der tägliche Abgleich."
                  : rows.length === 0
                    ? ""
                    : `${number(total)} Titel`}
              </span>
            </div>
            {rows.length === 0 ? (
              <div className="empty stack">
                <p>Kein Titel passt zu Suche und Filter.</p>
                {wishable && <WishForm query={query} wished={wished} />}
              </div>
            ) : (
              <>
                {selection?.controls}
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        {selection && (
                          <th className="select" scope="col">
                            <SelectAll name="ids" label="Alle Titel dieser Seite auswählen" form={selection.form} />
                          </th>
                        )}
                        <th>Aktie</th>
                        <th className="num">{metricTitle}</th>
                        <th className="num">Kurs</th>
                        {ext.columns?.head}
                        <th>Watchlist</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => {
                        const { stock, price } = row;
                        return (
                          <tr key={stock.id}>
                            {selection && (
                              <td className="select">
                                <label className="hit">
                                  <input
                                    type="checkbox"
                                    name="ids"
                                    value={stock.id}
                                    form={selection.form}
                                    aria-label={`${stock.name} auswählen`}
                                  />
                                </label>
                              </td>
                            )}
                            <td>
                              {/* Am Telefon eine flache Zeile: Name höchstens zweizeilig, darunter Symbol, Chip und Merker (globals.css). */}
                              <div className="stock-cell">
                                <WatchChip watched={watched.has(stock.id)} suggested={picks.has(stock.id)} hint={pickHint} />
                                <Link className="name" href={stockPath(stock.id, returnTo)}>
                                  {stock.name}
                                </Link>
                                {ext.nameMark?.(row)}
                                <StockMarks held={held.has(stock.id)} />
                                <small>
                                  {stock.id}
                                  <span className="wide-only">
                                    {" "}
                                    · {stock.sector} · {stock.region}
                                  </span>
                                </small>
                              </div>
                            </td>
                            <td className="num">
                              <span className="return">{percent(row.metric)}</span>
                              {row.doubtful && <small title={row.doubtful}>zweifelhaft</small>}
                            </td>
                            <td className="num">
                              {price.value === null ? "–" : amount(price.value)}
                              {price.value !== null && (
                                <small>
                                  {price.currency}
                                  <span className="wide-only">, {isoDate(price.date)}</span>
                                </small>
                              )}
                            </td>
                            {ext.columns?.cells(row)}
                            <td>{watchButton(stock.id, returnTo)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
          <Pager page={page} pages={pages} count={rows.length} total={total} perPage={LIMIT} href={(p) => here({ seite: String(p) })} />
          {ext.footnote && (
            <p className="meta" style={{ marginTop: 10 }}>
              {ext.footnote}
            </p>
          )}
        </>
      )}

      {others.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>Weitere Treffer ohne {ranked}</h2>
            <span className="meta">ohne Wert{filter.includeImplausible ? "" : " oder zweifelhaft"}</span>
          </div>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Aktie</th>
                  <th className="wide-only">Branche</th>
                  {ext.otherColumn && <th className="num">{ext.otherColumn.head}</th>}
                  <th>Watchlist</th>
                </tr>
              </thead>
              <tbody>
                {others.map((hit) => (
                  <tr key={hit.stock.id}>
                    <td>
                      <div className="stock-cell">
                        <WatchChip watched={watched.has(hit.stock.id)} />
                        <Link className="name" href={stockPath(hit.stock.id, returnTo)}>
                          {hit.stock.name}
                        </Link>
                        <StockMarks held={held.has(hit.stock.id)} />
                        <small>
                          {hit.stock.id}
                          <span className="wide-only"> · {hit.stock.region}</span>
                        </small>
                      </div>
                    </td>
                    <td className="wide-only">{hit.stock.sector}</td>
                    {ext.otherColumn && <td className="num">{ext.otherColumn.cell(hit)}</td>}
                    <td>{watchButton(hit.stock.id, returnTo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {ext.after}
    </>
  );
}
