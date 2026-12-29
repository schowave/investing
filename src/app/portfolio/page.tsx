import Link from "next/link";
import { DEFAULT_START_EUR } from "../../portfolio/musterportfolio.ts";
import { orderSheet } from "../../portfolio/orders.ts";
import { loadPortfolio } from "../../portfolio/portfolioRun.ts";
import { allChoices, choiceKey, choiceLabel, STRATEGIES, strategyOf } from "../../strategies/index.ts";
import { createModelPortfolios, createPortfolio, deletePortfolio } from "../actions.ts";
import { amount, isoDate, percent } from "../format.ts";
import { Help } from "../help.tsx";
import { chosenStrategy, credentials, database, today } from "../server.ts";
import { session } from "../session.ts";
import { SOURCE_LABELS, SourceFields } from "./sourceFields.tsx";
import { StrategySelect } from "./strategySelect.tsx";

export const dynamic = "force-dynamic";

export default async function Portfolios(props: { searchParams: Promise<{ fehler?: string; geloescht?: string }> }) {
  const { fehler, geloescht } = await props.searchParams;
  const db = database();
  const { user, viewing } = await session();
  const access = credentials().status(user.id);
  const strategy = await chosenStrategy();
  const preselected = allChoices().find((choice) => choice.strategy.id === strategy.id) ?? allChoices()[0]!;
  const valued = new Map();
  const portfolios = db.portfolios(user.id).map((p) => ({ portfolio: p, ...loadPortfolio(db, p, today(), valued) }));
  const models = portfolios.filter((p) => p.portfolio.source === "muster");
  // Dieselbe Prüfung wie `createModelPortfolios`: ein Musterportfolio zählt als das Paar, nach dem es rechnet.
  const modelKeys = new Set(models.map(({ portfolio }) => choiceKey(strategyOf(portfolio))));
  const missingModels = allChoices().filter((choice) => !modelKeys.has(choiceKey(choice)));
  /** Entwicklung eines Musterportfolios seit seinem Start; `null` ohne Start. */
  const sinceStart = (portfolio: (typeof portfolios)[number]["portfolio"], totalEur: number) =>
    portfolio.startEur && portfolio.startedOn ? { date: portfolio.startedOn, change: totalEur / portfolio.startEur - 1 } : null;

  return (
    <>
      <div className="title-row">
        <div>
          <div className="title-line">
            <h1>Portfolios</h1>
            <Help label="Was ist ein Portfolio?">
              <p>
                Jedes Portfolio stellt seinen Bestand dem Zielportfolio seiner Strategie gegenüber; Musterportfolios folgen den Vorschlägen
                selbst.
              </p>
            </Help>
          </div>
          {portfolios.length === 0 && <p className="finding">Noch kein Portfolio angelegt.</p>}
        </div>
      </div>
      {fehler && <div className="notice error">{fehler}</div>}
      {geloescht && (
        <div className="notice ok" role="status">
          „{geloescht}“ gelöscht.
        </div>
      )}

      {portfolios.length > 0 && (
        <section className="card">
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Portfolio</th>
                  <th>Art</th>
                  <th>Strategie</th>
                  <th className="num">Wert</th>
                  <th className="num">Positionen</th>
                  <th className="num">Vorschläge</th>
                  <th className="num">seit Start</th>
                  {!viewing && <th aria-label="Löschen" />}
                </tr>
              </thead>
              <tbody>
                {portfolios.map(({ portfolio, holdings, view }) => {
                  // Dieselbe Auswahl wie „Zu tun“: ab dem Mindestbetrag, ohne Übergangenes.
                  const sheet = orderSheet(view.rows, {
                    source: portfolio.source,
                    strategy: strategyOf(portfolio).strategy.id,
                    entries: db.orders(portfolio.id),
                  });
                  const actions = sheet.now.filter((r) => r.action === "kaufen" || r.action === "verkaufen").length;
                  return (
                    <tr key={portfolio.id}>
                      <td>
                        <Link className="name" href={`/portfolio/${portfolio.id}`}>
                          {portfolio.name}
                        </Link>
                      </td>
                      <td>{SOURCE_LABELS[portfolio.source]}</td>
                      <td>{choiceLabel(strategyOf(portfolio))}</td>
                      <td className="num">{amount(view.totalEur, 0)} €</td>
                      <td className="num">{holdings.size}</td>
                      <td className="num">{actions === 0 ? <span className="meta">keine</span> : actions}</td>
                      <td className="num">
                        {(() => {
                          const start = portfolio.source === "muster" ? sinceStart(portfolio, view.totalEur) : null;
                          return start ? (
                            <>
                              {Math.abs(start.change) < 0.0005 ? percent(0) : `${start.change > 0 ? "+" : ""}${percent(start.change)}`}
                              <small>seit {isoDate(start.date)}</small>
                            </>
                          ) : (
                            <span className="meta">–</span>
                          );
                        })()}
                      </td>
                      {!viewing && (
                        <td className="num">
                          <button
                            className="quiet small"
                            type="button"
                            popoverTarget={`loeschen-${portfolio.id}`}
                            aria-label={`„${portfolio.name}“ löschen`}
                          >
                            Löschen
                          </button>
                          {/* Eigenes Fenster statt Aufklappen: Die Spalten bleiben stehen, am Telefon ist alles lesbar. */}
                          <div className="confirm-box" id={`loeschen-${portfolio.id}`} popover="auto">
                            <form className="stack" action={deletePortfolio.bind(null, portfolio.id)}>
                              {/* Art und Positionen dazu: Zwei Portfolios können gleich heißen. */}
                              <p>
                                <strong>„{portfolio.name}“ löschen?</strong>
                              </p>
                              <p className="hint">
                                {SOURCE_LABELS[portfolio.source]}, {holdings.size === 1 ? "eine Position" : `${holdings.size} Positionen`},{" "}
                                {amount(view.totalEur, 0)} €. Bestand, Verlauf und Orders gehen verloren
                                {portfolio.source === "comdirect" || portfolio.source === "wikifolio"
                                  ? `; bei ${portfolio.source === "comdirect" ? "der comdirect" : "wikifolio"} ändert sich nichts`
                                  : ""}
                                .
                              </p>
                              <div className="row">
                                <button className="danger" type="submit">
                                  Endgültig löschen
                                </button>
                                <button
                                  className="quiet"
                                  type="button"
                                  popoverTarget={`loeschen-${portfolio.id}`}
                                  popoverTargetAction="hide"
                                >
                                  Abbrechen
                                </button>
                              </div>
                            </form>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {!viewing && (
        <section className="card">
          <div className="card-head">
            <div className="title-line">
              <h2>Neues Portfolio</h2>
              <Help label="Welche Strategie passt?">
                {STRATEGIES.map((s) => (
                  <p key={s.id}>
                    <strong>{s.name}:</strong> {s.summary}.
                  </p>
                ))}
                <p>Ein Musterportfolio (ohne echtes Geld) folgt den Vorschlägen selbst.</p>
              </Help>
            </div>
          </div>
          <form className="card-body new-portfolio" action={createPortfolio}>
            <label className="field-label">
              <span className="meta">Name</span>
              <input className="wide" type="text" name="name" placeholder="z. B. Depot" autoComplete="off" required />
            </label>
            <StrategySelect value={choiceKey(preselected)} label />
            <SourceFields
              source={access.comdirect ? "comdirect" : "hand"}
              depots={db.comdirectDepots(user.id)}
              depotId={null}
              wikifolio={null}
              withStart
            />
            <button type="submit">Anlegen</button>
          </form>
        </section>
      )}

      {!viewing && missingModels.length > 0 && (
        <section className="card">
          <div className="card-head">
            <div className="title-line">
              <h2>Strategien im Lauf vergleichen</h2>
              <Help label="Wie vergleicht das?">
                <p>
                  Jedes Musterportfolio kauft gleich das Zielportfolio und setzt danach mit jedem Abgleich die Vorschläge um, ohne Kosten.
                  „seit Start“ zeigt, wie sich die Strategien schlagen.
                </p>
              </Help>
            </div>
          </div>
          <form className="card-body stack" action={createModelPortfolios}>
            <p className="hint">
              Je ein Musterportfolio mit {amount(DEFAULT_START_EUR, 0)} € für {missingModels.map(choiceLabel).join(", ")}.
            </p>
            <div>
              <button className="quiet" type="submit">
                {missingModels.length === 1 ? "Musterportfolio anlegen" : `${missingModels.length} Musterportfolios anlegen`}
              </button>
            </div>
          </form>
        </section>
      )}
    </>
  );
}
