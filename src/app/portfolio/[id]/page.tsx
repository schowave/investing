import Link from "next/link";
import { notFound } from "next/navigation";
import { syncsFromWikifolio } from "../../../data/wikifolio.ts";
import { CANDIDATES_MAX } from "../../../jobs/candidates.ts";
import { candidatesRun, wikifolioRun } from "../../../jobs/wikifolioRun.ts";
import { waitingOrders } from "../../../portfolio/brokerOrders.ts";
import { baselineOf, changesSince } from "../../../portfolio/changes.ts";
import { dividendHints, dividendOutlook } from "../../../portfolio/dividends.ts";
import { loadHistory } from "../../../portfolio/historyLoad.ts";
import { minOrderEur, orderSheet } from "../../../portfolio/orders.ts";
import { compareStrategies, loadPortfolio } from "../../../portfolio/portfolioRun.ts";
import type { Share } from "../../../portfolio/portfolioView.ts";
import { allChoices, choiceByKey, choiceKey, choiceLabel, STRATEGIES, strategyOf } from "../../../strategies/index.ts";
import {
  deletePortfolio,
  prepareCandidatesFor,
  saveHoldings,
  setPortfolioSelection,
  setPortfolioSource,
  setPortfolioStrategy,
  startWikifolioSync,
} from "../../actions.ts";
import { dividendHintText } from "../../dividendText.ts";
import { amount, isoDate, percent } from "../../format.ts";
import { Help } from "../../help.tsx";
import { LiveUpdate } from "../../liveUpdate.tsx";
import { revertOrder } from "../../orderActions.ts";
import { stockPath } from "../../origin.ts";
import { credentials, database, today } from "../../server.ts";
import { ownPortfolio, session } from "../../session.ts";
import { HoldingFinder } from "../holdingFinder.tsx";
import { SourceFields } from "../sourceFields.tsx";
import { StrategySelect } from "../strategySelect.tsx";
import { DividendSection } from "./dividendSection.tsx";
import { HistorySection, historyCurve, historyPeriod } from "./historySection.tsx";
import { type OrderContext, OrderList, OrderLog } from "./orderList.tsx";
import { WikifolioLive } from "./wikifolioLive.tsx";

export const dynamic = "force-dynamic";

