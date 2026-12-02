// Bausteine der Aktienseite aus Kursen, Dividenden und Abschlüssen: Kennzahlen und Kursverlauf im Überblick, Dividenden und
// Abschlüsse als Diagramme im Reiter „Zahlen“. Die Bewertung selbst steht in page.tsx.

import Link from "next/link";
import type { ReactNode } from "react";
import type { Database, Stock } from "../../../data/db.ts";
import { isoDate, percent } from "../../format.ts";
import {
  dividendGrowth,
  dividendsByYear,
  formatUnit,
  fundamentalSeries,
  PERIODS,
  type periodOf,
  periodStats,
  preferLog,
  priceSeries,
  recentYears,
  sinceYears,
  trailingDividends,
  trendText,
  withLatest,
  yearMultiples,
  yearsBetween,
  yearsWithoutCut,
} from "../analysis.ts";
import { BarChart, LineChart } from "../charts.tsx";

/** Jahre in den kleinen Diagrammen der Abschlüsse. */
const FUNDAMENTAL_YEARS = 15;

const CURVES = [
  { key: "kurs", label: "Kurs" },
  { key: "vergleich", label: "Kurs und Dividenden" },
] as const;
export type Curve = (typeof CURVES)[number]["key"];

/** Kurse, Dividenden und Abschlüsse einer Aktie, einmal geladen für Überblick und Zahlen. */
export function marketData(db: Database, stock: Stock, day: string) {
  const points = withLatest(priceSeries(db.monthlyPrices(stock.id), db.splits(stock.id), stock.priceDivisor), db.latestPrice(stock.id));
  const payments = db.dividends(stock.id) ?? [];
  const divYears = dividendsByYear(payments, stock.priceCurrency, day);
  const fundamentals = db.fundamentals(stock.id);
  return {
    points,
    divYears,
    trailing: trailingDividends(payments, stock.priceCurrency, day),
    price: points.at(-1)?.price ?? null,
    fundamentals,
    sameCurrency: stock.reportingCurrency === stock.priceCurrency,
  };
}
type Market = ReturnType<typeof marketData>;

function Figure(props: { label: string; value: string; sub?: string; tone?: "neg" }) {
  return (
    <div className="figure">
      <dt>{props.label}</dt>
      <dd className={props.tone === "neg" ? "negative" : undefined}>{props.value}</dd>
      {props.sub && <span className="sub">{props.sub}</span>}
    </div>
  );
}

/**
 * Kennzahlen und Kursverlauf. `reference` ist der Kurs, bei dem die innere Rendite die Hürde erreicht, schon in der Währung
 * der Notiz; `link` baut die Adresse mit anderem Zeitraum oder anderer Kurve.
 */
