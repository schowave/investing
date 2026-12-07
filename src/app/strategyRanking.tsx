// Rangliste für Strategien ohne eigene Seite (heute: Höchste Dividendenrendite) und der Wähler zwischen den Strategien.

import Link from "next/link";
import { STRATEGIES, type Strategy } from "../strategies/index.ts";
import { strategyRanking } from "../strategies/ranking.ts";
import { percent } from "./format.ts";
import { stockPath } from "./origin.ts";
import { database, today } from "./server.ts";

/** Reiter über der Rangliste; die gewählte Strategie steht in der Adresse (`?strategie=`). */
export function StrategyTabs({ current }: { current: Strategy }) {
  return (
    <nav className="tabs" aria-label="Strategie">
      {STRATEGIES.map((strategy, index) => (
        <Link
          key={strategy.id}
          href={index === 0 ? "/" : `/?strategie=${strategy.id}`}
          aria-current={strategy.id === current.id ? "page" : undefined}
        >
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
      : `${chosen.length} von ${rows.length} Titeln kämen ins Zielportfolio: die mit der höchsten ${strategy.metricLabel}, gleich gewichtet.`;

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
          <span className="meta">Dividenden der letzten zwölf Monate in Kurswährung geteilt durch den letzten Kurs</span>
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
                      <span className="return">{score.metric === null ? "–" : percent(score.metric)}</span>
                      {score.metric === null && <small>keine Dividende in Kurswährung oder kein Kurs</small>}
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
        Regeln: <Link href={`/strategie?strategie=${strategy.id}`}>{strategy.name}</Link>, Version {strategy.version}.
      </p>
    </>
  );
}
