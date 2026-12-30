import Link from "next/link";
import type { ReactNode } from "react";
import { BOND_KEY } from "../data/db.ts";
import { confirmedData } from "../portfolio/portfolioRun.ts";
import type { SyncReport } from "../sync/dailySync.ts";
import { rewatchStocks, unwatchStocks } from "./actions.ts";
import { isoDate, percent } from "./format.ts";
import { HELD_OPEN, HeldOutsideNotice } from "./heldOutside.tsx";
import { Help } from "./help.tsx";
import { stockPath } from "./origin.ts";
import { PendingButton } from "./pendingButton.tsx";
import { PruneBar } from "./pruneBar.tsx";
import { pruneCounts, pruneGroup, removedOf } from "./pruneGroups.ts";
import { SelectAll } from "./selectAll.tsx";
import { chosenStrategy, database, today } from "./server.ts";
import { session } from "./session.ts";
import { StockMarks } from "./stockMarks.tsx";
import { StrategyLine } from "./strategyRanking.tsx";
import { isCandidateRow, isOpenRow } from "./watchlistRows.ts";
import { watchlistView } from "./watchlistView.tsx";

export const dynamic = "force-dynamic";

function syncProblem(report: SyncReport): string {
  const parts: string[] = [];
  if (report.fxError) parts.push("Wechselkurse fehlen");
  if (report.priceErrors?.length) parts.push(`${report.priceErrors.length} Kurse nicht geladen`);
  if (report.pricesDeferred?.length) parts.push(`${report.pricesDeferred.length} Kurse folgen beim nächsten Lauf`);
  return parts.join(", ");
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

export default async function Ranking(props: {
  searchParams: Promise<{ strategie?: string; fehler?: string; entfernt?: string | string[]; bestand?: string }>;
}) {
  const params = await props.searchParams;
  const strategy = await chosenStrategy(params.strategie);
  const db = database();
  const { user, admin, viewing } = await session();
  // Dieselbe Seite für jede Strategie; was eine Strategie mehr zeigt, kommt aus ihrer Erweiterung (watchlistView.tsx).
  const { rows, minimum, extension: ext } = await watchlistView(strategy.id);
  const metric = strategy.metricLabel;
  const limitName = strategy.hurdle ? "Anleiherendite" : "Untergrenze";
  const candidates = rows.filter(isCandidateRow);
  const open = rows.filter(isOpenRow);
  const promising = open.filter((row) => row.clears && !row.score.doubtful);
  // Eine Untergrenze knapp über null (Dividendenrendite: Number.MIN_VALUE) heißt „über 0 %“, nicht „0,0 %“.
  const minimumText = minimum < 0.0005 ? "über 0 %" : percent(minimum);
  const metricTitle = metric[0]!.toUpperCase() + metric.slice(1);
  const chosen = rows.filter((row) => row.targetWeight > 0);
  // Kandidaten, die kein Portfolio kauft, bis ihre Daten bestätigt sind (Szenario R9).
  const unconfirmed = new Set(candidates.filter((row) => !confirmedData(db, row.stock, today())).map((row) => row.stock.id));
  const blocked = chosen.filter((row) => unconfirmed.has(row.stock.id)).length;
  const priceDates = db.latestPriceDates();
  const lastPrice =
    rows
      .map((row) => priceDates.get(row.stock.id))
      .filter((d): d is string => d !== undefined)
      .sort()
      .at(-1) ?? null;
  const firstBelow = rows.findIndex((row) => !row.above);
  // Ausmisten (Szenario R7): Gruppen für die Leiste, Bestand je Zeile, und nach dem Entfernen die Meldung mit „Rückgängig“.
  const held = db.heldStockIds(user.id);
  const pruneRows = rows.map((row) => ({ doubtful: row.score.doubtful !== null, clears: row.clears, excluded: row.excluded }));
  const groups = pruneCounts(pruneRows, strategy.hurdle);
  // Nur Titel, die noch draußen sind: nach „Rückgängig“ und Zurück im Browser bietet die Seite nichts mehr an.
  const watched = db.watchlistIds(strategy.id, user.id);
  const removed = removedOf(params.entfernt, (id) => db.stock(id) !== null && !watched.has(id));
  const lastSync = db.latestSyncRun();
  const problem = lastSync && !lastSync.ok ? syncProblem(lastSync.report as SyncReport) : "";
  const showOpen = strategy.judgementBonus > 0 || open.length > 0;
  // Beim Ansehen nur lesen: ohne Auswahlspalte (ADR 0003).
  const columns = (viewing ? 3 : 4) + (ext.columns?.count ?? 0);

  let finding: ReactNode;
  if (rows.length === 0)
    finding = (
      <>
        Noch leer; Titel findest du im <Link href={`/vorrat?strategie=${strategy.id}`}>Datenvorrat</Link>.
      </>
    );
  else if (candidates.length > 0) {
    const into = chosen.length === candidates.length ? "alle" : `${chosen.length} davon`;
    finding = `${plural(candidates.length, "Kandidat", "Kandidaten")}, ${into} im Zielportfolio${blocked > 0 ? `; ${blocked === 1 ? "einer" : blocked} ohne bestätigte Daten, kein Kauf` : ""}.`;
  } else if (open.length > 0) {
    finding = `Noch kein Kandidat${promising.length > 0 ? `; ${promising.length === 1 ? "einer liegt" : `${promising.length} liegen`} vorläufig über der ${limitName}` : ""}.`;
  } else finding = `Kein Titel über der ${limitName}.`;

  return (
    <>
      <div className="title-row">
        <div>
          <div className="title-line">
            <h1>Watchlist</h1>
            <Help label="Was zeigt die Watchlist?">
              <p>
                Deine Titel nach {strategy.metricLabel}, die höchste zuerst. Kandidaten kommen nach der Strategie ins Zielportfolio; die
                Spalte „Ziel“ zeigt ihr Gewicht. Ein Punkt vor dem Namen heißt: Hier ist noch etwas zu bewerten. „Daten offen“: Die Zahlen
                sind noch nicht bestätigt, so lange kauft kein Portfolio.
              </p>
              {!ext.legend && <p>{strategy.metricNote}.</p>}
              {ext.footnote && <p>{ext.footnote}</p>}
              <StrategyLine strategy={strategy} />
            </Help>
          </div>
          <p className="finding">{finding}</p>
        </div>
        {admin && !viewing && (
          <div className="title-actions">
            <Link className="button quiet" href="/vorrat?aufnehmen=1#aufnehmen">
              Titel aufnehmen
            </Link>
          </div>
        )}
      </div>

      {params.fehler && <div className="notice error">{params.fehler}</div>}
      <HeldOutsideNotice db={db} strategyId={strategy.id} user={user.id} open={params.bestand === HELD_OPEN} />
      {removed && (
        <form action={rewatchStocks} className="notice ok row">
          <span>{removed.count === 1 ? "Ein Titel" : `${removed.count} Titel`} entfernt; Bewertungen bleiben erhalten.</span>
          <input type="hidden" name="strategie" value={strategy.id} />
          {removed.ids.map((id) => (
            <input key={id} type="hidden" name="ids" value={id} />
          ))}
          {removed.ids.length > 0 && <PendingButton className="quiet" label="Rückgängig" pendingLabel="Wird zurückgeholt …" />}
        </form>
      )}

      {/* Am Telefon die Kennzahlen als eine Zeile, damit die Liste beim Öffnen sichtbar ist (Vorgabe 19.12.2026). */}
      <p className="figure-line narrow-block">
        {strategy.hurdle ? "Hürde" : "Untergrenze"} <strong>{minimumText}</strong> · Kandidaten{" "}
        <strong>
          {candidates.length} von {rows.length}
        </strong>
        {showOpen && (
          <>
            {" "}
            · offen <strong>{open.length}</strong>
          </>
        )}{" "}
        · Kurse vom <strong>{isoDate(lastPrice)}</strong>
      </p>
      <dl className="card figures subs-wide wide-block">
        <div className="figure">
          <dt>{strategy.hurdle ? "Hürde (Anleiherendite)" : "Untergrenze"}</dt>
          <dd>{minimumText}</dd>
          <span className="sub">
            {strategy.hurdle
              ? db.referenceRate(BOND_KEY) === null
                ? "fester Wert"
                : "zehnjährige Euro-Staatsanleihe"
              : `${metric} des ersten Profils`}
          </span>
        </div>
        <div className="figure">
          <dt>Kandidaten fürs Portfolio</dt>
          <dd className={candidates.length === 0 ? "muted-value" : ""}>
            {candidates.length} von {rows.length}
          </dd>
          <span className="sub">{strategy.hurdle ? "bewertet, über der Anleiherendite" : `${metric} über der Untergrenze`}</span>
        </div>
        {showOpen && (
          <div className="figure">
            <dt>Offene Bewertungen</dt>
            <dd className={open.length === 0 ? "muted-value" : ""}>{open.length}</dd>
            <span className="sub">{open.length === 0 ? "nichts zu tun" : (ext.openSub ?? "Eingaben fehlen")}</span>
          </div>
        )}
        <div className="figure">
          <dt>Kurse vom</dt>
          <dd>{isoDate(lastPrice)}</dd>
          <span className="sub">{problem || (lastSync ? "Abgleich vollständig" : "noch kein Abgleich")}</span>
        </div>
      </dl>

      <section className="card">
        <div className="card-head">
          <h2>{metricTitle}, höchste zuerst</h2>
          {ext.legend}
        </div>
        {rows.length === 0 ? (
          <p className="empty">Noch keine Titel.</p>
        ) : (
          <form action={unwatchStocks}>
            <input type="hidden" name="strategie" value={strategy.id} />
            {!viewing && ext.controls}
            {!viewing && <PruneBar name="ids" groups={groups} />}
            <div className="scroll">
              <table className="ranking">
                <thead>
                  <tr>
                    {!viewing && (
                      <th className="select" scope="col">
                        <SelectAll name="ids" label="Alle Titel auswählen" />
                      </th>
                    )}
                    <th>Aktie</th>
                    <th className="num">{metricTitle}</th>
                    {ext.columns?.head}
                    <th className="num">Ziel</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, index) => {
                    const { stock, score, targetWeight } = row;
                    // Punkt vor dem Namen statt Knopf oben (Vorgabe 20.12.2026): hier ist noch etwas zu tun.
                    const todo = ext.todo ? ext.todo(row) : isOpenRow(row) ? (strategy.incomplete?.reason ?? "Bewertung offen") : null;
                    return [
                      index === firstBelow && firstBelow > 0 ? (
                        <tr className="threshold" key="threshold">
                          <td colSpan={columns}>
                            {minimum < 0.0005 ? "Darunter nicht positiv" : `Darunter unter der ${limitName} von ${percent(minimum)}`}
                          </td>
                        </tr>
                      ) : null,
                      <tr key={stock.id} className={row.above ? "" : "below"}>
                        {!viewing && (
                          <td className="select">
                            <label className="hit">
                              <input
                                type="checkbox"
                                name="ids"
                                value={stock.id}
                                aria-label={`${stock.name} auswählen`}
                                data-gruppe={pruneGroup(pruneRows[index]!) ?? undefined}
                                data-bestand={held.has(stock.id) ? "1" : undefined}
                              />
                            </label>
                          </td>
                        )}
                        <td>
                          {/* Am Telefon eine flache Zeile wie im Datenvorrat: Name höchstens zweizeilig, darunter Symbol und Merker. */}
                          <div className="stock-cell">
                            <Link className="name" href={stockPath(stock.id)}>
                              {todo && (
                                <span className="todo-dot" title={todo}>
                                  <span className="sr-only">{todo}: </span>
                                </span>
                              )}
                              {stock.name}
                            </Link>
                            {ext.nameMark?.(row)}
                            <StockMarks held={held.has(stock.id)} />
                            <small>
                              <span className="narrow-only">{stock.id}</span>
                              <span className="wide-only">
                                {stock.sector} · {stock.region}
                              </span>
                            </small>
                          </div>
                        </td>
                        <td className="num">
                          <span className="return">{score.metric === null ? "–" : percent(score.metric)}</span>
                          {score.doubtful ? (
                            <small className="unsure">{score.doubtful}</small>
                          ) : score.metric === null ? (
                            <small>nicht berechenbar</small>
                          ) : (
                            ext.metricNote?.(row)
                          )}
                        </td>
                        {ext.columns?.cells(row)}
                        <td className="num">
                          {targetWeight > 0 ? percent(targetWeight, 0) : <span className="meta">–</span>}
                          {unconfirmed.has(stock.id) && <small className="unsure">Daten offen</small>}
                        </td>
                      </tr>,
                    ];
                  })}
                </tbody>
              </table>
            </div>
          </form>
        )}
      </section>
    </>
  );
}
