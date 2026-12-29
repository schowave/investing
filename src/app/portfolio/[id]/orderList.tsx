// „Zu tun“ der Portfolio-Seite (Szenarien P1, P2, P7 bis P9): je Auftrag eine Zeile; aufgeklappt der Orderzettel mit ISIN und
// Stückzahl zum Kopieren, „Ausgeführt“ und „Übergehen“. Darunter eingeklappt, was zu klein ist oder übergangen wurde.

import Link from "next/link";
import type { ReactNode } from "react";
import type { OrderEntry, Portfolio } from "../../../data/db.ts";
import { undoProblem } from "../../../portfolio/orderBooking.ts";
import { buyReason, minOrderEur, type OrderSheet, orderFee } from "../../../portfolio/orders.ts";
import type { PortfolioView } from "../../../portfolio/portfolioView.ts";
import { CopyButton } from "../../copyButton.tsx";
import { amount, isoDate, percent } from "../../format.ts";
import { Help } from "../../help.tsx";
import { executeOrder, passOrder, revertOrder } from "../../orderActions.ts";
import { stockPath } from "../../origin.ts";
import { PendingButton } from "../../pendingButton.tsx";

type Row = PortfolioView["rows"][number];

const euro = (value: number) => `${amount(value, 0)} €`;
/** Stückzahl mit so vielen Stellen wie nötig, höchstens vier (Bruchstücke aus Sparplänen). */
const pieces = (value: number) => amount(value, Number.isInteger(value) ? 0 : 4);
const input = (value: number, digits: number) => String(Math.round(value * 10 ** digits) / 10 ** digits);

export interface OrderContext {
  portfolio: Portfolio;
  /** Adresse der Seite, für Rücksprünge von der Aktie. */
  here: string;
  name: (stockId: string) => string;
  isin: (stockId: string) => string | null;
  priceDate: (stockId: string) => string | null;
  costs: ReadonlyMap<string, number>;
  waitingLink: (row: Row) => ReactNode;
  /** Nur lesen: beim Ansehen und in der Vorschau einer anderen Strategie. */
  readOnly: boolean;
  /** Der Bestand kommt aus wikifolio; gebucht wird dort. */
  synced: boolean;
}

function Order({ row, context }: { row: Row; context: OrderContext }) {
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
          <Link className="name" href={stockPath(row.id, context.here)}>
            {context.name(row.id)}
          </Link>
          <small>
            {percent(row.heldWeight)} → {percent(row.targetWeight)} · {row.reason ?? buyReason(row)}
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
              <p className="meta">Nach der Order bei wikifolio oben „Jetzt abgleichen“.</p>
            ) : (
              <form className="row" action={executeOrder.bind(null, portfolio.id, row.id, row.action!)}>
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

export function OrderList({ sheet, context }: { sheet: OrderSheet<Row>; context: OrderContext }) {
  const { now, small, skipped } = sheet;
  if (now.length + small.length + skipped.length === 0) return null;
  const minimum = minOrderEur(context.portfolio.source);
  return (
    <section className="card" aria-labelledby="zu-tun">
      <div className="card-head">
        <div className="title-line">
          <h2 id="zu-tun">Zu tun</h2>
          <Help label="Was bewirken „Ausgeführt“ und „Übergehen“?">
            <p>
              „Ausgeführt“ bucht Stückzahl, Barbestand und Einstand, bis zur nächsten Übernahme aus der Bank. „Übergehen“ blendet den
              Vorschlag aus, bis er die Richtung wechselt oder sich sein Betrag um mehr als ein Viertel ändert.
            </p>
            {minimum > 0 && <p>Unter {euro(minimum)} kostet eine Order oft mehr als 1 %; solche Vorschläge stehen eingeklappt.</p>}
          </Help>
        </div>
        <span className="meta">Zeile antippen für den Orderzettel</span>
      </div>
      {now.length === 0 && <p className="empty">{small.length > 0 ? `Nichts ab ${euro(minimum)}.` : "Nichts offen."}</p>}
      {now.length > 0 && (
        <ol className="todo">
          {now.map((row) => (
            <li key={row.id}>
              {row.action === "bewerten" || row.action === "prüfen" ? (
                <div className="order-wait">
                  {context.waitingLink(row)}
                  <span>
                    <Link className="name" href={stockPath(row.id, context.here)}>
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
      {small.length > 0 && (
        <details className="more">
          <summary>
            {small.length === 1 ? "Eine kleine Abweichung" : `${small.length} kleine Abweichungen`} unter {euro(minimum)}
          </summary>
          <ol className="todo">
            {small.map((row) => (
              <li key={row.id}>
                <Order row={row} context={context} />
              </li>
            ))}
          </ol>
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
                  <Link className="name" href={stockPath(row.id, context.here)}>
                    {context.name(row.id)}
                  </Link>
                  <small>
                    übergangen am {isoDate(entry.at.slice(0, 10))}
                    {entry.note ? `: ${entry.note}` : ""}
                  </small>
                </span>
                {!context.readOnly && (
                  <form action={revertOrder.bind(null, context.portfolio.id, entry.id)}>
                    <PendingButton className="quiet small" label="Wieder zeigen" pendingLabel="Wird gespeichert …" />
                  </form>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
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
                  <Link className="name" href={stockPath(entry.stockId, context.here)}>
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