export function PriceSection(props: {
  stock: Stock;
  market: Market;
  period: ReturnType<typeof periodOf>;
  curve: Curve;
  link: (extra: Record<string, string>) => string;
  reference: number | null;
  /** Hürde der Rangliste, für die Beschriftung der Linie. */
  hurdle: number;
}) {
  const { stock, market, period, curve, link, reference, hurdle } = props;
  const shown = sinceYears(market.points, period.years);
  const stats = periodStats(shown);
  const spanYears = shown.length > 1 ? yearsBetween(shown[0]!.date, shown.at(-1)!.date) : 0;
  const log = curve === "kurs" && preferLog([...shown.map((p) => p.price), ...(reference === null ? [] : [reference])], spanYears);
  const { price, trailing, divYears, fundamentals, sameCurrency } = market;
  const growth5 = dividendGrowth(divYears, 5);
  const growth10 = dividendGrowth(divYears, 10);
  const streak = yearsWithoutCut(divYears);
  const lastEps = [...fundamentals].reverse().find((f) => f.epsDiluted !== null)?.epsDiluted ?? null;
  const pe = sameCurrency && price !== null && lastEps !== null && lastEps > 0 ? price / lastEps : null;
  const indexed = (values: number[]) => values.map((v) => (v / values[0]!) * 100);
  const lines =
    curve === "kurs"
      ? [{ label: "Kurs", color: "var(--data)", values: shown.map((p) => p.price) }]
      : [
          { label: "mit Dividenden", color: "var(--data)", values: indexed(shown.map((p) => p.total)) },
          { label: "nur Kurs", color: "var(--muted)", values: indexed(shown.map((p) => p.price)), dashed: true },
        ];

  return (
    <>
      <dl className="card figures">
        <Figure
          label={`Rendite pro Jahr, ${period.years === null ? "gesamt" : `${period.years} J.`}`}
          value={percent(stats?.totalPerYear ?? null)}
          sub={stats ? `mit Dividenden; nur Kurs ${percent(stats.priceReturn)} gesamt` : undefined}
          tone={stats?.totalPerYear != null && stats.totalPerYear < 0 ? "neg" : undefined}
        />
        <Figure
          label="Dividendenrendite"
          value={price && trailing > 0 ? percent(trailing / price) : "–"}
          sub={trailing > 0 ? `${formatUnit(trailing, "amount")} ${stock.priceCurrency} in 12 Monaten` : "keine Zahlung in 12 Monaten"}
        />
        <Figure
          label="Dividendenwachstum"
          value={growth5 === null ? "–" : `${percent(growth5)} p. a.`}
          sub={`über 5 Jahre${growth10 === null ? "" : `, 10 Jahre ${percent(growth10)}`}; ${streak} ${streak === 1 ? "Jahr" : "Jahre"} ohne Kürzung`}
        />
        <Figure
          label="KGV"
          value={pe === null ? "–" : formatUnit(pe, "times").replace("×", "")}
          sub={pe === null ? (sameCurrency ? "kein Gewinn" : "andere Berichtswährung") : "auf den letzten Jahresgewinn"}
        />
      </dl>

      <section className="card">
        <div className="card-head">
          <h2>Kursverlauf</h2>
          <div className="segmented-group">
            <nav className="segmented" aria-label="Kurve">
              {CURVES.map((c) => (
                <Link key={c.key} href={link({ kurve: c.key })} aria-current={c.key === curve ? "page" : undefined} scroll={false}>
                  {c.label}
                </Link>
              ))}
            </nav>
            <nav className="segmented" aria-label="Zeitraum">
              {PERIODS.map((p) => (
                <Link key={p.key} href={link({ zeitraum: p.key })} aria-current={p.key === period.key ? "page" : undefined} scroll={false}>
                  {p.label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
        <div className="card-body">
          <LineChart
            key={`${stock.id}-${period.key}-${curve}`}
            dates={shown.map((p) => p.date)}
            series={lines}
            unit={curve === "kurs" ? "amount" : "index"}
            log={log}
            baseline={curve === "vergleich" ? 100 : undefined}
            reference={
              curve === "kurs" && reference !== null ? { value: reference, label: `Rendite ${percent(hurdle)} (Hürde) bei` } : undefined
            }
            label={`Kursverlauf ${stock.name}`}
          />
          {stats && (
            <dl className="stat-line">
              <div>
                <dt>Zeitraum</dt>
                <dd>
                  {isoDate(stats.from)} bis {isoDate(stats.to)}
                </dd>
              </div>
              <div>
                <dt>Kurs</dt>
                <dd className={stats.priceReturn !== null && stats.priceReturn < 0 ? "negative" : undefined}>
                  {percent(stats.priceReturn)}
                </dd>
              </div>
              <div>
                <dt>Mit Dividenden</dt>
                <dd className={stats.totalReturn !== null && stats.totalReturn < 0 ? "negative" : undefined}>
                  {percent(stats.totalReturn)}
                </dd>
              </div>
              <div>
                <dt>Größter Rückgang</dt>
                <dd className="negative">{percent(stats.drawdown)}</dd>
              </div>
            </dl>
          )}
          <p className="meta chart-note">
            Monatsschlusskurse in {stock.priceCurrency}, um Splits bereinigt.
            {curve === "kurs" && reference !== null
              ? " Grün: der Kurs, bei dem die innere Rendite genau die Hürde der Rangliste erreicht; darunter liegt sie höher."
              : ""}
            {log ? " Logarithmische Achse: gleiche Abstände sind gleiche prozentuale Änderungen." : ""}
            {curve === "vergleich" ? " Beide Linien starten bei 100; „mit Dividenden“ legt jede Ausschüttung wieder an." : ""}
          </p>
        </div>
      </section>
    </>
  );
}

/** Dividenden, Bewertung zum Jahresende und Abschlüsse als Diagramme; `table` ist die Tabelle der Geschäftsjahre zum Aufklappen. */
export function NumbersSection(props: { stock: Stock; market: Market; table: ReactNode }) {
  const { stock, market, table } = props;
  const { divYears, fundamentals, points, sameCurrency } = market;
  const multiples = yearMultiples(fundamentals, points, divYears, sameCurrency).slice(-FUNDAMENTAL_YEARS);
  const series = fundamentalSeries(fundamentals);
  const shownDiv = divYears.slice(-25);
  return (
    <>
      <div className="halves">
        <section className="card">
          <div className="card-head">
            <h2>Dividende je Jahr</h2>
            <span className="meta">in {stock.priceCurrency}, nach Zahltag</span>
          </div>
          <div className="card-body">
            {shownDiv.length > 0 ? (
              <BarChart
                labels={shownDiv.map((d) => d.year)}
                values={shownDiv.map((d) => d.sum)}
                partial={shownDiv.map((d) => d.partial)}
                unit="amount"
                height={220}
                label={`Dividende je Jahr ${stock.name}`}
              />
            ) : (
              <p className="meta">Keine Dividenden gespeichert.</p>
            )}
            <p className="meta chart-note">Das laufende Jahr ist heller, weil noch Zahlungen fehlen können.</p>
          </div>
        </section>
        <section className="card">
          <div className="card-head">
            <h2>Bewertung zum Jahresende</h2>
            <span className="meta">Kurs am Jahresende zu Gewinn und Dividende</span>
          </div>
          <div className="card-body stack">
            {multiples.some((m) => m.pe !== null) && (
              <div>
                <h3 className="chart-title">KGV</h3>
                <BarChart
                  labels={multiples.map((m) => m.year)}
                  values={multiples.map((m) => m.pe)}
                  unit="times"
                  height={150}
                  label="KGV je Jahr"
                />
              </div>
            )}
            {multiples.some((m) => m.dividendYield !== null) && (
              <div>
                <h3 className="chart-title">Dividendenrendite</h3>
                <BarChart
                  labels={multiples.map((m) => m.year)}
                  values={multiples.map((m) => m.dividendYield)}
                  unit="percent"
                  height={150}
                  label="Dividendenrendite je Jahr"
                />
              </div>
            )}
            {multiples.length === 0 && <p className="meta">Dafür fehlen Kurse oder Abschlüsse.</p>}
            {!sameCurrency && <p className="meta">Kein KGV: Kurs und Abschlüsse stehen in verschiedenen Währungen.</p>}
          </div>
        </section>
      </div>

      <section className="card" style={{ marginTop: "var(--gap)" }}>
        <div className="card-head">
          <h2>Zahlen der Abschlüsse</h2>
          <span className="meta">
            je Geschäftsjahr in {stock.reportingCurrency}, letzte {FUNDAMENTAL_YEARS} Jahre · {fundamentals.length} Jahre gespeichert
            {fundamentals[0] ? ` seit ${fundamentals[0].fiscalYear}` : ""}
          </span>
        </div>
        {series.length === 0 ? (
          <p className="card-body meta">Keine Abschlüsse gespeichert.</p>
        ) : (
          <div className="small-multiples">
            {series.map((s) => {
              const values = recentYears(s.values, FUNDAMENTAL_YEARS);
              const trend = trendText(values, s.unit);
              return (
                <div key={s.key} className="multiple">
                  <h3 className="chart-title">{s.label}</h3>
                  <BarChart
                    labels={values.map((v) => v.year)}
                    values={values.map((v) => v.value)}
                    unit={s.unit}
                    height={150}
                    label={s.label}
                  />
                  <p className="meta chart-note">
                    {s.hint}
                    {trend ? ` · ${trend}` : ""}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>
      {table}
    </>
  );
}
