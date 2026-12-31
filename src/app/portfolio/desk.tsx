// Ein Portfolio in der Übersicht (Szenarien U2 bis U6): seine Vorschläge mit denselben Zeilen und Knöpfen wie auf seiner eigenen
// Seite, der Bestand mit einem Klick, und was die Kandidatensuche zuletzt brachte.

import Link from "next/link";
import type { Database } from "../../data/db.ts";
import { syncsFromWikifolio } from "../../data/wikifolio.ts";
import { candidatesRun, wikifolioRun } from "../../jobs/wikifolioRun.ts";
import { orderSheet } from "../../portfolio/orders.ts";
import type { LoadedPortfolio } from "../../portfolio/portfolioRun.ts";
import { prepareCandidatesFor, startWikifolioSync } from "../actions.ts";
import { isoDate } from "../format.ts";
import { Help } from "../help.tsx";
import { LiveUpdate } from "../liveUpdate.tsx";
import { PORTFOLIOS } from "../origin.ts";
import { orderContext } from "./[id]/orderContext.ts";
import { OrderHelp, OrderNotices, OrderRows, proposalText } from "./[id]/orderList.tsx";
import { WikifolioLive } from "./[id]/wikifolioLive.tsx";
import { UnconfirmedNotice } from "./unconfirmedNotice.tsx";

/** Neue Titel je Lauf, solange das Portfolio keine eigene Zahl für die Nacht hat. */
const CANDIDATES_DEFAULT = 5;

export function Desk(props: {
  db: Database;
  portfolio: ReturnType<Database["portfolios"]>[number];
  loaded: LoadedPortfolio;
  /** Schlüssel, die der Nutzer hinterlegt hat. */
  keys: { comdirect: boolean; wikifolio: boolean };
  /** Beim Ansehen nur lesen (ADR 0003). */
  viewing: boolean;
  /** Darf Läufe starten, die gemeinsame Bewertungen ändern. */
  operator: boolean;
  today: string;
  /** Meldungen des letzten Auftrags; nur an dem Portfolio, zu dem sie gehören. */
  query: { fehler?: string; auftrag?: string; zurueck?: string; orders?: string } | null;
}) {
  const { db, portfolio, loaded, keys, viewing, operator, today, query } = props;
  const entries = db.orders(portfolio.id);
  const sheet = orderSheet(loaded.view.rows, {
    source: portfolio.source,
    totalEur: loaded.view.totalEur,
    strategy: loaded.strategy.id,
    entries,
  });
  const synced = syncsFromWikifolio(portfolio, keys.wikifolio);
  const context = orderContext(db, portfolio, loaded, { here: PORTFOLIOS, readOnly: viewing, synced, entries, today });
  const run = synced ? wikifolioRun(db, portfolio.id) : null;
  const candidates =
    operator && portfolio.selection === "watchlist" && loaded.strategy.judgementBonus > 0 ? candidatesRun(db, portfolio.id) : null;
  const page = `/portfolio/${portfolio.id}`;
  const proposed = proposalText(sheet.now);
  const empty = loaded.view.totalEur === 0;
  return (
    <section className="card desk" id={`portfolio-${portfolio.id}`}>
      <div className="card-head">
        <div>
          <div className="title-line">
            <h2>
              <Link href={page}>{portfolio.name}</Link>
            </h2>
            <OrderHelp synced={synced} minimum={sheet.minimum} />
          </div>
          <p className="meta">
            {empty ? "noch kein Bestand" : proposed || (sheet.now.length > 0 ? "wartet auf Bewertungen" : "keine Vorschläge")}
          </p>
        </div>
        {!viewing &&
          (synced ? (
            <form action={startWikifolioSync.bind(null, portfolio.id)}>
              <button className="quiet" type="submit" disabled={run?.active != null}>
                {run?.active ? "Wird abgeglichen …" : "Bestand abgleichen"}
              </button>
            </form>
          ) : portfolio.source === "comdirect" && keys.comdirect ? (
            <Link className="button quiet" href={`${page}/comdirect`}>
              Aus comdirect übernehmen
            </Link>
          ) : (
            <Link className="button quiet" href={`${page}?ansicht=bestand`}>
              Bestand pflegen
            </Link>
          ))}
      </div>
      {query?.fehler && <div className="notice error">{query.fehler}</div>}
      {query && <OrderNotices query={query} entries={entries} context={context} />}
      {run && <WikifolioLive run={run} positions={loaded.holdings.size} />}
      <UnconfirmedNotice
        db={db}
        view={loaded.view}
        name={context.name}
        stockHref={context.stockHref}
        here={PORTFOLIOS}
        operator={operator}
      />
      <OrderRows sheet={sheet} context={context} />
      {candidates && (
        <>
          <form className="row desk-foot" action={prepareCandidatesFor.bind(null, portfolio.id)}>
            <input type="hidden" name="zurueck" value={PORTFOLIOS} />
            <input type="hidden" name="anzahl" value={portfolio.autoCandidates || CANDIDATES_DEFAULT} />
            <button className="quiet" type="submit" disabled={candidates.active !== null}>
              {candidates.active ? "Läuft …" : "Kandidaten suchen"}
            </button>
            <span className="meta">
              {candidates.latest?.summary
                ? `${isoDate(candidates.latest.finishedAt?.slice(0, 10) ?? null)}: ${candidates.latest.summary}`
                : "noch kein Lauf"}
            </span>
            <Help label="Was tut „Kandidaten suchen“?">
              <p>
                Der Lauf holt für die besten Titel des Datenvorrats Abschlüsse, Dividenden und Splits neu, lässt sie einstufen und nimmt auf
                die Watchlist, wer danach ins Ziel gehört. Orders gibt er nicht auf. Wie viele es nachts von selbst sind, steht in den
                Einstellungen des Portfolios.
              </p>
            </Help>
          </form>
          <LiveUpdate
            active={candidates.active !== null}
            running="Kandidaten werden aufgefrischt und eingestuft …"
            done="Kandidaten vorbereitet; was herauskam, steht am Portfolio."
          />
        </>
      )}
    </section>
  );
}
