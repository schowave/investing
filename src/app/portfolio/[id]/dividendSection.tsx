// Erwartete Dividenden der nächsten zwölf Monate auf der Portfolio-Seite (Szenario P11, Spezifikation 6.5), eingeklappt.

import Link from "next/link";
import { Fragment } from "react";
import type { DividendOutlook } from "../../../portfolio/dividends.ts";
import { amount, isoDate } from "../../format.ts";
import { stockPath } from "../../origin.ts";

const MONTHS = ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"];
const monthName = (month: string) => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

export function DividendSection(props: { outlook: DividendOutlook; name: (stockId: string) => string; here: string }) {
  const { outlook, name, here } = props;
  if (outlook.payments.length === 0) return null;
  const months = Map.groupBy(outlook.payments, (payment) => payment.date.slice(0, 7));
  return (
    <details className="card" id="dividenden">
      <summary className="card-head">
        <h2>Dividenden, nächste 12 Monate</h2>
        <span className="meta">geschätzt {amount(outlook.totalEur, 0)} € brutto</span>
      </summary>
      <p className="card-body hint">
        Nach Monat des Ex-Tags, das Geld kommt später. Geschätzt heißt: wie im Vorjahr, zum heutigen Wechselkurs, ohne Sonderdividenden.
      </p>
      {outlook.missing.length > 0 && (
        <p className="card-body notice">Ohne geladene Dividenden, nicht in der Summe: {outlook.missing.map(name).join(", ")}.</p>
      )}
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Aktie</th>
              <th>Ex-Tag</th>
              <th className="num">je Aktie</th>
              <th className="num">Betrag</th>
              <th>Stand</th>
            </tr>
          </thead>
          <tbody>
            {[...months].map(([month, payments]) => (
              <Fragment key={month}>
                <tr className="group">
                  <th colSpan={5}>
                    {monthName(month)}:{" "}
                    {amount(
                      payments.reduce((sum, p) => sum + p.eur, 0),
                      0,
                    )}{" "}
                    €
                  </th>
                </tr>
                {payments.map((payment) => (
                  <tr key={`${payment.stockId}-${payment.date}`}>
                    <td>
                      <Link className="name" href={stockPath(payment.stockId, here)}>
                        {name(payment.stockId)}
                      </Link>
                    </td>
                    <td>{payment.announced ? isoDate(payment.date) : `um den ${isoDate(payment.date)}`}</td>
                    <td className="num">
                      {amount(payment.value, payment.value < 1 ? 3 : 2)} {payment.currency}
                    </td>
                    <td className="num">{amount(payment.eur)} €</td>
                    <td className="meta">{payment.announced ? "angekündigt" : "geschätzt"}</td>
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
