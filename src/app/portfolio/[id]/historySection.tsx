// Verlauf eines Portfolios (Spezifikation 6, Verlauf eines Portfolios): Wert oder Performance über einen Zeitraum, mit
// Vergleichsindex, Kennzahlen (Gewinn, Performance, Dividenden, Zu- und Abflüsse, größter Rückgang) und dem Beitrag je Titel.

import Link from "next/link";
import { benchmarkLine, type HistoryPoint, summarize } from "../../../portfolio/history.ts";
import { LineChart } from "../../aktie/charts.tsx";
import { amount, isoDate, percent } from "../../format.ts";
import { Help } from "../../help.tsx";
import { LinkPending } from "../../linkPending.tsx";
import { stockPath } from "../../origin.ts";

const HISTORY_PERIODS = [
  { key: "1m", label: "1 M.", months: 1 },
  { key: "6m", label: "6 M.", months: 6 },
  { key: "1j", label: "1 J.", months: 12 },
  { key: "3j", label: "3 J.", months: 36 },
  { key: "5j", label: "5 J.", months: 60 },
  { key: "max", label: "Max.", months: null },
] as const;

const CURVES = [
  { key: "wert", label: "Wert" },
  { key: "performance", label: "Performance" },
] as const;

export function historyPeriod(raw: string | undefined) {
  return HISTORY_PERIODS.find((p) => p.key === raw) ?? HISTORY_PERIODS[2];
}

export function historyCurve(raw: string | undefined): (typeof CURVES)[number]["key"] {
  return CURVES.find((c) => c.key === raw)?.key ?? "wert";
}

