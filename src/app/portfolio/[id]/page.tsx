import Link from "next/link";
import { notFound } from "next/navigation";
import { syncsFromWikifolio, wikifolioCredentials } from "../../../data/wikifolio.ts";
import { strategyOf } from "../../../strategies/index.ts";
import { loadPortfolio } from "../../../valuation/portfolioRun.ts";
import type { Share } from "../../../valuation/portfolioView.ts";
import {
  deletePortfolio,
  saveHoldings,
  setPortfolioSelection,
  setPortfolioSource,
  setPortfolioStrategy,
  startWikifolioSync,
} from "../../actions.ts";
import { amount, isoDate, percent } from "../../format.ts";
import { stockPath } from "../../origin.ts";
import { database, today } from "../../server.ts";
import { SourceFields } from "../sourceFields.tsx";
import { StrategySelect } from "../strategySelect.tsx";

export const dynamic = "force-dynamic";

const euro = (value: number | null) => (value === null ? "–" : `${amount(value, 0)} €`);
const fieldNumber = (value: number | undefined) => (value ? String(Math.round(value * 10000) / 10000) : "");

function Distribution({ title, column, shares }: { title: string; column: string; shares: Share[] }) {
  const largest = Math.max(0.0001, ...shares.flatMap((s) => [s.held, s.target]));
  return (
    <section className="card">
      <div className="card-head">
        <h2>{title}</h2>
        <p className="legend">
          <span>
            <i className="l-held" />
            Ist
          </span>
          <span>
            <i className="l-target" />
            Ziel
          </span>
        </p>
      </div>
      {shares.length === 0 ? (
        <p className="empty">Noch keine Positionen.</p>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>{column}</th>
                <th className="num">Ist</th>
                <th className="num">Ziel</th>
                <th>
                  <span className="sr-only">Balken Ist und Ziel</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shares.map((s) => (
                <tr key={s.name}>
                  <td>{s.name}</td>
                  <td className="num">{percent(s.held)}</td>
                  <td className="num">{percent(s.target)}</td>
                  <td aria-hidden="true">
                    <div className="bars">
                      <div className="bar" style={{ width: `${(s.held / largest) * 100}%` }} />
                      <div className="bar target" style={{ width: `${(s.target / largest) * 100}%` }} />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default async function PortfolioPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ fehler?: string; gespeichert?: string; lauf?: string }>;
}) {
  const id = Number((await props.params).id);
  const query = await props.searchParams;
  const db = database();
  const portfolio = Number.isInteger(id) ? db.portfolio(id) : null;
  if (!portfolio) notFound();

  const { strategy, profile, holdings, stocks, view, doubtful } = loadPortfolio(db, portfolio, today());
  const profileLabel = strategyOf(portfolio).profile.label;
  const byReturn = strategy.id === "rueckflussrendite";
  const here = `/portfolio/${portfolio.id}`;
  const names = new Map(stocks.map((s) => [s.id, s.name]));
  const history = db.portfolioSnapshots(portfolio.id, 12);
  const targetCount = view.rows.filter((r) => r.targetWeight > 0).length;
  const buys = view.rows.filter((r) => r.action === "kaufen");
  const sells = view.rows.filter((r) => r.action === "verkaufen");
  const empty = holdings.size === 0 && portfolio.cashEur === 0 && portfolio.otherEur === 0;
  const unrated = view.rows.filter((r) => r.action === "bewerten").length;
  // Art des Portfolios: comdirect übernimmt auf Knopfdruck, wikifolio gleicht ab, sobald Symbol und Schlüssel da sind.
  const fromWikifolio = syncsFromWikifolio(portfolio, process.env);
  const isComdirect = portfolio.source === "comdirect";
  const isWikifolio = portfolio.source === "wikifolio";
  const unmatched = db.unmatchedPositions(portfolio.id);
  const tradable = portfolio.wikifolio === null ? null : db.tradable(portfolio.id);
  const keysMissing = isWikifolio && wikifolioCredentials(process.env) === null;
  const knownDepots = db.comdirectDepots();
  const depotName = knownDepots.find((d) => d.id === portfolio.comdirectDepotId)?.displayId;
  const sourceText = isComdirect
    ? `Depot bei der comdirect${depotName ? ` ${depotName}` : portfolio.comdirectDepotId ? "" : ", Depot wird beim ersten Abruf gewählt"}`
    : isWikifolio
      ? fromWikifolio
        ? `Bestand aus wikifolio ${portfolio.wikifolio}, ${portfolio.syncedAt ? `abgeglichen am ${isoDate(portfolio.syncedAt.slice(0, 10))} um ${portfolio.syncedAt.slice(11, 16)} UTC` : "noch nicht abgeglichen"}${tradable ? `; Anlageuniversum vom ${isoDate(tradable.loadedAt.slice(0, 10))}` : ""}`
        : `Wikifolio${portfolio.wikifolio ? ` ${portfolio.wikifolio}` : ""}, Bestand von Hand bis zum ersten Abgleich`
      : "Bestand von Hand";
  const heldRows = view.rows.filter((r) => r.shares > 0);
  const newRows = view.rows.filter((r) => r.shares === 0);

  let finding: string;
  if (empty)
    finding = fromWikifolio
      ? "Noch kein Bestand aus wikifolio übernommen. Nach dem ersten Abgleich erscheinen hier die Vorschläge."
      : isComdirect
        ? "Noch kein Bestand übernommen. Übernimm ihn aus der comdirect oder trag ihn unten ein, dann erscheinen hier die Vorschläge."
        : "Noch kein Bestand eingetragen. Trag unten Stückzahlen und Barbestand ein, dann erscheinen hier die Vorschläge.";
  else if (sells.length + buys.length === 0)
    finding =
      targetCount === 0
        ? "Kein Titel ist derzeit Kandidat; das Zielportfolio besteht nur aus Barbestand."
        : "Bestand und Ziel stimmen überein, es gibt nichts zu tun.";
  else {
    const parts = [];
    if (sells.length > 0)
      parts.push(
        `${sells.length === 1 ? "ein Verkauf" : `${sells.length} Verkäufe`} über ${euro(-sells.reduce((sum, r) => sum + r.changeEur, 0))}`,
      );
    if (buys.length > 0)
      parts.push(`${buys.length === 1 ? "ein Kauf" : `${buys.length} Käufe`} über ${euro(buys.reduce((sum, r) => sum + r.changeEur, 0))}`);
    finding = `Vorgeschlagen: ${parts.join(" und ")}.`;
  }
  if (!empty && unrated > 0)
    finding += ` ${unrated === 1 ? "Eine gehaltene Position ist" : `${unrated} gehaltene Positionen sind`} noch nicht vollständig bewertet.`;

  // Im Formular oben, was gehalten wird oder gekauft werden soll; die übrige Watchlist aufklappbar (sonst 180 leere Felder).
  const wanted = new Set(view.rows.filter((r) => r.targetWeight > 0).map((r) => r.id));
  const shown = stocks.filter((stock) => (holdings.get(stock.id) ?? 0) > 0 || wanted.has(stock.id));
  const rest = stocks.filter((stock) => !shown.includes(stock));
  const shareRow = (stock: (typeof stocks)[number]) => (
    <tr key={stock.id}>
      <td>
        <label htmlFor={`shares:${stock.id}`} className="factor">
          {stock.name}
        </label>
      </td>
      <td className="num">
        <span className="field">
          <input
            id={`shares:${stock.id}`}
            name={`shares:${stock.id}`}
            type="number"
            min={0}
            step="any"
            inputMode="decimal"
            autoComplete="off"
            defaultValue={fieldNumber(holdings.get(stock.id))}
          />
          <span className="unit">St.</span>
        </span>
      </td>
    </tr>
  );

  const stockRow = (row: (typeof view.rows)[number]) => (
    <tr key={row.id}>
      <td>
        <Link className="name" href={stockPath(row.id, here)}>
          {names.get(row.id)}
        </Link>
        <small>{row.id}</small>
      </td>
      <td className="num">{row.shares > 0 ? euro(row.valueEur) : <span className="meta">–</span>}</td>
      <td className="num">{percent(row.heldWeight)}</td>
      <td className="num">{percent(row.targetWeight)}</td>
      <td>
        {row.action === "kaufen" && (
          <span className="buy">
            kaufen +{percent(row.change)}
            {view.totalEur > 0 && <small>{euro(row.changeEur)}</small>}
          </span>
        )}
        {row.action === "verkaufen" && (
          <span className="sell">
            verkaufen {percent(row.change)}
            <small>{euro(-row.changeEur)}</small>
          </span>
        )}
        {row.action === "halten" && <span className="meta">halten</span>}
        {row.action === "bewerten" && (
          <Link className="tag warn" href={stockPath(row.id, here, { ansicht: "bewertung" }, "#urteil")}>
            erst bewerten
          </Link>
        )}
      </td>
      <td>
        {row.reason ?? ""}
        {doubtful.has(row.id) && <small className="unsure">Zahlen prüfen: {doubtful.get(row.id)}</small>}
      </td>
    </tr>
  );

  return (
    <>
      <Link className="crumb" href="/portfolio">
        ← Portfolios
      </Link>
      <div className="title-row">
        <div>
          <h1>{portfolio.name}</h1>
          <p className="finding">{finding}</p>
          <p className="meta">
            {sourceText} · {strategy.name} · Profil {profileLabel}
            {byReturn
              ? ` · Basislimit ${percent(profile.baseLimit)} · Mindestposition ${percent(profile.minPosition, 0)} · Hürde ${percent(profile.minReturn)} (Anleiherendite) · Tauschschwelle ${profile.swapThreshold * 100} Punkte`
              : ` · je Titel ${percent(profile.baseLimit, 0)}`}{" "}
            · Auswahl {portfolio.selection === "bestand" ? "nur Bestand" : "Watchlist"}
          </p>
        </div>
        <div className="title-actions">
          {fromWikifolio ? (
            <form action={startWikifolioSync.bind(null, portfolio.id)}>
              <button className="quiet" type="submit">
                Jetzt abgleichen
              </button>
            </form>
          ) : (
            <>
              {isComdirect && (
                <Link className="button quiet" href={`${here}/comdirect`}>
                  Aus comdirect übernehmen
                </Link>
              )}
              <a className="button quiet" href="#bestand">
                Bestand pflegen
              </a>
            </>
          )}
        </div>
      </div>

      {query.fehler && <div className="notice error">Nicht gespeichert: {query.fehler}</div>}
      {query.gespeichert === "comdirect" ? (
        <div className="notice ok">
          Bestand aus der comdirect übernommen.
          {query.lauf && (
            <>
              {" "}
              Aktien, die noch fehlten, werden aufgenommen (<Link href="/abgleich">Lauf {query.lauf}</Link>); der nächste Abruf ordnet sie
              zu.
            </>
          )}
        </div>
      ) : (
        query.gespeichert && <div className="notice ok">Gespeichert.</div>
      )}
      {query.lauf && query.gespeichert !== "comdirect" && (
        <div className="notice ok">
          Abgleich mit wikifolio eingestellt (Lauf {query.lauf}); den Fortschritt zeigt <Link href="/abgleich">Abgleich</Link>.
        </div>
      )}
      {keysMissing && (
        <div className="notice">
          Die Schlüssel für die wikifolio-API fehlen (WIKIFOLIO_CLIENT_API_KEY, WIKIFOLIO_USER_API_KEY). Bis sie eingetragen sind, pflegst
          du den Bestand unten von Hand.
        </div>
      )}
      {isWikifolio && portfolio.wikifolio === null && (
        <div className="notice">Noch kein Symbol des Wikifolios eingetragen; das geht unten unter „Art des Portfolios“.</div>
      )}
      {view.untradable.length > 0 && (
        <div className="notice">
          Kandidaten, die im Anlageuniversum des Wikifolios fehlen und deshalb übergangen werden:{" "}
          {view.untradable.map((s) => names.get(s)).join(", ")}.
        </div>
      )}
      {view.unpriced.length > 0 && (
        <div className="notice">Ohne Kurs und deshalb nicht im Wert enthalten: {view.unpriced.map((s) => names.get(s)).join(", ")}.</div>
      )}

      <dl className="card figures">
        <div className="figure">
          <dt>Wert</dt>
          <dd className={view.totalEur === 0 ? "muted-value" : ""}>{euro(view.totalEur)}</dd>
          <span className="sub">
            davon bar {euro(portfolio.cashEur)}
            {portfolio.otherEur > 0 ? `, sonstige Anlagen ${euro(portfolio.otherEur)}` : ""}
          </span>
        </div>
        <div className="figure">
          <dt>Positionen</dt>
          <dd className={holdings.size === 0 ? "muted-value" : ""}>{holdings.size}</dd>
          <span className="sub">im Zielportfolio {targetCount}</span>
        </div>
        <div className="figure">
          <dt>{byReturn ? "Innere Rendite im Schnitt" : "Dividendenrendite im Schnitt"}</dt>
          <dd className={view.heldReturn === null ? "muted-value" : ""}>{percent(view.heldReturn)}</dd>
          <span className="sub">
            gehaltene Aktien nach Wert gewichtet; im Zielportfolio {percent(view.targetReturn)}
            {view.heldWithoutReturn.length > 0 ? `; ohne ${view.heldWithoutReturn.length} Titel ohne belastbare Rendite` : ""}
          </span>
        </div>
        <div className="figure">
          <dt>Baranteil</dt>
          <dd>{percent(view.cashWeight)}</dd>
          <span className="sub">im Zielportfolio {percent(view.targetCashWeight)}</span>
        </div>
      </dl>

      <section className="card">
        <div className="card-head">
          <h2>Ist gegen Ziel</h2>
          <span className="meta">
            {byReturn
              ? `Kandidat wird ein Titel mit vollständiger Bewertung, Risikowert unter 75 % und mindestens ${percent(profile.minReturn)} innerer Rendite (Hürde); aufgenommen werden die besten zuerst`
              : "Kandidat wird jeder Titel mit Dividende in den letzten zwölf Monaten; aufgenommen werden die mit der höchsten Dividendenrendite zuerst"}
          </span>
        </div>
        {view.rows.length === 0 ? (
          <p className="empty">
            Keine Positionen und keine Kandidaten. Bewerte Titel in der Rangliste vollständig, damit ein Zielportfolio entsteht.
          </p>
        ) : (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Aktie</th>
                  <th className="num">Wert</th>
                  <th className="num">Ist</th>
                  <th className="num">Ziel</th>
                  <th>Vorschlag</th>
                  <th>Grund</th>
                </tr>
              </thead>
              <tbody>
                {heldRows.length + unmatched.length > 0 && (
                  <tr className="group">
                    <th colSpan={6}>Im Depot ({heldRows.length + unmatched.length})</th>
                  </tr>
                )}
                {heldRows.map(stockRow)}
                {unmatched.map((u) => (
                  <tr key={u.isin}>
                    <td>
                      <span className="name">{u.name ?? u.isin}</span>
                      <small>
                        {u.name ? `${u.isin} · ` : ""}
                        {amount(u.quantity, 0)} St.
                      </small>
                    </td>
                    <td className="num">{u.valueEur === null ? <span className="meta">–</span> : euro(u.valueEur)}</td>
                    <td className="num">{view.totalEur > 0 && u.valueEur !== null ? percent(u.valueEur / view.totalEur) : "–"}</td>
                    <td className="num">
                      <span className="meta">–</span>
                    </td>
                    <td>
                      <span className="meta">außerhalb</span>
                    </td>
                    <td>
                      keiner Aktie zugeordnet (Fonds, ETF, Anleihe oder unbekannte ISIN); zählt als sonstige Anlage
                      {u.isin.startsWith("WKN ") ? (
                        ""
                      ) : (
                        <small>
                          Eine Aktie nimmst du über ihre ISIN im <Link href="/vorrat">Datenvorrat</Link> auf.
                        </small>
                      )}
                    </td>
                  </tr>
                ))}
                {newRows.length > 0 && (
                  <tr className="group">
                    <th colSpan={6}>Neu ins Depot ({newRows.length})</th>
                  </tr>
                )}
                {newRows.map(stockRow)}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="halves">
        <Distribution title="Nach Branche" column="Branche" shares={view.sectors} />
        <Distribution title="Nach Region" column="Region" shares={view.regions} />
      </div>

      <div className="columns">
        {fromWikifolio ? (
          <section className="card" id="bestand">
            <div className="card-head">
              <h2>Bestand aus wikifolio</h2>
            </div>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Position</th>
                    <th className="num">Menge</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Barbestand</td>
                    <td className="num">{euro(portfolio.cashEur)}</td>
                  </tr>
                  {[...holdings].map(([stockId, count]) => (
                    <tr key={stockId}>
                      <td>{names.get(stockId) ?? stockId}</td>
                      <td className="num">{amount(count, 0)} St.</td>
                    </tr>
                  ))}
                  {unmatched.map((u) => (
                    <tr key={u.isin}>
                      <td>
                        {u.isin} <small>nicht zugeordnet</small>
                      </td>
                      <td className="num">{amount(u.quantity, 0)} St.</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          <form className="card" id="bestand" action={saveHoldings.bind(null, portfolio.id)}>
            <div className="card-head">
              <h2>Bestand pflegen</h2>
              <span className="meta">ein leeres Feld bedeutet 0</span>
            </div>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    <th>Position</th>
                    <th className="num">Menge</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>
                      <label htmlFor="cash" className="factor">
                        Barbestand
                      </label>
                    </td>
                    <td className="num">
                      <span className="field">
                        <input
                          id="cash"
                          name="cash"
                          type="number"
                          min={0}
                          step="0.01"
                          inputMode="decimal"
                          autoComplete="off"
                          defaultValue={fieldNumber(portfolio.cashEur)}
                        />
                        <span className="unit">€</span>
                      </span>
                    </td>
                  </tr>
                  <tr>
                    <td>
                      <label htmlFor="other" className="factor">
                        Sonstige Anlagen
                      </label>
                      <span className="hint">Fonds, Anleihen und ETF, die die Strategie nicht bewertet; zählen zum Gesamtwert</span>
                    </td>
                    <td className="num">
                      <span className="field">
                        <input
                          id="other"
                          name="other"
                          type="number"
                          min={0}
                          step="0.01"
                          inputMode="decimal"
                          autoComplete="off"
                          defaultValue={fieldNumber(portfolio.otherEur)}
                        />
                        <span className="unit">€</span>
                      </span>
                    </td>
                  </tr>
                  {shown.map(shareRow)}
                </tbody>
              </table>
            </div>
            {rest.length > 0 && (
              <details className="more" open={shown.length === 0}>
                <summary>Weitere Titel der Watchlist ({rest.length}), ohne Bestand und ohne Kaufvorschlag</summary>
                <div className="scroll">
                  <table>
                    <tbody>{rest.map(shareRow)}</tbody>
                  </table>
                </div>
              </details>
            )}
            <div className="savebar">
              <button type="submit">Bestand speichern</button>
              <span className="meta">Titel, die hier fehlen, nimmst du im Datenvorrat auf die Watchlist.</span>
            </div>
          </form>
        )}

        <div className="stack">
          {history.length > 1 && (
            <section className="card">
              <div className="card-head">
                <h2>Verlauf</h2>
              </div>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Tag</th>
                      <th className="num">Wert</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((h) => (
                      <tr key={h.date}>
                        <td>{isoDate(h.date)}</td>
                        <td className="num">{euro(h.totalEur)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          <section className="card">
            <div className="card-head">
              <h2>Art des Portfolios</h2>
            </div>
            <form className="card-body" action={setPortfolioSource.bind(null, portfolio.id)}>
              <p className="meta" style={{ marginBottom: 12 }}>
                Ein Depot bei der comdirect übernimmt den Bestand auf Knopfdruck aus der Bank. Ein Wikifolio gleicht nachts ab, sobald
                Symbol und Schlüssel da sind; Kandidaten sind dann nur Titel aus seinem Anlageuniversum. Bis dahin pflegst du beide auch von
                Hand.
              </p>
              <SourceFields
                source={portfolio.source}
                depots={knownDepots}
                depotId={portfolio.comdirectDepotId}
                wikifolio={portfolio.wikifolio}
              />
              <button type="submit" style={{ marginTop: 12 }}>
                Speichern
              </button>
            </form>
          </section>
          <section className="card">
            <div className="card-head">
              <h2>Strategie</h2>
            </div>
            <form className="card-body stack" action={setPortfolioStrategy.bind(null, portfolio.id)}>
              <p className="hint">
                Nach welcher Strategie das Zielportfolio entsteht. Ein Wechsel gilt ab sofort; die Tagesstände davor bleiben, wie sie
                entstanden sind.
              </p>
              <div className="row">
                <StrategySelect value={`${strategy.id}:${strategyOf(portfolio).profile.key}`} />
                <button className="quiet" type="submit">
                  Übernehmen
                </button>
              </div>
            </form>
          </section>
          <section className="card">
            <div className="card-head">
              <h2>Auswahl</h2>
            </div>
            <form className="card-body stack" action={setPortfolioSelection.bind(null, portfolio.id)}>
              <p className="hint">
                Welche Titel ins Zielportfolio dürfen: alle vollständig bewerteten der Watchlist oder nur die, die das Portfolio schon hält
                (etwa um ein Wikifolio nachzubilden; der Rest des Ziels ist dann Bargeld).
              </p>
              <div className="row">
                <select name="auswahl" aria-label="Auswahl" defaultValue={portfolio.selection}>
                  <option value="watchlist">Watchlist</option>
                  <option value="bestand">nur Bestand</option>
                </select>
                <button className="quiet" type="submit">
                  Übernehmen
                </button>
              </div>
            </form>
          </section>
          <section className="card">
            <div className="card-head">
              <h2>Portfolio löschen</h2>
            </div>
            <form className="card-body" action={deletePortfolio.bind(null, portfolio.id)}>
              <label className="row meta" style={{ marginBottom: 12 }}>
                <input type="checkbox" name="confirm" required /> Ja, „{portfolio.name}" mit allen Positionen löschen
              </label>
              <button className="danger" type="submit">
                Endgültig löschen
              </button>
            </form>
          </section>
        </div>
      </div>
    </>
  );
}
