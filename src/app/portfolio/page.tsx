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
import { Desk } from "./desk.tsx";
import { SOURCE_LABELS, SourceFields } from "./sourceFields.tsx";
import { StrategySelect } from "./strategySelect.tsx";

export const dynamic = "force-dynamic";

export default async function Portfolios(props: {
  searchParams: Promise<{
    fehler?: string;
    geloescht?: string;
    /** Klappt „Neues Portfolio“ auf. */
    neu?: string;
    /** Portfolio, zu dem Fehler und Meldungen eines Auftrags gehören. */
    portfolio?: string;
    auftrag?: string;
    zurueck?: string;
    orders?: string;
  }>;
}) {
  const query = await props.searchParams;
  const { geloescht } = query;
  const fehler = query.portfolio ? undefined : query.fehler;
  const db = database();
  const { user, viewing, admin } = await session();
  const access = credentials().status(user.id);
  const strategy = await chosenStrategy();
  const preselected = allChoices().find((choice) => choice.strategy.id === strategy.id) ?? allChoices()[0]!;
  const valued = new Map();
  const portfolios = db.portfolios(user.id).map((portfolio) => {
    const loaded = loadPortfolio(db, portfolio, today(), valued);
    // Dieselbe Auswahl wie „Zu tun“: ab dem Mindestbetrag, ohne Übergangenes.
    const sheet = orderSheet(loaded.view.rows, {
      source: portfolio.source,
      totalEur: loaded.view.totalEur,
      strategy: loaded.strategy.id,
      entries: db.orders(portfolio.id),
    });
    const actions = sheet.now.filter((r) => r.action === "kaufen" || r.action === "verkaufen").length;
    return { portfolio, loaded, actions };
  });
  // Musterportfolios handeln selbst; sie stehen nur in der Tabelle.
  const desks = portfolios.filter(({ portfolio }) => portfolio.source !== "muster");
  const open = desks.reduce((sum, desk) => sum + desk.actions, 0);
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
          <p className="finding">
            {portfolios.length === 0
              ? "Noch kein Portfolio angelegt."
              : open === 0
                ? "Keine offenen Vorschläge."
                : `${open === 1 ? "Ein offener Vorschlag" : `${open} offene Vorschläge`}.`}
          </p>
        </div>
        {!viewing && portfolios.length > 0 && (
          <div className="title-actions">
            <Link className="button quiet" href="/portfolio?neu=1#neu">
              Neues Portfolio
            </Link>
          </div>
        )}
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
                  <th className="num">Wert</th>
                  <th className="num">Positionen</th>
                  <th className="num">Vorschläge</th>
                  <th className="num">Stand</th>
                  {models.length > 0 && <th className="num">seit Start</th>}
                  {!viewing && <th aria-label="Löschen" />}
                </tr>
              </thead>
              <tbody>
                {portfolios.map(({ portfolio, loaded: { holdings, view }, actions }) => {
                  const updated = portfolio.syncedAt ?? portfolio.confirmedAt;
                  return (
                    <tr key={portfolio.id}>
                      <td>
                        <Link className="name" href={`/portfolio/${portfolio.id}`}>
                          {portfolio.name}
                        </Link>
                        <small className="wide-only">
                          {SOURCE_LABELS[portfolio.source]} · {choiceLabel(strategyOf(portfolio))}
                        </small>
                      </td>
                      <td className="num">{amount(view.totalEur, 0)} €</td>
                      <td className="num">{holdings.size}</td>
                      <td className="num">
                        {actions === 0 ? (
                          <span className="meta">keine</span>
                        ) : portfolio.source === "muster" ? (
                          actions
                        ) : (
                          <a href={`#portfolio-${portfolio.id}`}>{actions}</a>
                        )}
                      </td>
                      <td className="num">{updated ? isoDate(updated.slice(0, 10)) : <span className="meta">–</span>}</td>
                      {models.length > 0 && (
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
                      )}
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

      {desks.length > 0 && (
        <div className={desks.length > 1 ? "desks" : undefined}>
          {desks.map(({ portfolio, loaded }) => (
            <Desk
              key={portfolio.id}
              db={db}
              portfolio={portfolio}
              loaded={loaded}
              keys={{ comdirect: access.comdirect !== null, wikifolio: access.wikifolio !== null }}
              viewing={viewing}
              operator={admin && !viewing}
              today={today()}
              query={Number(query.portfolio) === portfolio.id ? query : null}
            />
          ))}
        </div>
      )}

      {!viewing && (portfolios.length === 0 || query.neu !== undefined) && (
        <section className="card" id="neu">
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
