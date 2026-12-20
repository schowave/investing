// Bausteine der Aktienseite aus Kursen, Dividenden und Abschlüssen: Kennzahlen und Kursverlauf im Überblick, Dividenden und
// Abschlüsse als Diagramme im Reiter „Zahlen“. Die Bewertung selbst steht in page.tsx.

import Link from "next/link";
import type { ReactNode } from "react";
import type { Database, Stock } from "../../../data/db.ts";
import { trailingDividends } from "../../../strategies/dividendenrendite/index.ts";
import { isoDate, percent } from "../../format.ts";
import { LinkPending } from "../../linkPending.tsx";
import {
  dividendCurrency,
  dividendGrowth,
  dividendsByYear,
  fundamentalSeries,
  PERIODS,
  type periodOf,
  periodStats,
  preferLog,
  priceSeries,
  recentYears,
  sinceYears,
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
  const divCurrency = dividendCurrency(payments, stock.priceCurrency) ?? stock.priceCurrency;
  const divYears = dividendsByYear(payments, divCurrency, day);
  const fundamentals = db.fundamentals(stock.id);
  return {
    points,
    divYears,
    divCurrency,
    // Die Rendite nur, wenn Dividende und Kurs dieselbe Währung haben.
    trailing: divCurrency === stock.priceCurrency ? trailingDividends(payments, divCurrency, day) : 0,
    price: points.at(-1)?.price ?? null,
    fundamentals,
    sameCurrency: stock.reportingCurrency === stock.priceCurrency,
  };
}
type Market = ReturnType<typeof marketData>;

/**
 * Kursverlauf mit Rendite pro Jahr und größtem Rückgang. `reference` ist ein Kurs mit Bedeutung für die Strategie (Rückflussrendite:
 * die innere Rendite erreicht die Hürde), schon in der Währung der Notiz; `link` baut die Adresse mit anderem Zeitraum oder anderer Kurve.
 */
