// „Zu tun“ der Portfolio-Seite (Szenarien P1, P2, P7 bis P9, P13): je Auftrag eine Zeile; aufgeklappt der Orderzettel mit ISIN und
// Stückzahl zum Kopieren, „Ausgeführt“ und „Übergehen“. Darunter eingeklappt, was zu klein ist oder übergangen wurde. Ein
// Wikifolio mit Schlüsseln gibt die angehakten Vorschläge mit einem Knopf als Limit-Orders auf; was dort wartet, steht darunter.

import Link from "next/link";
import type { OrderEntry, Portfolio } from "../../../data/db.ts";
import { LIMIT_BUFFER, priceOutdated, proposedLimit, proposedShares, validUntil } from "../../../portfolio/brokerOrders.ts";
import { undoProblem } from "../../../portfolio/orderBooking.ts";
import { buyReason, type OrderSheet, orderFee } from "../../../portfolio/orders.ts";
import type { PortfolioView } from "../../../portfolio/portfolioView.ts";
import type { Strategy } from "../../../strategies/index.ts";
import { CopyButton } from "../../copyButton.tsx";
import { amount, isoDate, percent } from "../../format.ts";
import { Help } from "../../help.tsx";
import { cancelWikifolioOrder, executeOrder, passOrder, placeWikifolioOrders, revertOrder } from "../../orderActions.ts";
import { stockPath } from "../../origin.ts";
import { PendingButton } from "../../pendingButton.tsx";

type Row = PortfolioView["rows"][number];

const euro = (value: number) => `${amount(value, 0)} €`;
/** Stückzahl mit so vielen Stellen wie nötig, höchstens vier (Bruchstücke aus Sparplänen). */
const pieces = (value: number) => amount(value, Number.isInteger(value) ? 0 : 4);
const input = (value: number, digits: number) => String(Math.round(value * 10 ** digits) / 10 ** digits);

export interface OrderContext {
  portfolio: Portfolio;
  /** Strategie, nach der die Vorschläge gerechnet sind; in der Vorschau nicht die des Portfolios. */
  strategy: Strategy;
  /** Adresse der Seite, für Rücksprünge von der Aktie. */
  here: string;
  /** Aktienseite mit der Strategie der Vorschläge und Rücksprung hierher. */
  stockHref: (stockId: string) => string;
  name: (stockId: string) => string;
  isin: (stockId: string) => string | null;
  priceDate: (stockId: string) => string | null;
  costs: ReadonlyMap<string, number>;
  /** Nur lesen: beim Ansehen und in der Vorschau einer anderen Strategie. */
  readOnly: boolean;
  /** Der Bestand kommt aus wikifolio; gebucht wird dort. */
  synced: boolean;
  /** Orders, die bei wikifolio auf ihr Limit warten. */
  waiting: readonly OrderEntry[];
  today: string;
}

/** Zu tun ist bei einem gehaltenen Titel, der stehen bleibt: der Weg zur Bewertung. */
export function WaitingLink({ row, context }: { row: Row; context: OrderContext }) {
  const { strategy } = context;
  return (
    <Link className="tag warn" href={stockPath(row.id, context.here, { strategie: strategy.id, ansicht: "bewertung" }, "#urteil")}>
      {row.action === "prüfen" ? "Zahlen prüfen" : (strategy.incomplete?.todo ?? "erst bewerten")}
    </Link>
  );
}

/** Formular, zu dem die Felder aller Zeilen gehören: ein Knopf gibt die angehakten Orders zusammen auf. Die Übersicht zeigt mehrere. */
const brokerForm = (context: OrderContext) => `wikifolio-orders-${context.portfolio.id}`;

/** Sagt der Server Action, von welcher Seite der Auftrag kam; dorthin geht es danach zurück. */
const Origin = ({ context }: { context: OrderContext }) => <input type="hidden" name="zurueck" value={context.here} />;

/** Stückzahl und Limit, mit denen eine Zeile bei wikifolio aufgegeben würde; `null`, wenn dafür etwas fehlt. */
function brokerOrder(row: Row, context: OrderContext): { shares: number; limit: number } | null {
  if (!context.synced || context.readOnly || (row.action !== "kaufen" && row.action !== "verkaufen")) return null;
  const shares = proposedShares(row);
  if (shares === null || row.priceEur === null || context.isin(row.id) === null) return null;
  if (priceOutdated(context.priceDate(row.id), context.today)) return null;
  return { shares, limit: proposedLimit(row.priceEur, row.action) };
}

