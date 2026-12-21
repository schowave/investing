// Gemeinsame Aktienseite jeder Strategie ohne eigene Seite (Szenarien D der Aktienseite; eigene Seiten in `OWN_STOCK_PAGES`).
// Gemeinsam mit der Ansicht der Rückflussrendite sind Kopf, Bestandszeile, Kursverlauf und Zahlen; Kacheln und Herleitung
// liefert die Strategie (`Strategy.explain`), sonst kommen Kennzahl und Gründe aus `score` (`scoreExplanation`). Die Herleitung steht im Überblick neben der Dividende, ohne eigenen Reiter (Vorgabe 20.12.2026).

import Link from "next/link";
import type { ReactNode } from "react";
import type { Stock } from "../../../data/db.ts";
import { stockJobs } from "../../../jobs/stockJobs.ts";
import { loadPortfolio } from "../../../portfolio/portfolioRun.ts";
import { STRATEGIES, type Strategy } from "../../../strategies/index.ts";
import { strategyRanking } from "../../../strategies/ranking.ts";
import { valuationCache } from "../../../strategies/rueckflussrendite/index.ts";
import type { StockExplanation } from "../../../strategies/strategy.ts";
import { changeYahooSymbol, refreshStockData, setWatched } from "../../actions.ts";
import { amount, percent } from "../../format.ts";
import { LinkPending } from "../../linkPending.tsx";
import { originLabel, safeOrigin, stockPath } from "../../origin.ts";
import { PendingButton } from "../../pendingButton.tsx";
import { database, today, watchlistRanking } from "../../server.ts";
import { ownPortfolioName, session, userId } from "../../session.ts";
import { stockpileNeighbours } from "../../vorrat/filter.ts";
import { periodOf } from "../analysis.ts";
import { rankPosition } from "./rankPosition.ts";
import { scoreExplanation } from "./scoreExplanation.ts";
import { type Curve, DividendSection, marketData, NumbersSection, PriceSection } from "./sections.tsx";
import { busyWith, StockLive } from "./stockLive.tsx";

/** Satz zum Rang: im Zielportfolio oder wie weit der letzte Platz entfernt ist. */
function rankSentence(position: ReturnType<typeof rankPosition>, metric: number | null, metricLabel: string): string {
  if (position.rank === null || metric === null) return "";
  const place = `Platz ${position.rank} von ${position.of}`;
  if (position.inTarget > 0) return `${place}, im Zielportfolio mit ${percent(position.inTarget, 0)}.`;
  if (!position.last) return `${place}.`;
  return `${place}; für Platz ${position.last.place} fehlen ${amount((position.last.metric - metric) * 100, 1)} Prozentpunkte ${metricLabel} (${position.last.name}: ${percent(position.last.metric)}).`;
}