/** Erster Tag des Zeitraums, gerechnet vom letzten Punkt zurück; `null` bei „Max.“. */
function periodStart(last: string, months: number | null): string | null {
  if (months === null) return null;
  const d = new Date(`${last}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.toISOString().slice(0, 10);
}

const euro = (value: number) => `${amount(value, 0)} €`;
const signed = (value: number, format: (v: number) => string) => `${value > 0 ? "+" : value < 0 ? "−" : ""}${format(Math.abs(value))}`;
const tone = (value: number | null) => (value !== null && value < 0 ? "negative" : undefined);

export function HistorySection(props: {
  points: readonly HistoryPoint[];
  benchmark: { symbol: string; points: readonly { date: string; close: number }[] };
  period: ReturnType<typeof historyPeriod>;
  curve: ReturnType<typeof historyCurve>;
  link: (extra: Record<string, string>) => string;
  /** Adresse der Portfolio-Seite, für den Rücksprung von einer Aktie. */
  here: string;
  name: (id: string) => string;
  /** Einstand je Titel mit Wert heute, für Gewinn und Verlust seit dem Kauf. */
  sinceBuy: ReadonlyMap<string, { costEur: number; valueEur: number }>;
  /** Anteil von Bargeld und sonstigen Anlagen heute; der Vergleichsindex ist dagegen voll in Aktien. */
  notInStocks: number;
}) {
  const { points, benchmark, period, curve, link, here, name, sinceBuy, notInStocks } = props;
  const last = points.at(-1);
  const from = last ? periodStart(last.date, period.months) : null;
  const summary = summarize(points, from);
  const shown = summary ? points.filter((p) => p.date >= summary.from) : [];
  const bench = summary && benchmark.points.length > 0 ? benchmarkLine(points, summary.from, benchmark.points) : [];
  const benchEnd = bench.at(-1);
  const benchStart = bench[0];
  const benchPerformance = benchEnd != null && benchStart != null ? benchEnd / benchStart - 1 : null;
  const startIndex = shown[0]?.index ?? 100;
  // Gestrichelt bis zum ersten echten Tagesstand, durchgezogen ab dort; beide teilen sich den Punkt dazwischen.
  const firstReal = shown.findIndex((p) => p.real);
  const value = (p: HistoryPoint) => (curve === "wert" ? p.valueEur : (p.index / startIndex) * 100);
  const series = [
    {
      label: curve === "wert" ? "Wert" : "Portfolio",
      color: "var(--data)",
      values: shown.map((p, i) => (firstReal >= 0 && i >= firstReal ? value(p) : Number.NaN)),
    },
    ...(firstReal !== 0
      ? [
          {
            label: "zurückgerechnet",
            color: "var(--data)",
            values: shown.map((p, i) => (firstReal < 0 || i <= firstReal ? value(p) : Number.NaN)),
            dashed: true,
          },
        ]
      : []),
    ...(curve === "performance" && bench.some((v) => v !== null)
      ? [{ label: "Vergleichsindex", color: "var(--muted)", values: bench.map((v) => v ?? Number.NaN), dashed: true }]
      : []),
  ];
  const costKnown = [...sinceBuy.values()];
  const costTotal = costKnown.reduce((sum, c) => sum + c.costEur, 0);
  const sinceBuyTotal = costKnown.reduce((sum, c) => sum + c.valueEur - c.costEur, 0);
  const contributions = summary?.contributions ?? [];
  const contributionIds = new Set(contributions.map((c) => c.id));
  const extraSinceBuy = [...sinceBuy.keys()].filter((id) => !contributionIds.has(id));
  const jumped = [...new Set((summary?.jumps ?? []).map((j) => name(j.id)))];

  return (
    <section className="card" id="verlauf">
      <div className="card-head">
        <div className="title-line">
          <h2>Verlauf</h2>
          <Help label="Wie rechnet der Verlauf?">
            <p>
              Ab dem ersten Tagesstand zeigt die Kurve, was das Portfolio jede Nacht wert war. Davor ist sie gestrichelt: so viel wäre der
              Bestand dieses Tages mit den Monatskursen damals wert gewesen; Käufe und Verkäufe davor kennt die Anwendung nicht.
            </p>
            <p>
              Die Performance ist zeitgewichtet: Zwischen zwei Tagesständen zählt nur, was Kurse und Dividenden aus dem Bestand machten.
              Einzahlungen, Entnahmen und Änderungen von Hand stehen getrennt unter „Zu- und Abflüsse“. Der Vergleichsindex ist der Fonds{" "}
              {benchmark.symbol} (MSCI ACWI IMI, thesaurierend, in Euro), auf den Beginn des Zeitraums gesetzt.
            </p>
            <p>
              Dividenden zählen brutto am Ex-Tag, ohne Quellensteuer. Splits rechnet der Verlauf in heutige Aktien um. Springt ein Kurs
              trotzdem über das 2,5-Fache oder unter das 0,4-Fache, gilt das als Datenfehler: Kehrt er binnen einer Woche zurück, gilt
              dazwischen der Kurs davor, sonst zählt der Sprung nicht als Gewinn.
            </p>
          </Help>
        </div>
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
            {HISTORY_PERIODS.map((p) => (
              <Link key={p.key} href={link({ zeitraum: p.key })} aria-current={p.key === period.key ? "page" : undefined} scroll={false}>
                {p.label}
                <LinkPending />
              </Link>
            ))}
          </nav>
        </div>
      </div>
      <div className="card-body">
        {!summary ? (
          <p className="meta">Noch kein Verlauf; ab dem zweiten Tagesstand steht hier die Kurve.</p>
        ) : (
          <>
            <LineChart
              key={`${period.key}-${curve}`}
              dates={shown.map((p) => p.date)}
              series={series}
              unit={curve === "wert" ? "euro" : "index"}
              baseline={curve === "performance" ? 100 : undefined}
              timeScale
              label={curve === "wert" ? "Wert des Portfolios" : "Performance des Portfolios und des Vergleichsindex"}
            />
            <dl className="stat-line">
              <div>
                <dt>Zeitraum</dt>
                <dd>
                  {isoDate(summary.from)} bis {isoDate(summary.to)}
                </dd>
              </div>
              <div>
                <dt>Gewinn/Verlust</dt>
                <dd className={tone(summary.gainEur)}>{signed(summary.gainEur, euro)}</dd>
              </div>
              <div>
                <dt>Performance</dt>
                <dd className={tone(summary.performance)}>{signed(summary.performance, (v) => percent(v))}</dd>
              </div>
              {summary.perYear !== null && (
                <div>
                  <dt>Pro Jahr</dt>
                  <dd className={tone(summary.perYear)}>{signed(summary.perYear, (v) => percent(v))}</dd>
                </div>
              )}
              {benchPerformance !== null && (
                <div>
                  <dt>Vergleichsindex</dt>
                  <dd className={tone(benchPerformance)}>{signed(benchPerformance, (v) => percent(v))}</dd>
                </div>
              )}
              <div>
                <dt>Dividenden</dt>
                <dd>{euro(summary.dividendsEur)}</dd>
              </div>
              {summary.realFrom !== null && (
                <div>
                  <dt>Zu- und Abflüsse</dt>
                  <dd>{Math.abs(summary.flowsEur) < 0.5 ? "keine" : signed(summary.flowsEur, euro)}</dd>
                </div>
              )}
              <div>
                <dt>Größter Rückgang</dt>
                <dd className={tone(summary.maxDrawdown)}>{signed(summary.maxDrawdown, (v) => percent(v))}</dd>
              </div>
              {costKnown.length > 0 && (
                <div>
                  <dt>Seit Kauf</dt>
                  <dd className={tone(sinceBuyTotal)}>
                    {signed(sinceBuyTotal, euro)} ({signed(costTotal > 0 ? sinceBuyTotal / costTotal : 0, (v) => percent(v))})
                  </dd>
                </div>
              )}
            </dl>
            {benchPerformance !== null && notInStocks >= 0.1 && (
              <p className="meta">Heute {percent(notInStocks, 0)} bar oder in sonstigen Anlagen; der Vergleichsindex ist voll in Aktien.</p>
            )}
            {jumped.length > 0 && (
              <p className="meta">
                Kurssprung nicht als Gewinn gezählt (Datenfehler):{" "}
                {jumped.length > 3 ? `${jumped.slice(0, 3).join(", ")} und ${jumped.length - 3} weitere` : jumped.join(", ")}.
              </p>
            )}
            {summary.realFrom !== summary.from && (
              <p className="meta">
                {summary.realFrom
                  ? `Bis ${isoDate(summary.realFrom)} zurückgerechnet (Bestand dieses Tages).`
                  : "Ganz zurückgerechnet (Bestand des ersten Tagesstands)."}
              </p>
            )}
          </>
        )}
      </div>
      {(contributions.length > 0 || extraSinceBuy.length > 0) && (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Aktie</th>
                <th className="num">Im Zeitraum</th>
                <th className="num">Seit Kauf</th>
              </tr>
            </thead>
            <tbody>
              {[...contributions, ...extraSinceBuy.map((id) => ({ id, gainEur: null }))].map(({ id, gainEur }) => {
                const buy = sinceBuy.get(id);
                const sinceBuyEur = buy ? buy.valueEur - buy.costEur : null;
                return (
                  <tr key={id}>
                    <td>
                      <div className="stock-cell">
                        <Link className="name" href={stockPath(id, here)}>
                          {name(id)}
                        </Link>
                        <small>{id}</small>
                      </div>
                    </td>
                    <td className={`num ${tone(gainEur) ?? ""}`}>{gainEur === null ? "–" : signed(gainEur, euro)}</td>
                    <td className={`num ${tone(sinceBuyEur) ?? ""}`}>
                      {buy && sinceBuyEur !== null ? (
                        <>
                          {signed(sinceBuyEur, euro)}
                          <small>{buy.costEur > 0 ? signed(sinceBuyEur / buy.costEur, (v) => percent(v)) : ""}</small>
                        </>
                      ) : (
                        <span className="meta">–</span>
                      )}
                    </td>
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