/** So viele Änderungen nennt „Neu seit …“; mehr wäre eine zweite Liste statt eines Blicks. */
const CHANGES_SHOWN = 5;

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
  searchParams: Promise<{
    fehler?: string;
    gespeichert?: string;
    auftrag?: string;
    zurueck?: string;
    orders?: string;
    lauf?: string;
    vorschau?: string;
    zeitraum?: string;
    kurve?: string;
  }>;
}) {
  const id = Number((await props.params).id);
  const query = await props.searchParams;
  const db = database();
  const { user, viewing, admin } = await session();
  // Nur eigene Portfolios; ein fremdes ist „nicht gefunden“ (ADR 0003).
  const portfolio = Number.isInteger(id) ? await ownPortfolio(id) : null;
  if (!portfolio) notFound();

  // Vorschau: dasselbe Portfolio nach einer anderen Strategie, ohne sie zu speichern (Umschalter unter dem Titel).
  const own = strategyOf(portfolio);
  const wanted = choiceByKey(query.vorschau);
  const preview = wanted && choiceKey(wanted) !== choiceKey(own) ? wanted : null;
  const valued = new Map();
  const { strategy, choice, profile, holdings, stocks, view, doubtful } = loadPortfolio(db, portfolio, today(), valued, preview ?? own);
  const comparison = compareStrategies(db, portfolio, today(), allChoices(), valued);
  const metricTitle = strategy.metricLabel[0]!.toUpperCase() + strategy.metricLabel.slice(1);
  const here = `/portfolio/${portfolio.id}`;
  const isModel = portfolio.source === "muster";
  const names = new Map(stocks.map((s) => [s.id, s.name]));
  // Verlauf: gespeicherte Tagesstände bis gestern, heute der Stand, den die Seite oben zeigt.
  const history = loadHistory(db, portfolio, { date: today(), totalEur: view.totalEur, details: { rows: view.rows } });
  const period = historyPeriod(query.zeitraum);
  const curve = historyCurve(query.kurve);
  const historyLink = (extra: Record<string, string>) => {
    const state: Record<string, string> = {
      zeitraum: period.key,
      kurve: curve,
      ...(preview ? { vorschau: choiceKey(preview) } : {}),
      ...extra,
    };
    const params = new URLSearchParams(
      Object.entries(state).filter(([key, value]) => !(key === "zeitraum" && value === "1j") && !(key === "kurve" && value === "wert")),
    );
    return `${here}${params.size > 0 ? `?${params}` : ""}#verlauf`;
  };
  const costs = db.holdingCosts(portfolio.id);
  const sinceBuy = new Map(
    view.rows
      .filter((r) => r.shares > 0 && r.valueEur !== null && costs.has(r.id))
      .map((r) => [r.id, { costEur: costs.get(r.id)!, valueEur: r.valueEur! }]),
  );
  const targetCount = view.rows.filter((r) => r.targetWeight > 0).length;
  // Was jetzt zu tun ist, zuerst und geordnet (Szenario P1); Kleines und Übergangenes eingeklappt darunter.
  const entries = db.orders(portfolio.id);
  const sheet = orderSheet(view.rows, { source: portfolio.source, strategy: strategy.id, entries });
  const buys = sheet.now.filter((r) => r.action === "kaufen");
  const sells = sheet.now.filter((r) => r.action === "verkaufen");
  const empty = holdings.size === 0 && portfolio.cashEur === 0 && portfolio.otherEur === 0;
  const start = isModel && portfolio.startEur && portfolio.startedOn ? { date: portfolio.startedOn, totalEur: portfolio.startEur } : null;
  const waiting = view.rows.filter((r) => r.action === "bewerten" || r.action === "prüfen").length;
  /** Gehaltener Titel, der stehen bleibt: was zu tun ist, mit dem Weg dorthin. */
  const waitingLink = (row: (typeof view.rows)[number]) => (
    <Link className="tag warn" href={stockPath(row.id, here, { strategie: strategy.id, ansicht: "bewertung" }, "#urteil")}>
      {row.action === "prüfen" ? "Zahlen prüfen" : (strategy.incomplete?.todo ?? "erst bewerten")}
    </Link>
  );
  // Art des Portfolios: comdirect übernimmt auf Knopfdruck, wikifolio gleicht ab, sobald Symbol und Schlüssel da sind.
  const access = credentials().status(user.id);
  const brokers = { comdirect: access.comdirect !== null, wikifolio: access.wikifolio !== null };
  const fromWikifolio = syncsFromWikifolio(portfolio, brokers.wikifolio);
  const wikifolio = fromWikifolio ? wikifolioRun(db, portfolio.id) : null;
  // „Kandidaten vorbereiten“ (Spezifikation 6.7): nur der Verwalter, nur bei einer Strategie mit Urteilen, nie in der Vorschau.
  const preparing =
    admin && !viewing && !isModel && preview === null && own.strategy.judgementBonus > 0 && portfolio.selection === "watchlist"
      ? candidatesRun(db, portfolio.id)
      : null;
  const isComdirect = portfolio.source === "comdirect";
  const isWikifolio = portfolio.source === "wikifolio";
  const unmatched = db.unmatchedPositions(portfolio.id);
  const tradable = portfolio.wikifolio === null ? null : db.tradable(portfolio.id);
  const keysMissing = isWikifolio && !brokers.wikifolio;
  const knownDepots = db.comdirectDepots(user.id);
  const depotName = knownDepots.find((d) => d.id === portfolio.comdirectDepotId)?.displayId;
  const sourceText = isComdirect
    ? `Depot bei der comdirect${depotName ? ` ${depotName}` : ""}`
    : isWikifolio
      ? fromWikifolio
        ? `Bestand aus wikifolio ${portfolio.wikifolio}, ${portfolio.syncedAt ? `abgeglichen am ${isoDate(portfolio.syncedAt.slice(0, 10))} um ${portfolio.syncedAt.slice(11, 16)} UTC` : "noch nicht abgeglichen"}${tradable ? `; Anlageuniversum vom ${isoDate(tradable.loadedAt.slice(0, 10))}` : ""}`
        : `Wikifolio${portfolio.wikifolio ? ` ${portfolio.wikifolio}` : ""}, Bestand von Hand bis zum ersten Abgleich`
      : isModel
        ? `Musterportfolio${start ? ` seit ${isoDate(start.date)} mit ${euro(start.totalEur)}` : ""}, folgt den Vorschlägen mit jedem Abgleich`
        : "Bestand von Hand";
  const confirmed =
    !fromWikifolio && !isModel && portfolio.confirmedAt ? `, bestätigt am ${isoDate(portfolio.confirmedAt.slice(0, 10))}` : "";
  const heldRows = view.rows.filter((r) => r.shares > 0);
  const nameOf = (stockId: string) => names.get(stockId) ?? db.stock(stockId)?.name ?? stockId;
  const isins = new Map(stocks.map((s) => [s.id, s.isin ?? null]));
  const orders: OrderContext = {
    portfolio,
    here,
    name: nameOf,
    isin: (stockId) => isins.get(stockId) ?? null,
    priceDate: (stockId) => db.latestPrice(stockId)?.date ?? null,
    costs,
    waitingLink,
    readOnly: viewing || preview !== null,
    synced: fromWikifolio,
    waiting: waitingOrders(entries),
    today: today(),
  };
  const handled = query.auftrag ? entries.find((e) => e.id === Number(query.auftrag)) : undefined;
  const hints = dividendHints(db, holdings.keys(), today());
  // „Neu seit …“ (Szenario P10): das Ziel gegen einen Tagesstand von vor einer Woche; in der Vorschau verglicht es zwei Strategien.
  const baseline = preview ? null : baselineOf(db.portfolioSnapshots(portfolio.id, 10), today());
  const changes = baseline
    ? changesSince(baseline.details, baseline.date, {
        strategy: strategy.id,
        profile: choice.profile.key,
        rows: view.rows,
        hints,
        today: today(),
      })
    : [];
  const newRows = view.rows.filter((r) => r.shares === 0);

  let finding: string;
  if (empty)
    finding = isModel
      ? "Kein Kapital mehr; lösch es und leg es neu an."
      : fromWikifolio
        ? "Noch kein Bestand aus wikifolio; Vorschläge nach dem ersten Abgleich."
        : isComdirect
          ? "Noch kein Bestand; übernimm ihn aus der comdirect oder trag ihn unten ein."
          : "Noch kein Bestand; trag unten Stückzahlen und Barbestand ein.";
  else if (sells.length + buys.length === 0)
    finding =
      targetCount === 0
        ? "Kein Kandidat; das Ziel ist nur Barbestand."
        : sheet.small.length > 0
          ? `Nur Abweichungen unter ${euro(minOrderEur(portfolio.source))}.`
          : sheet.skipped.length > 0
            ? "Nichts offen; Vorschläge übergangen."
            : "Bestand und Ziel stimmen überein.";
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
  if (!empty && waiting > 0)
    finding += ` ${waiting === 1 ? "Eine Position wartet" : `${waiting} Positionen warten`} auf vollständige oder geprüfte Zahlen.`;

  if (!empty && isModel && start && view.totalEur > 0)
    finding += ` Seit dem Start ${view.totalEur >= start.totalEur ? "+" : ""}${percent(view.totalEur / start.totalEur - 1)}.`;

  // Im Formular oben, was gehalten wird oder gekauft werden soll; die übrige Watchlist aufklappbar (sonst 180 leere Felder).
  const inTarget = new Set(view.rows.filter((r) => r.targetWeight > 0).map((r) => r.id));
  const shown = stocks.filter((stock) => (holdings.get(stock.id) ?? 0) > 0 || inTarget.has(stock.id));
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
      <td className="num">
        <span className="field">
          <input
            id={`cost:${stock.id}`}
            name={`cost:${stock.id}`}
            type="number"
            min={0}
            step="0.01"
            inputMode="decimal"
            autoComplete="off"
            aria-label={`Einstand ${stock.name}`}
            defaultValue={fieldNumber(costs.get(stock.id))}
          />
          <span className="unit">€</span>
        </span>
      </td>
    </tr>
  );

  const stockRow = (row: (typeof view.rows)[number]) => (
    <tr key={row.id}>
      <td>
        <div className="stock-cell">
          <Link className="name" href={stockPath(row.id, here)}>
            {names.get(row.id)}
          </Link>
          <small>{row.id}</small>
        </div>
      </td>
      <td className="num">{row.shares > 0 ? euro(row.valueEur) : <span className="meta">–</span>}</td>
      <td className="num">{percent(row.heldWeight)}</td>
      <td className="num">
        {row.action === "bewerten" || row.action === "prüfen" ? <span className="meta">bleibt</span> : percent(row.targetWeight)}
      </td>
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
        {(row.action === "bewerten" || row.action === "prüfen") && waitingLink(row)}
      </td>
      <td className="wrap">
        {row.reason ?? ""}
        {doubtful.has(row.id) && <small className="unsure">Zahlen prüfen: {doubtful.get(row.id)}</small>}
        {hints.has(row.id) && <small className="unsure">{dividendHintText(hints.get(row.id)!)}</small>}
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
          <div className="title-line">
            <h1>{portfolio.name}</h1>
            <Help label="Nach welchen Regeln rechnet das Portfolio?">
              <p>
                {choiceLabel(own)}
                {preview
                  ? ""
                  : strategy.hurdle
                    ? `: Basislimit ${percent(profile.baseLimit)}, Mindestposition ${percent(profile.minPosition, 0)}, Hürde ${percent(profile.minReturn)} (Anleiherendite), Tauschschwelle ${profile.swapThreshold * 100} Punkte`
                    : `: je Titel ${percent(profile.baseLimit, 0)}`}
                . Auswahl {portfolio.selection === "bestand" ? "nur aus dem Bestand" : "aus der Watchlist"}.
              </p>
            </Help>
          </div>
          <p className="finding">{finding}</p>
          <p className="meta">
            {sourceText}
            {confirmed} · {choiceLabel(own)}
            {preview ? (
              ""
            ) : (
              <>
                {" · "}
                <a href="#vergleich">vergleichen</a>
              </>
            )}
          </p>
        </div>
        <div className="title-actions">
          {isModel || viewing ? null : fromWikifolio ? (
            <form action={startWikifolioSync.bind(null, portfolio.id)}>
              <button className="quiet" type="submit" disabled={wikifolio?.active != null}>
                {wikifolio?.active ? "Wird abgeglichen …" : "Jetzt abgleichen"}
              </button>
            </form>
          ) : (
            <>
              {isComdirect && brokers.comdirect && (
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

      {preview && (
        <form className="notice row" action={setPortfolioStrategy.bind(null, portfolio.id)}>
          <span>
            Vorschau: Ziel nach <strong>{choiceLabel(preview)}</strong>; es gilt weiter {choiceLabel(own)}.
            {isModel ? " Ein Musterportfolio behält seine Strategie." : ""}
          </span>
          <input type="hidden" name="strategie" value={choiceKey(preview)} />
          {!isModel && <button type="submit">{choiceLabel(preview)} übernehmen</button>}
          <Link className="button quiet" href={here}>
            Zurück
          </Link>
        </form>
      )}
      {query.fehler && <div className="notice error">Nicht gespeichert: {query.fehler}</div>}
      {query.gespeichert === "comdirect" ? (
        <div className="notice ok">
          Bestand aus der comdirect übernommen.
          {query.lauf && (
            <>
              {" "}
              Fehlende Aktien werden aufgenommen (<Link href="/abgleich">Lauf {query.lauf}</Link>).
            </>
          )}
        </div>
      ) : (
        query.gespeichert && <div className="notice ok">Gespeichert.</div>
      )}
      {wikifolio && <WikifolioLive run={wikifolio} positions={heldRows.length} />}
      {preparing && (
        <LiveUpdate
          active={preparing.active !== null}
          running={
            preparing.active?.status === "queued"
              ? "Kandidaten vorbereiten wartet auf einen anderen Lauf …"
              : `Kandidaten werden aufgefrischt und eingestuft${preparing.active?.progressTotal ? `: ${preparing.active.progressDone ?? 0} von ${preparing.active.progressTotal}` : ""} …`
          }
          failed={preparing.latest !== null && preparing.latest.status !== "done"}
          done={
            <>
              Kandidaten vorbereitet: {preparing.latest?.summary ?? "fertig"}. <Link href="/abgleich">Protokoll</Link>
            </>
          }
        />
      )}
      {handled && (
        <form className="notice ok row" action={revertOrder.bind(null, portfolio.id, handled.id)}>
          <span role="status">
            {nameOf(handled.stockId)}: {handled.status === "ausgeführt" ? "gebucht" : "übergangen"}.
          </span>
          <button className="quiet" type="submit">
            Rückgängig
          </button>
        </form>
      )}
      {query.zurueck && <div className="notice ok">Zurückgenommen.</div>}
      {query.orders && Number(query.orders) > 0 && (
        <div className="notice ok" role="status">
          {query.orders === "1" ? "Eine Order" : `${Number(query.orders)} Orders`} bei wikifolio aufgegeben. Ausgeführt wird, sobald der
          Kurs das Limit erreicht; der Abgleich holt den Bestand nach.
        </div>
      )}
      {keysMissing && (
        <div className="notice">
          Schlüssel für wikifolio fehlen: <Link href="/konto">Konto</Link>. Bis dahin Bestand von Hand pflegen.
        </div>
      )}
      {isWikifolio && portfolio.wikifolio === null && (
        <div className="notice">Symbol des Wikifolios fehlt (unten unter „Art des Portfolios“).</div>
      )}
      {view.untradable.length > 0 && (
        <div className="notice">
          Nicht im Anlageuniversum des Wikifolios, übergangen: {view.untradable.map((s) => names.get(s)).join(", ")}.
        </div>
      )}
      {view.unpriced.length > 0 && (
        <div className="notice">Ohne Kurs, nicht im Wert: {view.unpriced.map((s) => names.get(s)).join(", ")}.</div>
      )}

      {!isModel && <OrderList sheet={sheet} context={orders} />}

      {baseline && changes.length > 0 && (
        <section className="card" aria-labelledby="neu">
          <div className="card-head">
            <h2 id="neu">Neu seit {isoDate(baseline.date)}</h2>
          </div>
          <ul className="todo">
            {changes.slice(0, CHANGES_SHOWN).map((change) => (
              <li key={`${change.id}-${change.text}`}>
                <Link className="name" href={stockPath(change.id, here)}>
                  {nameOf(change.id)}
                </Link>{" "}
                <span className="meta">{change.text}</span>
              </li>
            ))}
            {changes.length > CHANGES_SHOWN && (
              <li className="meta">und {changes.length - CHANGES_SHOWN} weitere, siehe „Ist gegen Ziel“</li>
            )}
          </ul>
        </section>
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
          <dt>{metricTitle} im Schnitt</dt>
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

      <HistorySection
        points={history.points}
        benchmark={history.benchmark}
        period={period}
        curve={curve}
        link={historyLink}
        name={nameOf}
        here={here}
        sinceBuy={sinceBuy}
        notInStocks={view.cashWeight + view.otherWeight}
      />

      <DividendSection outlook={dividendOutlook(db, holdings, today())} name={nameOf} here={here} />

      <section className="card">
        <div className="card-head">
          <h2>Ist gegen Ziel</h2>
          <span className="meta">{strategy.candidateRule(profile)}</span>
        </div>
        {view.rows.length === 0 ? (
          <p className="empty">
            Keine Positionen und keine Kandidaten. Bewerte Titel der Watchlist vollständig, damit ein Zielportfolio entsteht.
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
                    <td className="wrap">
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

      <OrderLog
        entries={entries}
        holdings={holdings}
        context={orders}
        strategyName={(id) => STRATEGIES.find((s) => s.id === id)?.name ?? id}
      />

      <section className="card" id="vergleich">
        <div className="card-head">
          <h2>Strategien im Vergleich</h2>
          <span className="meta">was jede Strategie aus diesem Bestand machen würde; ein Klick zeigt die Vorschau oben</span>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Strategie</th>
                <th className="num">Titel im Ziel</th>
                <th className="num">Baranteil im Ziel</th>
                <th className="num">Kennzahl im Ziel</th>
                <th className="num">Aufträge</th>
                <th className="num">Umschichtung</th>
              </tr>
            </thead>
            <tbody>
              {comparison.map((c) => (
                <tr key={choiceKey(c.choice)} className={choiceKey(c.choice) === choiceKey(choice) ? "current" : ""}>
                  <td>
                    <Link
                      href={choiceKey(c.choice) === choiceKey(own) ? here : `${here}?vorschau=${choiceKey(c.choice)}`}
                      aria-current={choiceKey(c.choice) === choiceKey(choice) ? "true" : undefined}
                    >
                      {choiceLabel(c.choice)}
                    </Link>
                    {choiceKey(c.choice) === choiceKey(own) ? (
                      <small>gilt für dieses Portfolio</small>
                    ) : (
                      <small className="wide-only">{c.choice.strategy.summary}</small>
                    )}
                  </td>
                  <td className="num">{c.positions}</td>
                  <td className="num">{percent(c.targetCashWeight)}</td>
                  <td className="num">
                    {percent(c.targetMetric)}
                    <small>{c.choice.strategy.metricLabel}</small>
                  </td>
                  <td className="num">{c.trades === 0 ? <span className="meta">keine</span> : c.trades}</td>
                  <td className="num">{percent(c.turnover)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="halves">
        <Distribution title="Nach Branche" column="Branche" shares={view.sectors} />
        <Distribution title="Nach Region" column="Region" shares={view.regions} />
      </div>

      <div className="columns">
        {fromWikifolio || isModel ? (
          <section className="card" id="bestand">
            <div className="card-head">
              <h2>{isModel ? "Bestand des Musterportfolios" : "Bestand aus wikifolio"}</h2>
              {isModel && <span className="meta">setzt die Vorschläge mit jedem Abgleich selbst um</span>}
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
                      <td className="num">{amount(count, isModel ? 2 : 0)} St.</td>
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
            <fieldset className="plain" disabled={viewing}>
              <div className="card-head">
                <h2>Bestand pflegen</h2>
                <span className="meta">leer heißt 0; Einstand für „seit Kauf“</span>
              </div>
              <div className="card-body">
                <HoldingFinder options={stocks.map((stock) => ({ id: stock.id, name: stock.name }))} />
              </div>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Position</th>
                      <th className="num">Menge</th>
                      <th className="num">Einstand</th>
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
                      <td />
                    </tr>
                    <tr>
                      <td>
                        <label htmlFor="other" className="factor">
                          Sonstige Anlagen
                        </label>
                        <span className="hint">Fonds, Anleihen, ETF; zählen zum Gesamtwert</span>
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
                      <td />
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
                <span className="meta">Fehlende Titel nimmst du im Datenvorrat auf.</span>
              </div>
            </fieldset>
          </form>
        )}

        <div className="stack">
          {!isModel && !viewing && (
            <>
              <section className="card">
                <div className="card-head">
                  <div className="title-line">
                    <h2>Art des Portfolios</h2>
                    <Help label="Was bedeuten die Arten?">
                      <p>
                        Ein Depot bei der comdirect übernimmt den Bestand aus der Bank. Ein Wikifolio gleicht nachts ab, sobald Symbol und
                        Schlüssel da sind; Kandidaten sind dann nur Titel aus seinem Anlageuniversum. Bis dahin pflegst du beide von Hand.
                      </p>
                    </Help>
                  </div>
                </div>
                <form className="card-body" action={setPortfolioSource.bind(null, portfolio.id)}>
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
                  <div className="title-line">
                    <h2>Strategie</h2>
                    <Help label="Was bewirkt ein Wechsel?">
                      <p>
                        Ein Wechsel gilt ab sofort; die Tagesstände davor bleiben, wie sie entstanden sind. „Strategien im Vergleich“ zeigt
                        andere Strategien vorher als Vorschau.
                      </p>
                    </Help>
                  </div>
                </div>
                <form className="card-body stack" action={setPortfolioStrategy.bind(null, portfolio.id)}>
                  <div className="row">
                    <StrategySelect value={choiceKey(own)} />
                    <button className="quiet" type="submit">
                      Übernehmen
                    </button>
                  </div>
                </form>
              </section>
            </>
          )}
          {!isModel && !viewing && (
            <section className="card">
              <div className="card-head">
                <div className="title-line">
                  <h2>Auswahl</h2>
                  <Help label="Was wählt die Auswahl?">
                    <p>
                      Welche Titel ins Zielportfolio dürfen: alle vollständig bewerteten der Watchlist oder nur die, die das Portfolio schon
                      hält (etwa um ein Wikifolio nachzubilden; der Rest des Ziels ist dann Bargeld).
                    </p>
                  </Help>
                </div>
              </div>
              <form className="card-body stack" action={setPortfolioSelection.bind(null, portfolio.id)}>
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
          )}
          {preparing && (
            <section className="card" id="kandidaten">
              <div className="card-head">
                <div className="title-line">
                  <h2>Neue Kandidaten</h2>
                  <Help label="Was tut „Kandidaten vorbereiten“?">
                    <p>
                      Der Lauf nimmt die renditestärksten Titel des Datenvorrats, die nicht auf der Watchlist stehen
                      {portfolio.wikifolio ? " und im Wikifolio handelbar sind" : ""}, lädt ihre Abschlüsse, Dividenden und Splits neu,
                      lässt sie mit Recherche einstufen und speichert die Bewertung. Auf die Watchlist kommt nur, was danach vollständig
                      bewertet, nicht ausgeschlossen und besser als der schwächste Titel des Zielportfolios ist. Vorher stuft er ein, was im
                      Portfolio nur noch auf das Urteil wartet.
                    </p>
                    <p>
                      Orders gibt er nicht auf: Die stehen danach unter „Zu tun“. Titel, die Werte von Hand brauchen (Finanzwerte),
                      überspringt er und nennt sie im Protokoll.
                    </p>
                  </Help>
                </div>
                <span className="meta">
                  {portfolio.autoCandidates > 0 ? `jede Nacht bis zu ${portfolio.autoCandidates}` : "nachts aus"}
                  {preparing.latest?.finishedAt ? `, zuletzt am ${isoDate(preparing.latest.finishedAt.slice(0, 10))}` : ""}
                </span>
              </div>
              <form className="card-body stack" action={prepareCandidatesFor.bind(null, portfolio.id)}>
                <div className="row">
                  <label className="field">
                    Neue Titel je Lauf
                    <input
                      name="anzahl"
                      type="number"
                      min={0}
                      max={CANDIDATES_MAX}
                      step={1}
                      inputMode="numeric"
                      required
                      defaultValue={portfolio.autoCandidates > 0 ? portfolio.autoCandidates : 5}
                    />
                  </label>
                  <button type="submit" disabled={preparing.active !== null}>
                    {preparing.active ? "Läuft …" : "Jetzt vorbereiten"}
                  </button>
                  <button className="quiet" type="submit" name="nachts" value="1">
                    Jede Nacht so viele (0 = aus)
                  </button>
                </div>
                {preparing.latest?.summary && <p className="meta">Letzter Lauf: {preparing.latest.summary}.</p>}
              </form>
            </section>
          )}
          {!viewing && (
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
          )}
        </div>
      </div>
    </>
  );
}