function Derivation({ derivation }: { derivation: NonNullable<StockExplanation["derivation"]> }) {
  return (
    <section className="card">
      <div className="card-head">
        <h2>{derivation.title}</h2>
        <span className="meta">zusammen {derivation.total}</span>
      </div>
      <div className="card-body">
        <p className="meta">{derivation.note}</p>
      </div>
      {derivation.rows.length === 0 ? (
        <p className="empty">Keine Zahlung in diesem Zeitraum.</p>
      ) : (
        <div className="scroll">
          <table className="derivation">
            <thead>
              <tr>
                {derivation.columns.map((column, index) => (
                  <th key={column} className={index === 1 ? "num" : undefined}>
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {derivation.rows.map((row) => (
                <tr key={row.key} className={row.excluded ? "excluded" : undefined}>
                  {row.cells.map((cell, index) =>
                    index === row.cells.length - 1 ? (
                      <td key={derivation.columns[index]} className={row.excluded ? "wrap" : undefined}>
                        {row.excluded ? (
                          <>
                            <span className="tag warn">nein</span> <span className="meta">{row.excluded}</span>
                          </>
                        ) : (
                          <span className="tag ok">ja</span>
                        )}
                      </td>
                    ) : (
                      <td key={derivation.columns[index]} className={index === 1 ? "num" : undefined}>
                        {cell}
                      </td>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

/** Rang eines Titels nach einer Strategie, als kurzer Text für die Zeile „Nach …“. */
async function rankText(db: ReturnType<typeof database>, strategy: Strategy, stockId: string, day: string, user: number): Promise<string> {
  const own = OWN_STOCK_PAGES[strategy.id];
  if (own) return own.rank(strategy, stockId);
  const rows = strategyRanking(db, strategy, day, undefined, user);
  const p = rankPosition(
    rows.map((row) => ({ stock: row.stock, metric: row.score.doubtful ? null : row.score.metric, targetWeight: row.targetWeight })),
    stockId,
  );
  return p.rank === null ? "ohne Rang" : `Platz ${p.rank} von ${p.of}`;
}

/** Rang nach der Rückflussrendite: auf ihrer Watchlist, mit offenen Eingaben. */
async function rueckflussRank(strategy: Strategy, stockId: string): Promise<string> {
  const work = await watchlistRanking();
  const place = work.rows.findIndex((entry) => entry.stock.id === stockId);
  const row = work.rows[place];
  if (!row) return "nicht auf der Watchlist, ohne Rang";
  return `Platz ${place + 1} von ${work.rows.length}, ${strategy.metricLabel} ${percent(row.valuation.returns?.base ?? null)}${row.valuation.complete ? "" : `, ${row.valuation.missing.length} Eingaben offen`}`;
}

/**
 * Hinweis bei einem Titel von Yahoo (Spezifikation 4.1): woher Kurse und Dividenden kommen und das Kürzel zum Ändern, falls die
 * Suche nach der ISIN eine falsche Notiz fand. Bei Titeln von EODHD zeigt er nichts.
 */
export function YahooSource({ stock, von, editable }: { stock: Stock; von: string; editable: boolean }) {
  if (stock.source !== "yahoo") return null;
  if (!editable)
    return (
      <p className="notice">
        Kurse, Dividenden und Splits von Yahoo Finance ({stock.yahooSymbol}), weil EODHD den Titel nicht führt; Abschlüsse nur über den
        CSV-Import.
      </p>
    );
  return (
    <form className="notice row" action={changeYahooSymbol.bind(null, stock.id)}>
      <input type="hidden" name="von" value={von} />
      <span>Kurse, Dividenden und Splits von Yahoo Finance, weil EODHD den Titel nicht führt; Abschlüsse nur über den CSV-Import.</span>
      <label>
        Kürzel bei Yahoo <input name="kuerzel" defaultValue={stock.yahooSymbol ?? ""} size={10} required aria-label="Kürzel bei Yahoo" />
      </label>
      <PendingButton className="quiet" label="Kürzel ändern" pendingLabel="Wird geprüft …" />
    </form>
  );
}

/** Stand nach den anderen Strategien (Szenario D6), jede nach ihrer eigenen Rangliste, mit Wechsel der Ansicht. */
export async function OtherStrategies({ stockId, shown, von }: { stockId: string; shown: string; von: string }) {
  const db = database();
  const day = today();
  const user = await userId();
  const others = STRATEGIES.filter((s) => s.id !== shown);
  const ranks = await Promise.all(others.map((other) => rankText(db, other, stockId, day, user)));
  return others.map((other, i) => (
    <p className="meta" key={other.id}>
      Nach {other.name}: {ranks[i]} · <Link href={stockPath(stockId, von, { strategie: other.id })}>Ansicht wechseln</Link>
    </p>
  ));
}

/**
 * Strategien mit eigener Aktienseite nach Kennung (Erweiterung wie auf Watchlist und Datenvorrat): Die Seite in `page.tsx`
 * zeigt dann ihre Ansicht, die anderen Strategien nennen den Rang mit `rank`. Alle übrigen bekommen `StrategyStockView`.
 */
export const OWN_STOCK_PAGES: Record<string, { rank(strategy: Strategy, stockId: string): Promise<string> }> = {
  rueckflussrendite: { rank: rueckflussRank },
};

export async function StrategyStockView(props: {
  stock: Stock;
  strategy: Strategy;
  query: { von?: string; ansicht?: string; zeitraum?: string; kurve?: string; lauf?: string; fehler?: string };
  numbersTable: ReactNode;
}) {
  const { stock, strategy, query, numbersTable } = props;
  const db = database();
  const day = today();
  const { user, admin, viewing } = await session();
  // Watchlist der gezeigten Strategie: Jede hat ihre eigene.
  const watched = db.watchlistIds(strategy.id, user.id).has(stock.id);
  const tabs = [
    { key: "ueberblick", label: "Überblick" },
    { key: "zahlen", label: "Zahlen" },
  ] as const;
  const tab = tabs.find((t) => t.key === query.ansicht)?.key ?? "ueberblick";
  const period = periodOf(query.zeitraum);
  const curve: Curve = query.kurve === "vergleich" ? "vergleich" : "kurs";
  const von = safeOrigin(query.von);
  const self = stockPath(stock.id, von);
  const jobs = stockJobs(db, stock.id);
  const busy = busyWith(jobs);
  const link = (extra: Record<string, string>) => {
    const state: Record<string, string> = { ansicht: tab, zeitraum: period.key, kurve: curve, ...extra };
    const params: Record<string, string> = {};
    if (state.ansicht !== "ueberblick") params.ansicht = state.ansicht!;
    if (state.zeitraum !== periodOf(undefined).key) params.zeitraum = state.zeitraum!;
    if (state.kurve !== "kurs") params.kurve = state.kurve!;
    return stockPath(stock.id, von, params);
  };

  const score = strategy.score(db, stock, day, undefined, user.id);
  const view = strategy.explain?.(db, stock, day) ?? scoreExplanation(strategy, score);
  const ranking = strategyRanking(db, strategy, day, undefined, user.id);
  const usableRows = ranking.map((row) => ({
    stock: row.stock,
    metric: row.score.doubtful ? null : row.score.metric,
    targetWeight: row.targetWeight,
  }));
  const position = rankPosition(usableRows, stock.id);
  const metric = score.doubtful ? null : score.metric;
  const rankLine = rankSentence(position, metric, strategy.metricLabel);
  const lastPrice = position.last && position.inTarget === 0 ? view.priceFor(position.last.metric) : null;

  // Vorheriger und nächster Titel: in der Rangliste dieser Strategie, im Datenvorrat wie dort sortiert.
  const order = ranking.map((row) => row.stock);
  const index = order.findIndex((entry) => entry.id === stock.id);
  const { previous, following } =
    von === "/"
      ? { previous: index > 0 ? order[index - 1] : undefined, following: index >= 0 ? order[index + 1] : undefined }
      : stockpileNeighbours(db, von, stock.id);
  const listName = von === "/" ? "in der Watchlist" : "im Datenvorrat";
  const backLabel = originLabel(von, (portfolioId) => ownPortfolioName(db, portfolioId, user.id));

  const cache = valuationCache((await watchlistRanking()).rows);
  const held = db
    .portfolios(user.id)
    .map((portfolio) => ({ portfolio, row: loadPortfolio(db, portfolio, day, cache).view.rows.find((r) => r.id === stock.id) }))
    .filter(
      (h): h is { portfolio: (typeof h)["portfolio"]; row: NonNullable<(typeof h)["row"]> } =>
        h.row !== undefined && (h.row.shares > 0 || h.row.targetWeight > 0),
    );
  const market = marketData(db, stock, day);

  const rankFigure = {
    label: "Rang",
    value: position.rank === null ? "–" : String(position.rank),
    sub:
      position.rank === null
        ? "ohne Kennzahl kein Rang"
        : position.inTarget > 0
          ? `von ${position.of}, im Zielportfolio (Top ${position.last?.place ?? 10})`
          : `von ${position.of}; Platz ${position.last?.place ?? 10} ab ${percent(position.last?.metric ?? null)}`,
    lead: position.inTarget > 0,
  };
  const figures = [view.figures[0]!, rankFigure, ...view.figures.slice(1)];

  const priceSection = (
    <PriceSection
      stock={stock}
      market={market}
      period={period}
      curve={curve}
      link={link}
      reference={
        lastPrice === null || !position.last
          ? null
          : {
              value: lastPrice,
              label: `Platz ${position.last.place} (${percent(position.last.metric)}) bei`,
              note: `Grün: der Kurs, bei dem die ${strategy.metricLabel} die des Titels auf Platz ${position.last.place} erreicht; darunter liegt sie höher.`,
            }
      }
    />
  );

  return (
    <>
      <div className="crumbs">
        <Link className="crumb" href={von}>
          ← {backLabel}
        </Link>
        {(previous || following) && (
          <span className="steps">
            {previous && (
              <Link
                className="crumb"
                href={stockPath(previous.id, von, tab === "ueberblick" ? {} : { ansicht: tab })}
                title={previous.name}
              >
                ← Vorheriger<span className="wide-only"> {listName}</span>
              </Link>
            )}
            {following && (
              <Link
                className="crumb"
                href={stockPath(following.id, von, tab === "ueberblick" ? {} : { ansicht: tab })}
                title={following.name}
              >
                Nächster<span className="wide-only"> {listName}</span> →
              </Link>
            )}
          </span>
        )}
      </div>
      <div className="title-row">
        <div>
          <h1>{stock.name}</h1>
          <p className="finding">
            {view.finding} {rankLine}
          </p>
          <p className="meta">
            {stock.id} · {stock.sector} · {stock.region} · notiert in {stock.priceCurrency}
            {watched ? "" : ` · nicht auf der Watchlist der ${strategy.name}`}
          </p>
          <OtherStrategies stockId={stock.id} shown={strategy.id} von={von} />
        </div>
        <div className="title-actions">
          {admin && !viewing && (
            <form action={refreshStockData.bind(null, stock.id)}>
              <input type="hidden" name="von" value={von} />
              {busy.refreshing ? (
                <button type="button" className="quiet" disabled aria-busy="true">
                  Wird aktualisiert …
                </button>
              ) : (
                <PendingButton className="quiet" label="Daten aktualisieren" pendingLabel="Wird eingestellt …" />
              )}
            </form>
          )}
          {!viewing && (
            <form action={setWatched.bind(null, strategy.id, stock.id, !watched, self)}>
              <button className={watched ? "quiet" : ""} type="submit">
                {watched ? "Von der Watchlist nehmen" : "Auf die Watchlist"}
              </button>
            </form>
          )}
        </div>
      </div>

      {query.fehler && <div className="notice error">{query.fehler}</div>}
      <YahooSource stock={stock} von={von} editable={admin && !viewing} />
      <StockLive jobs={jobs} bewertung={self} />

      {held.length > 0 && (
        <p className="held">
          {held.map((h) => (
            <span key={h.portfolio.id}>
              <Link href={`/portfolio/${h.portfolio.id}`}>{h.portfolio.name}</Link>:{" "}
              {h.row.shares > 0 ? `${amount(h.row.shares, 0)} St. · Ist ${percent(h.row.heldWeight, 1)}` : "nicht gehalten"}
              {` · Ziel ${percent(h.row.targetWeight, 1)}`}
              {h.row.action ? ` · ${h.row.action}` : ""}
            </span>
          ))}
        </p>
      )}

      <dl className="card figures stock-figures">
        {figures.map((figure) => (
          <div className="figure" key={figure.label}>
            <dt>{figure.label}</dt>
            <dd className={"lead" in figure && figure.lead ? "lead" : figure.value === "–" ? "muted-value" : ""}>{figure.value}</dd>
            <span className="sub">{figure.sub}</span>
          </div>
        ))}
      </dl>

      <nav className="tabs" aria-label="Ansicht">
        {tabs.map((t) => (
          <Link key={t.key} href={link({ ansicht: t.key })} aria-current={t.key === tab ? "page" : undefined}>
            {t.label}
            <LinkPending />
          </Link>
        ))}
      </nav>

      {tab === "ueberblick" && (
        <>
          <div className="halves">
            {view.derivation && <Derivation derivation={view.derivation} />}
            <DividendSection stock={stock} market={market} />
          </div>
          <div style={{ marginTop: "var(--gap)" }}>{priceSection}</div>
        </>
      )}

      {tab === "zahlen" && <NumbersSection stock={stock} market={market} table={numbersTable} />}
    </>
  );
}
