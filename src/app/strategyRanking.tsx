// Rangliste für Strategien ohne eigene Seite (heute: Höchste Dividendenrendite) und der Wähler zwischen den Strategien.

import Link from "next/link";
import { STRATEGIES, type Strategy } from "../strategies/index.ts";
import { strategyRanking } from "../strategies/ranking.ts";
import { percent } from "./format.ts";
import { stockPath } from "./origin.ts";
import { database, today } from "./server.ts";

/** Adresse einer Seite für eine Strategie; die Standardstrategie ohne Parameter. */
export function strategyHref(path: string, strategy: Strategy): string {
  return strategy.id === STRATEGIES[0]!.id ? path : `${path}?strategie=${strategy.id}`;
}

/** Reiter je Strategie über Rangliste, Strategieseite und Änderungsprotokoll; die gewählte steht in der Adresse (`?strategie=`). */
export function StrategyTabs({ current, path = "/" }: { current: Strategy; path?: string }) {
  return (
    <nav className="tabs no-print" aria-label="Strategie">
      {STRATEGIES.map((strategy) => (
        <Link key={strategy.id} href={strategyHref(path, strategy)} aria-current={strategy.id === current.id ? "page" : undefined}>
          {strategy.name}
        </Link>
      ))}
    </nav>
  );
}

export function StrategyRanking({ strategy }: { strategy: Strategy }) {
  const db = database();
  const rows = strategyRanking(db, strategy, today());
  const chosen = rows.filter((r) => r.targetWeight > 0);
  const finding =
    rows.length === 0
      ? "Die Watchlist ist leer. Im Datenvorrat findest du Titel zum Aufnehmen."
      : `${chosen.length} von ${rows.length} Titeln kämen ins Zielportfolio: ${strategy.summary}.`;

  return (
    <>
      <div className="title-row">
        <div>
          <h1>Rangliste</h1>
          <p className="finding">{finding}</p>
        </div>
      </div>
      <StrategyTabs current={strategy} />
      <section className="card">
        <div className="card-head">
          <h2>Watchlist nach {strategy.metricLabel}</h2>
          <span className="meta">{strategy.metricNote}</span>
        </div>
        {rows.length === 0 ? (
          <p className="empty">Noch keine Titel auf der Watchlist.</p>
        ) : (
          <div className="scroll">
            <table className="ranking">
              <thead>
                <tr>
                  <th>Aktie</th>
                  <th className="num">{strategy.metricLabel}</th>
                  <th className="num">Ziel</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ stock, score, targetWeight }) => (
                  <tr key={stock.id} className={targetWeight > 0 ? "" : "below"}>
                    <td>
                      <Link className="name" href={stockPath(stock.id)}>
                        {stock.name}
                      </Link>
                      <small>
                        {stock.sector} · {stock.region}
                      </small>
                    </td>
                    <td className="num">
                      <span className="return">{score.metric === null || score.doubtful ? "–" : percent(score.metric)}</span>
                      {score.doubtful ? (
                        <small className="unsure">{score.doubtful}</small>
                      ) : (
                        score.metric === null && <small>{strategy.metricLabel} nicht berechenbar</small>
                      )}
                    </td>
                    <td className="num">{targetWeight > 0 ? percent(targetWeight, 0) : <span className="meta">–</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p className="meta" style={{ marginTop: 10 }}>
        Regeln: <Link href={strategyHref("/strategie", strategy)}>{strategy.name}</Link>, Version {strategy.version}.
      </p>
    </>
  );
}
