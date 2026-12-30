// Kennzahlen je Geschäftsjahr: als Tabelle über zehn Jahre im Überblick und knapp neben der Bewertung (Szenario B5).

import type { FundamentalsYear } from "../../../data/db.ts";
import { amount, percent } from "../../format.ts";
import { sparkline } from "../analysis.ts";

type Series = { label: string; value: (year: FundamentalsYear) => number | null; asPercent?: boolean };
const perShare = (pick: (y: FundamentalsYear) => number | null) => (y: FundamentalsYear) => {
  const total = pick(y);
  return total === null || !y.shares ? null : total / y.shares;
};
const SERIES: Series[] = [
  { label: "Gewinn je Aktie", value: (y) => y.epsDiluted },
  { label: "Dividende je Aktie", value: (y) => y.dividendPerShare },
  { label: "Rückkäufe je Aktie", value: perShare((y) => y.repurchases) },
  { label: "Freier Cashflow je Aktie", value: perShare((y) => y.freeCashFlow) },
  { label: "Umsatz je Aktie", value: perShare((y) => y.revenue) },
  { label: "Eigenkapital je Aktie", value: perShare((y) => y.equity) },
  { label: "EBIT-Marge", value: (y) => (y.ebit === null || !y.revenue ? null : y.ebit / y.revenue), asPercent: true },
  {
    label: "Eigenkapitalrendite",
    value: (y) => (y.equity === null || y.equity <= 0 || y.epsDiluted === null || !y.shares ? null : (y.epsDiluted * y.shares) / y.equity),
    asPercent: true,
  },
  { label: "Nettoschulden zum EBITDA", value: (y) => (y.netDebt === null || !y.ebitda || y.ebitda <= 0 ? null : y.netDebt / y.ebitda) },
  { label: "Aktien in Mio.", value: (y) => (y.shares === null ? null : y.shares / 1e6) },
];

/** Zehn Jahre reichen für jedes Urteil; so weit rechnet auch der Vorschlag zurück. */
const YEARS = 10;
/** Neben der Bewertung ist Platz für so viele Spalten; die Linie zeigt alle zehn Jahre. */
const COMPACT_YEARS = 5;

function Cells({ series, years }: { series: Series; years: readonly FundamentalsYear[] }) {
  return years.map((y) => {
    const value = series.value(y);
    return (
      <td key={y.fiscalYear} className={`num${value !== null && value < 0 ? " negative" : ""}`}>
        {series.asPercent ? percent(value) : amount(value, value !== null && Math.abs(value) >= 1000 ? 0 : 2)}
      </td>
    );
  });
}

const Heads = ({ years }: { years: readonly FundamentalsYear[] }) =>
  years.map((y) => (
    <th className="num" key={y.fiscalYear}>
      {y.fiscalYear}
    </th>
  ));

export function YearsTable({ fundamentals, currency }: { fundamentals: readonly FundamentalsYear[]; currency: string }) {
  const years = fundamentals.slice(-YEARS);
  return (
    <details className="card more-table">
      <summary>
        Zehn Geschäftsjahre als Tabelle <span className="meta">Beträge in {currency}</span>
      </summary>
      {years.length === 0 ? (
        <p className="empty">Keine Abschlüsse gespeichert.</p>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Kennzahl</th>
                <Heads years={years} />
              </tr>
            </thead>
            <tbody>
              {SERIES.map((series) => (
                <tr key={series.label}>
                  <td>{series.label}</td>
                  <Cells series={series} years={years} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}

/** Die letzten fünf Jahre je Kennzahl mit einer Linie über zehn; ohne Abschlüsse sagt die Karte das. */
export function YearsCompact({ fundamentals, currency }: { fundamentals: readonly FundamentalsYear[]; currency: string }) {
  const years = fundamentals.slice(-YEARS);
  const shown = years.slice(-COMPACT_YEARS);
  return (
    <section className="card">
      <div className="card-head">
        <h2>Zahlen je Geschäftsjahr</h2>
        <span className="meta">in {currency}</span>
      </div>
      {years.length === 0 ? (
        <p className="empty">Keine Abschlüsse gespeichert.</p>
      ) : (
        <div className="scroll">
          <table className="years-compact">
            <thead>
              <tr>
                <th>Kennzahl</th>
                <th>
                  {years[0]!.fiscalYear}–{years.at(-1)!.fiscalYear}
                </th>
                <Heads years={shown} />
              </tr>
            </thead>
            <tbody>
              {SERIES.map((series) => {
                const path = sparkline(years.map(series.value), 64, 20);
                return (
                  <tr key={series.label}>
                    <td>{series.label}</td>
                    <td>
                      {path && (
                        <svg className="spark" viewBox="0 0 64 20" aria-hidden="true">
                          <path d={path} />
                        </svg>
                      )}
                    </td>
                    <Cells series={series} years={shown} />
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