/** @param small Unter dem Mindestbetrag: geht nur mit, wer es selbst anhakt. */
function Order({ row, context, small = false }: { row: Row; context: OrderContext; small?: boolean }) {
  const { portfolio } = context;
  const buying = row.action === "kaufen";
  const volume = Math.abs(row.changeEur);
  const whole = !buying && row.targetWeight === 0;
  const count = whole ? row.shares : row.priceEur ? Math.round(volume / row.priceEur) : null;
  const isin = context.isin(row.id);
  const priceDate = context.priceDate(row.id);
  const fee = orderFee(portfolio.source, volume);
  const cost = whole ? context.costs.get(row.id) : undefined;
  const gain = cost === undefined ? null : volume - cost - (fee ?? 0);
  const broker = brokerOrder(row, context);
  const facts = [
    row.priceEur === null ? null : `Kurs ${amount(row.priceEur)} € vom ${isoDate(priceDate)}`,
    fee ? `Gebühr ca. ${amount(fee)} €` : null,
    gain === null ? null : `${gain < 0 ? "Verlust" : "Gewinn"} ca. ${euro(Math.abs(gain))}${fee ? " nach Gebühr" : ""}, vor Steuer`,
  ].filter(Boolean);
  return (
    <details className="order">
      <summary>
        <span className={buying ? "buy" : "sell"}>
          {buying ? "Kaufen" : "Verkaufen"} {euro(volume)}
          {count !== null && count > 0 && <small>{whole ? `alle ${pieces(count)} St.` : `ca. ${pieces(count)} St.`}</small>}
        </span>
        <span>
          <Link className="name" href={context.stockHref(row.id)}>
            {context.name(row.id)}
          </Link>
          <small>
            {percent(row.heldWeight)} → {percent(row.targetWeight)} · {row.reason ?? buyReason(row)}
            {broker && ` · Limit ${amount(broker.limit, broker.limit < 1 ? 4 : 2)} €`}
          </small>
        </span>
      </summary>
      <div className="order-slip">
        <p className="row">
          {isin ? (
            <>
              ISIN <strong>{isin}</strong> <CopyButton value={isin} label="ISIN" />
            </>
          ) : (
            <span className="meta">ISIN unbekannt ({row.id})</span>
          )}
          {count !== null && count > 0 && (
            <>
              Stück <strong>{pieces(count)}</strong> <CopyButton value={input(count, 4).replace(".", ",")} label="Stückzahl" />
            </>
          )}
        </p>
        {facts.length > 0 && <p className="meta">{facts.join(" · ")}</p>}
        {!context.readOnly && (
          <>
            {context.synced ? (
              broker ? (
                <div className="row">
                  <label className="meta">
                    <input type="checkbox" name="titel" value={row.id} form={brokerForm(context)} defaultChecked={!small} /> aufgeben
                  </label>
                  <label className="field">
                    Stück
                    <input
                      name={`stueck.${row.id}`}
                      form={brokerForm(context)}
                      type="number"
                      min={0}
                      max={buying ? undefined : row.shares}
                      step="any"
                      inputMode="decimal"
                      autoComplete="off"
                      defaultValue={input(broker.shares, 6)}
                    />
                  </label>
                  <label className="field">
                    Limit
                    <input
                      name={`limit.${row.id}`}
                      form={brokerForm(context)}
                      type="number"
                      min={0}
                      step="any"
                      inputMode="decimal"
                      autoComplete="off"
                      defaultValue={input(broker.limit, broker.limit < 1 ? 4 : 2)}
                    />
                    <span className="unit">€</span>
                  </label>
                </div>
              ) : (
                <p className="meta">
                  {isin === null
                    ? "Ohne ISIN"
                    : row.priceEur !== null && priceOutdated(priceDate, context.today)
                      ? "Mit einem Kurs, der älter als eine Woche ist,"
                      : "Ohne Kurs oder für weniger als ein Stück"}{" "}
                  lässt sich die Order nicht von hier aufgeben; nach der Order bei wikifolio oben „Bestand abgleichen“.
                </p>
              )
            ) : (
              <form className="row" action={executeOrder.bind(null, portfolio.id, row.id, row.action!)}>
                <Origin context={context} />
                <input type="hidden" name="bestand" value={row.shares} />
                <label className="field">
                  Stück
                  <input
                    name="stueck"
                    type="number"
                    min={0}
                    max={buying ? undefined : row.shares}
                    step="any"
                    inputMode="decimal"
                    autoComplete="off"
                    required
                    defaultValue={count ? input(count, 6) : ""}
                  />
                </label>
                <label className="field">
                  Kurs
                  <input
                    name="kurs"
                    type="number"
                    min={0}
                    step="any"
                    inputMode="decimal"
                    autoComplete="off"
                    required
                    defaultValue={row.priceEur === null ? "" : input(row.priceEur, row.priceEur < 10 ? 4 : 2)}
                  />
                  <span className="unit">€</span>
                </label>
                <label className="field">
                  Gebühr
                  <input
                    name="gebuehr"
                    type="number"
                    min={0}
                    step="0.01"
                    inputMode="decimal"
                    autoComplete="off"
                    defaultValue={fee === null ? "" : input(fee, 2)}
                  />
                  <span className="unit">€</span>
                </label>
                <PendingButton label="Ausgeführt" pendingLabel="Wird gebucht …" />
              </form>
            )}
            <form className="row" action={passOrder.bind(null, portfolio.id, row.id, row.action!)}>
              <Origin context={context} />
              <input
                className="wide"
                type="text"
                name="grund"
                maxLength={200}
                placeholder="Grund, wenn du magst"
                aria-label={`Grund, ${context.name(row.id)} zu übergehen`}
                autoComplete="off"
              />
              <PendingButton className="quiet" label="Übergehen" pendingLabel="Wird gespeichert …" />
            </form>
          </>
        )}
      </div>
    </details>
  );
}