export function PriceSection(props: {
  stock: Stock;
  market: Market;
  period: ReturnType<typeof periodOf>;
  curve: Curve;
  link: (extra: Record<string, string>) => string;
  /** Kurs der Linie, Beschriftung („… bei“) und Satz unter dem Diagramm. */
  reference: { value: number; label: string; note: string } | null;
}) {
  const { stock, market, period, curve, link } = props;
  const reference = props.reference?.value ?? null;
  const shown = sinceYears(market.points, period.years);
  const stats = periodStats(shown);
  const spanYears = shown.length > 1 ? yearsBetween(shown[0]!.date, shown.at(-1)!.date) : 0;
  const log = curve === "kurs" && preferLog([...shown.map((p) => p.price), ...(reference === null ? [] : [reference])], spanYears);
  const indexed = (values: number[]) => values.map((v) => (v / values[0]!) * 100);
  const lines =
    curve === "kurs"
      ? [{ label: "Kurs", color: "var(--data)", values: shown.map((p) => p.price) }]
      : [
          { label: "mit Dividenden", color: "var(--data)", values: indexed(shown.map((p) => p.total)) },
          { label: "nur Kurs", color: "var(--muted)", values: indexed(shown.map((p) => p.price)), dashed: true },
        ];

  return (
    <section className="card">
      <div className="card-head">
        <h2>Kursverlauf</h2>
        <div className="segmented-group">
          <nav className="segmented" aria-label="Kurve">
            {CURVES.map((c) => (
              <Link key={c.key} href={link({ kurve: c.key })} aria-current={c.key === curve ? "page" : undefined} scroll={false}>
                {c.label}
                <LinkPending />
              </Link>
            ))}
          </nav>
          <nav className="segmented" aria-label="Zeitraum">
            {PERIODS.map((p) => (
              <Link key={p.key} href={link({ zeitraum: p.key })} aria-current={p.key === period.key ? "page" : undefined} scroll={false}>
                {p.label}
                <LinkPending />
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
          reference={curve === "kurs" && props.reference ? { value: props.reference.value, label: props.reference.label } : undefined}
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
              <dd className={stats.priceReturn !== null && stats.priceReturn < 0 ? "negative" : undefined}>{percent(stats.priceReturn)}</dd>
            </div>
            <div>
              <dt>Mit Dividenden</dt>
              <dd className={stats.totalReturn !== null && stats.totalReturn < 0 ? "negative" : undefined}>{percent(stats.totalReturn)}</dd>
            </div>
            <div>
              <dt>Pro Jahr mit Dividenden</dt>
              <dd className={stats.totalPerYear !== null && stats.totalPerYear < 0 ? "negative" : undefined}>
                {percent(stats.totalPerYear)}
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
          {curve === "kurs" && props.reference ? ` ${props.reference.note}` : ""}
          {log ? " Logarithmische Achse: gleiche Abstände sind gleiche prozentuale Änderungen." : ""}
          {curve === "vergleich" ? " Beide Linien starten bei 100; „mit Dividenden“ legt jede Ausschüttung wieder an." : ""}
        </p>
      </div>
    </section>
  );
}

/** Dividende im Überblick: Zahlungen je Jahr und was die Strategie an ihr misst (Rendite heute, Wachstum, Verlässlichkeit). */
export function DividendSection(props: { stock: Stock; market: Market }) {
  const { stock, market } = props;
  const { price, trailing, divYears, divCurrency } = market;
  const foreign = divCurrency !== stock.priceCurrency;
  const growth5 = dividendGrowth(divYears, 5);
  const growth10 = dividendGrowth(divYears, 10);
  const streak = yearsWithoutCut(divYears);
  const shown = divYears.slice(-15);
  return (
    <section className="card">
      <div className="card-head">
        <h2>Dividende</h2>
        <span className="meta">je Jahr in {divCurrency}</span>
      </div>
      <div className="card-body">
        {shown.length > 0 ? (
          <BarChart
            labels={shown.map((d) => d.year)}
            values={shown.map((d) => d.sum)}
            partial={shown.map((d) => d.partial)}
            unit="amount"
            height={170}
            label={`Dividende je Jahr ${stock.name}`}
          />
        ) : (
          <p className="meta">Keine Dividenden gespeichert.</p>
        )}
        <dl className="stat-line">
          <div>
            <dt>Rendite, 12 Monate</dt>
            <dd title={foreign ? `Dividende in ${divCurrency}, Kurs in ${stock.priceCurrency}` : undefined}>
              {price && trailing > 0 ? percent(trailing / price) : "–"}
            </dd>
          </div>
          <div>
            <dt>Wachstum 5 J.</dt>
            <dd className={growth5 !== null && growth5 < 0 ? "negative" : undefined}>{percent(growth5)}</dd>
          </div>
          <div>
            <dt>Wachstum 10 J.</dt>
            <dd className={growth10 !== null && growth10 < 0 ? "negative" : undefined}>{percent(growth10)}</dd>
          </div>
          <div>
            <dt>Ohne Kürzung</dt>
            <dd>{shown.length === 0 ? "–" : `${streak} ${streak === 1 ? "Jahr" : "Jahre"}`}</dd>
          </div>
        </dl>
      </div>
    </section>
  );
}

/** Dividenden, Bewertung zum Jahresende und Abschlüsse als Diagramme; `table` ist die Tabelle der Geschäftsjahre zum Aufklappen. */
export function NumbersSection(props: { stock: Stock; market: Market; table: ReactNode }) {
  const { stock, market, table } = props;
  const { divYears, fundamentals, points, sameCurrency } = market;
  // Dividendenrendite je Jahr nur, wenn Dividende und Kurs dieselbe Währung haben.
  const multiples = yearMultiples(fundamentals, points, market.divCurrency === stock.priceCurrency ? divYears : [], sameCurrency).slice(
    -FUNDAMENTAL_YEARS,
  );
  const series = fundamentalSeries(fundamentals);
  const shownDiv = divYears.slice(-25);
  const rightCharts = [multiples.some((m) => m.pe !== null), multiples.some((m) => m.dividendYield !== null)].filter(Boolean).length;
  // Neben zwei Diagrammen rechts so hoch wie diese, damit die Karten gemeinsam enden.
  const divHeight = rightCharts === 2 ? 356 : 220;
  return (
    <>
      {rightCharts === 0 ? (
        <section className="card">
          <div className="card-head">
            <h2>Dividende je Jahr</h2>
            <span className="meta">in {market.divCurrency}, nach Ex-Tag</span>
          </div>
          <div className="card-body">
            {shownDiv.length > 0 ? (
              <BarChart
                labels={shownDiv.map((d) => d.year)}
                values={shownDiv.map((d) => d.sum)}
                partial={shownDiv.map((d) => d.partial)}
                unit="amount"
                height={divHeight}
                label={`Dividende je Jahr ${stock.name}`}
              />
            ) : (
              <p className="meta">Keine Dividenden gespeichert.</p>
            )}
            <p className="meta chart-note">
              Das laufende Jahr ist heller, weil noch Zahlungen fehlen können.
              {rightCharts === 0 &&
                ` KGV und Dividendenrendite je Jahr fehlen: ${multiples.length === 0 ? "dafür fehlen Kurse oder Abschlüsse" : "Kurs, Dividende und Abschlüsse stehen in verschiedenen Währungen"}.`}
            </p>
          </div>
        </section>
      ) : (
        <div className="halves">
          <section className="card">
            <div className="card-head">
              <h2>Dividende je Jahr</h2>
              <span className="meta">in {market.divCurrency}, nach Ex-Tag</span>
            </div>
            <div className="card-body">
              {shownDiv.length > 0 ? (
                <BarChart
                  labels={shownDiv.map((d) => d.year)}
                  values={shownDiv.map((d) => d.sum)}
                  partial={shownDiv.map((d) => d.partial)}
                  unit="amount"
                  height={divHeight}
                  label={`Dividende je Jahr ${stock.name}`}
                />
              ) : (
                <p className="meta">Keine Dividenden gespeichert.</p>
              )}
              <p className="meta chart-note">
                Das laufende Jahr ist heller, weil noch Zahlungen fehlen können.
                {rightCharts === 0 &&
                  ` KGV und Dividendenrendite je Jahr fehlen: ${multiples.length === 0 ? "dafür fehlen Kurse oder Abschlüsse" : "Kurs, Dividende und Abschlüsse stehen in verschiedenen Währungen"}.`}
              </p>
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
              {!sameCurrency && <p className="meta">Kein KGV: Kurs und Abschlüsse stehen in verschiedenen Währungen.</p>}
            </div>
          </section>
        </div>
      )}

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
