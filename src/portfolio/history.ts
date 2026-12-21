// Verlauf eines Portfolios (Spezifikation 6, Verlauf eines Portfolios): Wert, bereinigte Performance, Dividenden und Beitrag
// je Titel über die Zeit.
//
// Zwei Teile: Ab dem ersten Tagesstand (`portfolio_snapshots`, jede Nacht gespeichert) ist der Verlauf echt. Davor rechnet er
// zurück, was der Bestand des ersten Tagesstands mit den Monatskursen wert gewesen wäre (`real: false`, gestrichelt).
//
// Die Performance ist zeitgewichtet: Zwischen zwei Ständen zählt nur, was die Kurse und Dividenden aus dem Bestand des früheren
// Stands machten; Einzahlungen, Entnahmen und Änderungen des Bestands von Hand zählen nicht als Gewinn. Was die Wertänderung
// darüber hinaus erklärt, sind Zu- und Abflüsse.

/** So weit reicht der Verlauf zurück (Zeitraum „Max.“ höchstens); ältere Wechselkurse lädt der Abgleich nicht. */
export const HISTORY_FROM = "2006-01-01";

/** Ein Tagesstand: Gesamtwert, Stückzahlen vor und nach den Käufen des Tages, Kurse in Euro je Stück. */
export interface HistoryState {
  date: string;
  totalEur: number;
  /** Stückzahlen, mit denen der Wert gerechnet ist. */
  before: ReadonlyMap<string, number>;
  /** Stückzahlen nach den Käufen und Verkäufen des Tages (Musterportfolio); sonst dieselben wie `before`. */
  after: ReadonlyMap<string, number>;
  /** Kurs je Stück in Euro für die Titel, die der Stand bewertet hat. */
  priceEur: ReadonlyMap<string, number>;
}

/** Monatskurs in der Währung der Notiz; `adjusted` enthält wieder angelegte Dividenden (wie bei der Aktie). */
export interface MonthlyPrice {
  date: string;
  close: number;
  adjusted: number;
}

export interface HistoryInput {
  /** Tagesstände aufsteigend, der letzte ist der heutige. */
  states: readonly HistoryState[];
  /** Monatskurse je Titel, aufsteigend, für die Rückrechnung vor dem ersten Stand. */
  monthly: ReadonlyMap<string, readonly MonthlyPrice[]>;
  /** Einheiten der Notizwährung des Titels je Euro am Tag; `null` ohne Kurs. */
  fx: (stockId: string, date: string) => number | null;
  /** Dividenden je Stück in Euro, nach Ex-Tag aufsteigend. */
  dividends: ReadonlyMap<string, readonly { date: string; eur: number }[]>;
  /** Frühester Tag der Rückrechnung. */
  from: string;
}

export interface HistoryPoint {
  date: string;
  valueEur: number;
  /** Performance-Index (beginnt bei 100). */
  index: number;
  /** Echter Tagesstand; sonst zurückgerechnet. */
  real: boolean;
  /** Dividenden in Euro seit Beginn, aufsummiert. */
  dividendsEur: number;
  /** Gewinn oder Verlust in Euro je Titel seit Beginn (Kurs und Dividenden), aufsummiert. */
  gains: ReadonlyMap<string, number>;
}

/** Letzter Eintrag bis `date` (binäre Suche); `null`, wenn alle später liegen. */
function atOrBefore<T extends { date: string }>(series: readonly T[], date: string): T | null {
  let low = 0;
  let high = series.length - 1;
  let best: T | null = null;
  while (low <= high) {
    const mid = (low + high) >> 1;
    if (series[mid]!.date <= date) {
      best = series[mid]!;
      low = mid + 1;
    } else high = mid - 1;
  }
  return best;
}

function dividendsBetween(input: HistoryInput, stockId: string, after: string, until: string): number {
  return (input.dividends.get(stockId) ?? []).filter((d) => d.date > after && d.date <= until).reduce((sum, d) => sum + d.eur, 0);
}

function addGains(base: ReadonlyMap<string, number>, delta: ReadonlyMap<string, number>): Map<string, number> {
  const sum = new Map(base);
  for (const [id, value] of delta) sum.set(id, (sum.get(id) ?? 0) + value);
  return sum;
}

/**
 * Rückrechnung: Monatsenden vor dem ersten Stand mit dessen Bestand. Der Kurs je Stück in Euro folgt dem Monatskurs relativ zum
 * Kurs des ersten Stands (das gleicht Notizwährung, Pence und Splits aus); vor dem ersten Monatskurs eines Titels bleibt er
 * stehen. Der Rest (Bargeld, sonstige Anlagen) bleibt gleich.
 */