/** Orders, die bei wikifolio auf ihr Limit warten, mit „Löschen“. */
function WaitingOrders({ context }: { context: OrderContext }) {
  const { waiting } = context;
  if (waiting.length === 0) return null;
  return (
    <>
      <h3 className="todo-head">Bei wikifolio aufgegeben</h3>
      <ul className="todo">
        {waiting.map((entry) => (
          <li key={entry.id} className="order-wait">
            <span className={entry.action === "kaufen" ? "buy" : "sell"}>
              {entry.action === "kaufen" ? "Kaufen" : "Verkaufen"} {entry.shares === null ? "" : `${pieces(entry.shares)} St.`}
            </span>
            <span>
              <Link className="name" href={context.stockHref(entry.stockId)}>
                {context.name(entry.stockId)}
              </Link>
              <small>
                Limit {entry.limitEur === null ? "–" : `${amount(entry.limitEur, entry.limitEur < 1 ? 4 : 2)} €`} · gültig bis{" "}
                {isoDate(entry.validUntil)} · aufgegeben am {isoDate(entry.at.slice(0, 10))}
                {entry.brokerStatus ? ` · ${entry.brokerStatus}` : ""}
              </small>
            </span>
            {!context.readOnly && (
              <form action={cancelWikifolioOrder.bind(null, context.portfolio.id, entry.id)}>
                <Origin context={context} />
                <PendingButton className="quiet small" label="Order löschen" pendingLabel="Wird gelöscht …" />
              </form>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}

/** Ob die Karte überhaupt etwas zu zeigen hat. */
const isEmpty = ({ now, small, skipped }: OrderSheet<Row>, context: OrderContext) =>
  now.length + small.length + skipped.length + context.waiting.length === 0;

/** „Zu tun“ als eigene Karte der Portfolio-Seite. */
export function OrderList({ sheet, context }: { sheet: OrderSheet<Row>; context: OrderContext }) {
  if (isEmpty(sheet, context)) return null;
  return (
    <section className="card" aria-labelledby="zu-tun">
      <div className="card-head">
        <div className="title-line">
          <h2 id="zu-tun">Zu tun</h2>
          <OrderHelp synced={context.synced} minimum={sheet.minimum} />
        </div>
        <span className="meta">Zeile antippen für den Orderzettel</span>
      </div>
      <OrderRows sheet={sheet} context={context} />
    </section>
  );
}

export function OrderHelp({ synced, minimum }: { synced: boolean; minimum: number }) {
  return (
    <Help label="Was bewirken „Ausgeführt“ und „Übergehen“?">
      <p>
        „Ausgeführt“ bucht Stückzahl, Barbestand und Einstand, bis zur nächsten Übernahme aus der Bank. „Übergehen“ blendet den Vorschlag
        aus, bis er die Richtung wechselt oder sich sein Betrag um mehr als ein Viertel ändert.
      </p>
      {synced && (
        <p>
          „Orders bei wikifolio aufgeben“ schickt die angehakten Vorschläge als Limit-Orders, Verkäufe zuerst. Das Limit liegt{" "}
          {percent(LIMIT_BUFFER, 0)} über (Kauf) oder unter (Verkauf) dem letzten Kurs und lässt sich in der Zeile ändern. Ausgeführt ist
          eine Order erst, wenn der Kurs das Limit erreicht; der Abgleich holt Bestand und Zustand nach.
        </p>
      )}
      {minimum > 0 && (
        <p>
          Unter {euro(minimum)} {synced ? "ändert eine Order das Portfolio kaum" : "kostet eine Order oft mehr als 1 %"}; solche Vorschläge
          stehen eingeklappt.
        </p>
      )}
    </Help>
  );
}

/** Die Aufträge eines Portfolios ohne Karte: Zeilen, gemeinsamer Knopf, Wartendes, Kleines, Übergangenes. */
export function OrderRows({ sheet, context }: { sheet: OrderSheet<Row>; context: OrderContext }) {
  const { now, small, skipped, minimum } = sheet;
  if (isEmpty(sheet, context)) return null;
  const canSend = (row: Row) => brokerOrder(row, context) !== null;
  const sendable = now.filter(canSend).length;
  const unsendable = now.length - sendable;
  const unsendableNote = `${unsendable} nicht von hier: ISIN oder Kurs der letzten Woche fehlt, siehe Zeile.`;
  const sendForm = (
    <form id={brokerForm(context)} className="row order-send" action={placeWikifolioOrders.bind(null, context.portfolio.id)}>
      <Origin context={context} />
      <PendingButton
        label={
          sendable > 1 ? `${sendable} Orders bei wikifolio aufgeben` : `${sendable === 1 ? "Order" : "Angehakte"} bei wikifolio aufgeben`
        }
        pendingLabel="Wird aufgegeben …"
      />
      <span className="meta">
        Limit-Orders bis {isoDate(validUntil(context.today))}, änderbar je Zeile.
        {unsendable > 0 && ` ${unsendableNote}`}
      </span>
    </form>
  );
  return (
    <>
      {now.length === 0 && <p className="empty">{small.length > 0 ? `Nichts ab ${euro(minimum)}.` : "Nichts offen."}</p>}
      {now.length > 0 && (
        <ol className="todo">
          {now.map((row) => (
            <li key={row.id}>
              {row.action === "bewerten" || row.action === "prüfen" ? (
                <div className="order-wait">
                  <WaitingLink row={row} context={context} />
                  <span>
                    <Link className="name" href={context.stockHref(row.id)}>
                      {context.name(row.id)}
                    </Link>
                    <small>
                      {percent(row.heldWeight)} bleibt{row.reason ? ` · ${row.reason}` : ""}
                    </small>
                  </span>
                </div>
              ) : (
                <Order row={row} context={context} />
              )}
            </li>
          ))}
        </ol>
      )}
      {sendable > 0 && sendForm}
      {sendable === 0 && unsendable > 0 && context.synced && !context.readOnly && <p className="meta order-send">{unsendableNote}</p>}
      <WaitingOrders context={context} />
      {small.length > 0 && (
        <details className="more">
          <summary>
            {small.length === 1 ? "Eine kleine Abweichung" : `${small.length} kleine Abweichungen`} unter {euro(minimum)}
          </summary>
          <ol className="todo">
            {small.map((row) => (
              <li key={row.id}>
                <Order row={row} context={context} small />
              </li>
            ))}
          </ol>
          {sendable === 0 && small.some(canSend) && sendForm}
        </details>
      )}
      {skipped.length > 0 && (
        <details className="more">
          <summary>{skipped.length === 1 ? "Ein Vorschlag übergangen" : `${skipped.length} Vorschläge übergangen`}</summary>
          <ul className="todo">
            {skipped.map(({ row, entry }) => (
              <li key={row.id} className="order-wait">
                <span className="meta">
                  {row.action === "kaufen" ? "Kaufen" : "Verkaufen"} {euro(Math.abs(row.changeEur))}
                </span>
                <span>
                  <Link className="name" href={context.stockHref(row.id)}>
                    {context.name(row.id)}
                  </Link>
                  <small>
                    übergangen am {isoDate(entry.at.slice(0, 10))}
                    {entry.note ? `: ${entry.note}` : ""}
                  </small>
                </span>
                {!context.readOnly && (
                  <form action={revertOrder.bind(null, context.portfolio.id, entry.id)}>
                    <Origin context={context} />
                    <PendingButton className="quiet small" label="Wieder zeigen" pendingLabel="Wird gespeichert …" />
                  </form>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

/** So viele Einträge zeigt das Orderprotokoll. */
const LOG_ROWS = 50;

/** Orderprotokoll, eingeklappt: was wann ausgeführt oder übergangen wurde und worauf die Entscheidung stand. */
export function OrderLog(props: {
  entries: readonly OrderEntry[];
  holdings: ReadonlyMap<string, number>;
  context: OrderContext;
  strategyName: (id: string) => string;
}) {
  const { entries, holdings, context } = props;
  if (entries.length === 0) return null;
  return (
    <details className="card" id="auftraege">
      <summary className="card-head">
        <h2>Orderprotokoll</h2>
        <span className="meta">{entries.length === 1 ? "ein Eintrag" : `${amount(entries.length, 0)} Einträge`}</span>
      </summary>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Aktie</th>
              <th>Tag</th>
              <th>Vorschlag</th>
              <th className="num">Stück</th>
              <th className="num">Kurs</th>
              <th className="num">Gebühr</th>
              <th>Entscheidung</th>
              <th>
                <span className="sr-only">Zurücknehmen</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.slice(0, LOG_ROWS).map((entry) => (
              <tr key={entry.id}>
                <td>
                  <Link className="name" href={context.stockHref(entry.stockId)}>
                    {context.name(entry.stockId)}
                  </Link>
                </td>
                <td>{isoDate(entry.at.slice(0, 10))}</td>
                <td>
                  {entry.action} <small>{entry.status}</small>
                </td>
                <td className="num">{entry.shares === null ? "–" : pieces(entry.shares)}</td>
                <td className="num">{entry.priceEur === null ? "–" : `${amount(entry.priceEur)} €`}</td>
                <td className="num">{entry.feeEur === null ? "–" : `${amount(entry.feeEur)} €`}</td>
                <td className="wrap">
                  {entry.metric === null ? "ohne Kennzahl" : `${percent(entry.metric)}, Rang ${entry.rank}`}
                  <small>
                    {props.strategyName(entry.strategy)} {entry.strategyVersion}
                    {entry.note ? ` · ${entry.note}` : ""}
                  </small>
                </td>
                <td>
                  {!context.readOnly && undoProblem(entry, { holdings, entries, cashEur: context.portfolio.cashEur }) === null && (
                    <form action={revertOrder.bind(null, context.portfolio.id, entry.id)}>
                      <Origin context={context} />
                      <PendingButton className="quiet small" label="Rückgängig" pendingLabel="…" />
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/** Was nach einem Auftrag passiert ist: gebucht oder übergangen mit „Rückgängig“, zurückgenommen, aufgegeben. */
export function OrderNotices(props: {
  query: { auftrag?: string; zurueck?: string; orders?: string };
  entries: readonly OrderEntry[];
  context: OrderContext;
}) {
  const { query, entries, context } = props;
  const handled = query.auftrag ? entries.find((e) => e.id === Number(query.auftrag)) : undefined;
  const placed = Number(query.orders ?? 0);
  return (
    <>
      {handled && (
        <form className="notice ok row" action={revertOrder.bind(null, context.portfolio.id, handled.id)}>
          <Origin context={context} />
          <span role="status">
            {context.name(handled.stockId)}: {handled.status === "ausgeführt" ? "gebucht" : "übergangen"}.
          </span>
          <button className="quiet" type="submit">
            Rückgängig
          </button>
        </form>
      )}
      {query.zurueck && <div className="notice ok">Zurückgenommen.</div>}
      {placed > 0 && (
        <div className="notice ok" role="status">
          {placed === 1 ? "Eine Order" : `${placed} Orders`} bei wikifolio aufgegeben. Ausgeführt wird, sobald der Kurs das Limit erreicht;
          der Abgleich holt den Bestand nach.
        </div>
      )}
    </>
  );
}

/** „ein Verkauf über 2.000 € und 3 Käufe über 9.500 €“; leer, wenn nichts vorgeschlagen ist. */
export function proposalText(rows: readonly Row[]): string {
  const part = (action: Row["action"], one: string, many: string) => {
    const chosen = rows.filter((row) => row.action === action);
    if (chosen.length === 0) return [];
    return [
      `${chosen.length === 1 ? one : `${chosen.length} ${many}`} über ${euro(Math.abs(chosen.reduce((sum, row) => sum + row.changeEur, 0)))}`,
    ];
  };
  return [...part("verkaufen", "ein Verkauf", "Verkäufe"), ...part("kaufen", "ein Kauf", "Käufe")].join(" und ");
}
