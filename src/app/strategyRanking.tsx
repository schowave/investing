// Watchlist für Strategien ohne eigene Seite (heute: Höchste Dividendenrendite) und der Wähler zwischen den Strategien.

import Link from "next/link";
import { STRATEGIES, type Strategy } from "../strategies/index.ts";
import { strategyRanking } from "../strategies/ranking.ts";
import { percent } from "./format.ts";
import { HeldOutsideNotice } from "./heldOutside.tsx";
import { LinkPending } from "./linkPending.tsx";
import { stockPath } from "./origin.ts";
import { database, today } from "./server.ts";
import { StockMarks } from "./stockMarks.tsx";

/** Adresse einer Seite für eine Strategie. Immer mit Parameter: ohne ihn gälte die gemerkte Strategie (strategyChoice.ts). */
export function strategyHref(path: string, strategy: Strategy): string {
  return `${path}?strategie=${strategy.id}`;
}

const SECTIONS = [
  { path: "/strategie", label: "Dokument" },
  { path: "/strategie/szenarien", label: "Szenarien" },
  { path: "/strategie/aenderungen", label: "Änderungen" },
] as const;

/** Unterseiten der Strategie: ihr Dokument, ihre Szenarien und ihr Änderungsprotokoll. Die Strategie selbst wählt die Kopfleiste. */
export function StrategySections({ strategy, current }: { strategy: Strategy; current: (typeof SECTIONS)[number]["path"] }) {
  return (
    <nav className="tabs no-print" aria-label={`Teile der Strategie ${strategy.name}`}>
      {SECTIONS.map((section) => (
        <Link key={section.path} href={strategyHref(section.path, strategy)} aria-current={section.path === current ? "page" : undefined}>
          {section.label}
          <LinkPending />
        </Link>
      ))}
    </nav>
  );
}

/** Zeile unter dem Titel der Watchlist: nach welcher Strategie sie ordnet, mit Verweis auf deren Regeln. */
export function StrategyLine({ strategy }: { strategy: Strategy }) {
  return (
    <p className="meta">
      Nach der Strategie <Link href={strategyHref("/strategie", strategy)}>{strategy.name}</Link>, Version {strategy.version}
      {STRATEGIES.length > 1 && (
        <>
          ; wechseln <span className="wide-only">oben in der Kopfleiste</span>
          <span className="narrow-only">oben rechts über den Namen der Strategie</span>
        </>
      )}
      .
    </p>
  );
}

export function StrategyRanking({ strategy, heldOpen }: { strategy: Strategy; heldOpen?: boolean }) {
  const db = database();
  const rows = strategyRanking(db, strategy, today());
  const chosen = rows.filter((r) => r.targetWeight > 0);
  const held = db.heldStockIds();
  const finding =
    rows.length === 0
      ? "Die Watchlist ist leer. Im Datenvorrat findest du Titel zum Aufnehmen."
      : `${chosen.length} von ${rows.length} Titeln kämen ins Zielportfolio: ${strategy.summary}.`;

  return (
    <>
      <div className="title-row">
        <div>
          <h1>Watchlist</h1>
          <p className="finding">{finding}</p>
          <StrategyLine strategy={strategy} />
        </div>
      </div>
      <HeldOutsideNotice db={db} strategyId={strategy.id} open={heldOpen} />
      <section className="card">
        <div className="card-head">
          <h2>Nach {strategy.metricLabel} geordnet</h2>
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
                      <StockMarks held={held.has(stock.id)} />
                      <small>
                        {stock.sector} · {stock.region}
                      </small>
                    </td>
                    <td className="num">
                      <span className="return">{score.metric === null || score.doubtful ? "–" : percent(score.metric)}</span>
                      {score.doubtful ? (
                        <small className="unsure">{score.doubtful}</small>
                      ) : (
                        score.metric === null && <small>nicht berechenbar</small>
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
    </>
  );
}