function reconstruct(
  input: HistoryInput,
  first: HistoryState,
): { date: string; valueEur: number; totalEur: number; gains: Map<string, number>; dividendsEur: number }[] {
  const held = [...first.before].filter(([id, shares]) => shares > 0 && first.priceEur.has(id));
  const rest = first.totalEur - held.reduce((sum, [id, shares]) => sum + shares * first.priceEur.get(id)!, 0);
  const anchor = new Map(
    held.map(([id]) => [id, { price: atOrBefore(input.monthly.get(id) ?? [], first.date), fx: input.fx(id, first.date) }]),
  );
  const months = [
    ...new Set(
      held.flatMap(([id]) =>
        (input.monthly.get(id) ?? [])
          .filter((m) => m.date >= input.from && m.date.slice(0, 7) < first.date.slice(0, 7))
          .map((m) => m.date.slice(0, 7)),
      ),
    ),
  ].sort();
  const priceAt = (id: string, date: string, kind: "close" | "adjusted"): number => {
    const own = first.priceEur.get(id)!;
    const base = anchor.get(id)!;
    const series = input.monthly.get(id) ?? [];
    // Vor dem ersten Monatskurs gilt der erste, samt Wechselkurs von damals: der Titel steht in Euro still.
    const then = atOrBefore(series, date) ?? series[0];
    const fxThen = input.fx(id, atOrBefore(series, date) ? date : (series[0]?.date ?? date));
    if (!base.price || !then || !base.fx || !fxThen) return own;
    return own * (then[kind] / base.price[kind]) * (base.fx / fxThen);
  };
  // Monatsende als Tag des Punkts; der erste Stand selbst ist der Endpunkt.
  const dates = months.map(
    (month) =>
      `${month}-${String(new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).getUTCDate()).padStart(2, "0")}`,
  );
  return dates.map((date) => {
    let valueEur = rest;
    let totalEur = rest;
    const gains = new Map<string, number>();
    let dividendsEur = 0;
    for (const [id, shares] of held) {
      valueEur += shares * priceAt(id, date, "close");
      const total = shares * priceAt(id, date, "adjusted");
      totalEur += total;
      // Gewinn bis zum ersten Stand, mit Dividenden: negativ aufgetragen, damit die Summe am ersten Stand null ist.
      gains.set(id, total - shares * first.priceEur.get(id)!);
      dividendsEur -= shares * dividendsBetween(input, id, date, first.date);
    }
    return { date, valueEur, totalEur, gains, dividendsEur };
  });
}

/** Verlauf aus Tagesständen und Rückrechnung; leer ohne Stand. */
export function portfolioHistory(input: HistoryInput): HistoryPoint[] {
  const states = input.states;
  const first = states[0];
  if (!first) return [];
  const before = reconstruct(input, first);
  const points: HistoryPoint[] = [];
  // Rückgerechnete Punkte: Index aus dem Wert mit Dividenden, Gewinne und Dividenden relativ zum ersten Stand; am Ende wird alles
  // so verschoben, dass der erste Punkt bei 100 und null beginnt.
  for (const p of before) {
    points.push({ date: p.date, valueEur: p.valueEur, index: p.totalEur, real: false, dividendsEur: p.dividendsEur, gains: p.gains });
  }
  const startTotal = before[0]?.totalEur ?? first.totalEur;
  const indexAtFirst = first.totalEur;
  const offsetGains = before[0]?.gains ?? new Map<string, number>();
  const offsetDividends = before[0]?.dividendsEur ?? 0;
  for (const p of points) {
    p.index = startTotal > 0 ? (p.index / startTotal) * 100 : 100;
    p.gains = addGains(p.gains, new Map([...offsetGains].map(([id, v]) => [id, -v])));
    p.dividendsEur -= offsetDividends;
  }
  let index = startTotal > 0 ? (indexAtFirst / startTotal) * 100 : 100;
  let gains = addGains(new Map(), new Map([...offsetGains].map(([id, v]) => [id, -v])));
  let dividendsEur = -offsetDividends;
  points.push({ date: first.date, valueEur: first.totalEur, index, real: true, dividendsEur, gains });

  for (let k = 1; k < states.length; k++) {
    const prev = states[k - 1]!;
    const next = states[k]!;
    const held = [...prev.after].filter(([, shares]) => shares > 0);
    // Wert des früheren Bestands zu früheren Kursen; was am Gesamtwert fehlt, ist Bargeld und Sonstiges.
    const priceThen = (id: string) => prev.priceEur.get(id) ?? next.priceEur.get(id) ?? null;
    const priceNow = (id: string) => next.priceEur.get(id) ?? prev.priceEur.get(id) ?? null;
    const valued = held.filter(([id]) => priceThen(id) !== null);
    const rest = prev.totalEur - valued.reduce((sum, [id, shares]) => sum + shares * priceThen(id)!, 0);
    const delta = new Map<string, number>();
    let end = rest;
    let paid = 0;
    for (const [id, shares] of valued) {
      const dividend = shares * dividendsBetween(input, id, prev.date, next.date);
      paid += dividend;
      end += shares * priceNow(id)! + dividend;
      delta.set(id, shares * (priceNow(id)! - priceThen(id)!) + dividend);
    }
    if (prev.totalEur > 0) index *= end / prev.totalEur;
    gains = addGains(gains, delta);
    dividendsEur += paid;
    points.push({ date: next.date, valueEur: next.totalEur, index, real: true, dividendsEur, gains });
  }
  return points;
}

export interface PeriodSummary {
  from: string;
  to: string;
  startEur: number;
  endEur: number;
  /** Wertänderung einschließlich Zu- und Abflüssen. */
  changeEur: number;
  /** Gewinn oder Verlust aus Kursen und Dividenden. */
  gainEur: number;
  /**
   * Zu- und Abflüsse: Wertänderung, die kein Gewinn ist (Einzahlungen, Entnahmen, Änderungen von Hand). Nur im echten Teil; in der
   * Rückrechnung bleibt der Bestand gleich und die Dividenden gelten als ausgezahlt.
   */
  flowsEur: number;
  /** Zeitgewichtete Rendite im Zeitraum. */
  performance: number;
  /** Pro Jahr, ab einem Jahr Länge; sonst `null`. */
  perYear: number | null;
  dividendsEur: number;
  /** Größter Rückgang des Performance-Index im Zeitraum (negativ oder null). */
  maxDrawdown: number;
  /** Erster echter Tagesstand im Zeitraum; davor ist zurückgerechnet. `null`, wenn alles zurückgerechnet ist. */
  realFrom: string | null;
  /** Gewinn oder Verlust je Titel im Zeitraum, größter Betrag zuerst. */
  contributions: { id: string; gainEur: number }[];
}

const DAY = 86_400_000;

/** Kennzahlen ab `from` (erster Punkt an oder nach dem Tag) bis zum letzten Punkt; `null` mit weniger als zwei Punkten. */
export function summarize(points: readonly HistoryPoint[], from: string | null): PeriodSummary | null {
  const startIndex = from === null ? 0 : points.findIndex((p) => p.date >= from);
  if (startIndex < 0 || points.length - startIndex < 2) return null;
  const start = points[startIndex]!;
  const end = points.at(-1)!;
  const shown = points.slice(startIndex);
  const gains = new Map<string, number>();
  for (const [id, value] of end.gains) gains.set(id, value - (start.gains.get(id) ?? 0));
  for (const [id, value] of start.gains) if (!end.gains.has(id)) gains.set(id, -value);
  const gainEur = [...gains.values()].reduce((sum, v) => sum + v, 0);
  const total = (p: HistoryPoint) => [...p.gains.values()].reduce((sum, v) => sum + v, 0);
  const realStart = shown.find((p) => p.real);
  const flowsEur = realStart ? end.valueEur - realStart.valueEur - (total(end) - total(realStart)) : 0;
  const performance = end.index / start.index - 1;
  const years = (Date.parse(end.date) - Date.parse(start.date)) / (365.25 * DAY);
  let peak = start.index;
  let maxDrawdown = 0;
  for (const p of shown) {
    peak = Math.max(peak, p.index);
    maxDrawdown = Math.min(maxDrawdown, p.index / peak - 1);
  }
  return {
    from: start.date,
    to: end.date,
    startEur: start.valueEur,
    endEur: end.valueEur,
    changeEur: end.valueEur - start.valueEur,
    gainEur,
    flowsEur,
    performance,
    perYear: years >= 1 ? (1 + performance) ** (1 / years) - 1 : null,
    dividendsEur: end.dividendsEur - start.dividendsEur,
    maxDrawdown,
    realFrom: realStart?.date ?? null,
    contributions: [...gains]
      .filter(([, v]) => Math.abs(v) >= 0.005)
      .map(([id, gainEur]) => ({ id, gainEur }))
      .sort((a, b) => Math.abs(b.gainEur) - Math.abs(a.gainEur)),
  };
}

/** Vergleichsindex auf die Tage der Punkte ab `from`, auf 100 am ersten Punkt normiert; `null` an Tagen ohne Kurs davor. */
export function benchmarkLine(
  points: readonly HistoryPoint[],
  from: string | null,
  benchmark: readonly { date: string; close: number }[],
): (number | null)[] {
  const shown = from === null ? points : points.filter((p) => p.date >= from);
  const base = shown[0] ? atOrBefore(benchmark, shown[0].date) : null;
  return shown.map((p) => {
    const close = atOrBefore(benchmark, p.date);
    return base && close ? (close.close / base.close) * 100 : null;
  });
}
