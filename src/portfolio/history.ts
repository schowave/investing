// Verlauf eines Portfolios (Spezifikation 6, Verlauf eines Portfolios): Wert, bereinigte Performance, Dividenden und Beitrag
// je Titel über die Zeit.
//
// Zwei Teile: Ab dem ersten Tagesstand (`portfolio_snapshots`, jede Nacht gespeichert) ist der Verlauf echt. Davor rechnet er
// zurück, was der Bestand des ersten Tagesstands mit den Monatskursen wert gewesen wäre (`real: false`, gestrichelt).
//
// Die Performance ist zeitgewichtet: Zwischen zwei Ständen zählt nur, was die Kurse und Dividenden aus dem Bestand des früheren
// Stands machten; Einzahlungen, Entnahmen und Änderungen des Bestands von Hand zählen nicht als Gewinn. Was die Wertänderung
// darüber hinaus erklärt, sind Zu- und Abflüsse.
//
// Splits: Ein Tagesstand trägt den letzten bekannten Kurs, oft den des Vortags; manche Kurse sind schon vor dem Split bereinigt,
// und die Bank zieht die Stückzahl manchmal Tage später nach. Stückzahl und Kurs eines Stands können so in verschiedenen
// Aktien gerechnet sein (24 Stück zum Kurs vor dem 8:1-Split). Deshalb rechnet der Verlauf vorab jeden Stand in heutige Aktien
// um (`inTodaysShares`), vom heutigen Stand rückwärts: Zwischen zwei Ständen gilt für den Kurs der Split in der Nähe (zwei
// Wochen), mit dem er sich am wenigsten bewegt, oder keiner; für die Stückzahl ein Split, wenn sie sich genau um sein
// Verhältnis ändert. Passen Stückzahl und Kurs eines Stands danach nicht zusammen, wird sein Wert angeglichen; das nur, wenn die
// Stückzahl sich irgendwann nachweislich um einen Split geändert hat (sonst wurde er nie nachgetragen). Springt der Kurs
// je Stück danach binnen einer Woche noch über das 2,5-Fache oder unter das 0,4-Fache (wie bei der Prüfung der Kurse,
// Spezifikation 4.1), ist es ein Datenfehler und zählt nicht als Gewinn; über längere Lücken kann ein solcher Sprung echt sein.

/** Ab diesem Faktor zwischen zwei Ständen gilt der Kurs eines Titels als falsch (wie `priceJumps`). */
const JUMP_FACTOR = 2.5;
/** Nur zwischen Ständen höchstens so viele Tage auseinander gilt ein Sprung als Datenfehler. */
const JUMP_MAX_DAYS = 7;
/** So weit um zwei Stände herum kann ein Split im Kurs ankommen. */
const SPLIT_WINDOW_DAYS = 14;
/** So genau muss eine Änderung der Stückzahl das Verhältnis eines Splits treffen, um als Split zu gelten. */
const SPLIT_SHARES_TOLERANCE = 0.02;
const DAY = 86_400_000;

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
  /** Dividenden je heutiger Aktie in Euro (so liefert sie die Datenquelle), nach Ex-Tag aufsteigend. */
  dividends: ReadonlyMap<string, readonly { date: string; eur: number }[]>;
  /** Splits je Titel (Verhältnis neue zu alten Aktien); fehlt ein Titel, hatte er keine. */
  splits?: ReadonlyMap<string, readonly { date: string; ratio: number }[]>;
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
  /** Titel, deren Kurs seit dem vorigen Stand unplausibel sprang; ihr Sprung zählt nicht als Gewinn. */
  jumps?: string[];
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

function validSplits(input: HistoryInput, stockId: string): { date: string; ratio: number }[] {
  return (input.splits?.get(stockId) ?? []).filter((s) => s.ratio > 0 && Number.isFinite(s.ratio) && s.ratio !== 1);
}

/** Produkt der Splits eines Titels nach `after` bis einschließlich `until`. */
function splitFactor(input: HistoryInput, stockId: string, after: string, until = "9999-12-31"): number {
  return validSplits(input, stockId)
    .filter((s) => s.date > after && s.date <= until)
    .reduce((factor, s) => factor * s.ratio, 1);
}

const shiftDays = (date: string, days: number) => new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);

/**
 * Splits, die zwischen zwei Ständen im Kurs oder in der Stückzahl ankommen können, und ihre Folgen; dazu 1. Ein Split kommt
 * höchstens verspätet an (Kurs vom Vortag, Bank zieht nach), nie vor seinem Tag: Steigt ein Kurs um das Verhältnis eines
 * Splits, ist das ein Fehler der Daten, kein Split.
 */
function splitCandidates(input: HistoryInput, stockId: string, from: string, to: string): number[] {
  const near = validSplits(input, stockId)
    .filter((s) => s.date > shiftDays(from, -SPLIT_WINDOW_DAYS) && s.date <= to)
    .sort((a, b) => a.date.localeCompare(b.date));
  const candidates = [1];
  for (let i = 0; i < near.length; i++) {
    let factor = 1;
    for (let j = i; j < near.length; j++) {
      factor *= near[j]!.ratio;
      candidates.push(factor);
    }
  }
  return candidates;
}

/** Der Kandidat, durch den geteilt `ratio` am nächsten an 1 liegt. */
const closest = (ratio: number, candidates: readonly number[]) =>
  ratio > 0 ? candidates.reduce((best, f) => (Math.abs(Math.log(ratio / f)) < Math.abs(Math.log(ratio / best)) ? f : best), 1) : 1;

/**
 * Rechnet Stückzahlen und Kurse jedes Stands in heutige Aktien um (siehe oben) und gleicht den Gesamtwert an, wo Stückzahl und
 * Kurs eines Titels in verschiedenen Aktien gerechnet waren. Der letzte Stand gilt als stimmig.
 */
function inTodaysShares(input: HistoryInput, states: readonly HistoryState[]): HistoryState[] {
  const sharesScale = states.map(() => new Map<string, number>());
  const priceScale = states.map(() => new Map<string, number>());
  const ids = new Set(states.flatMap((s) => [...s.priceEur.keys()]));
  for (const id of ids) {
    const priced = states.flatMap((s, k) => (s.priceEur.has(id) ? [k] : []));
    // Vom jüngsten Stand mit Kurs rückwärts; Splits nach ihm stecken in keinem der Werte.
    const last = priced.at(-1)!;
    let shares = splitFactor(input, id, states[last]!.date);
    let price = 1 / shares;
    sharesScale[last]!.set(id, shares);
    priceScale[last]!.set(id, price);
    let sharesSplit = false;
    for (let n = priced.length - 2; n >= 0; n--) {
      const [earlier, later] = [states[priced[n]!]!, states[priced[n + 1]!]!];
      const candidates = splitCandidates(input, id, earlier.date, later.date);
      price /= closest(earlier.priceEur.get(id)! / later.priceEur.get(id)!, candidates);
      const before = earlier.after.get(id) ?? earlier.before.get(id) ?? 0;
      const ratio = before > 0 ? (later.before.get(id) ?? 0) / before : 0;
      const split = closest(ratio, candidates);
      if (split !== 1 && Math.abs(ratio / split - 1) <= SPLIT_SHARES_TOLERANCE) {
        shares *= split;
        sharesSplit = true;
      }
      sharesScale[priced[n]!]!.set(id, shares);
      priceScale[priced[n]!]!.set(id, price);
    }
    // Hat sich die Stückzahl nie um einen Split geändert, folgt sie dem Kurs: Dann ist nur nicht nachgetragen, wer den Split
    // nie eingetragen hat, und die Werte von damals bleiben, wie sie waren.
    if (!sharesSplit) for (const k of priced) sharesScale[k]!.set(id, 1 / priceScale[k]!.get(id)!);
  }
  return states.map((state, k) => {
    const scaleOf = (id: string) => sharesScale[k]!.get(id) ?? splitFactor(input, id, state.date);
    const scale = (map: ReadonlyMap<string, number>) => new Map([...map].map(([id, n]) => [id, n * scaleOf(id)]));
    let totalEur = state.totalEur;
    const priceEur = new Map<string, number>();
    for (const [id, p] of state.priceEur) {
      const value = (state.before.get(id) ?? 0) * p;
      const factor = sharesScale[k]!.get(id)! * priceScale[k]!.get(id)!;
      totalEur += value * (factor - 1);
      priceEur.set(id, p * priceScale[k]!.get(id)!);
    }
    return { date: state.date, totalEur, before: scale(state.before), after: scale(state.after), priceEur };
  });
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

/**
 * Ersetzt kurze Ausreißer: Springt der Kurs eines Titels (in heutigen Aktien) über das 2,5-Fache oder unter das 0,4-Fache und
 * kehrt binnen einer Woche nach dem letzten stimmigen Stand in diese Spanne zurück, waren die Stände dazwischen falsch; sie
 * bekommen den Kurs davor, ihr Wert wird angeglichen. Liefert die Stände und je Stand die ersetzten Titel.
 */
function withoutSpikes(states: readonly HistoryState[]): { states: HistoryState[]; replaced: Map<number, string[]> } {
  const fixed = states.map((s) => ({ ...s, priceEur: new Map(s.priceEur) }));
  const replaced = new Map<number, string[]>();
  const outside = (price: number, base: number) => price / base > JUMP_FACTOR || price / base < 1 / JUMP_FACTOR;
  const ids = new Set(states.flatMap((s) => [...s.priceEur.keys()]));
  for (const id of ids) {
    const priced = states.flatMap((s, k) => (s.priceEur.get(id)! > 0 ? [k] : []));
    let good = priced[0];
    let n = 1;
    while (good !== undefined && n < priced.length) {
      const base = fixed[good]!.priceEur.get(id)!;
      const k = priced[n]!;
      const limit = shiftDays(states[good]!.date, JUMP_MAX_DAYS);
      const back = outside(states[k]!.priceEur.get(id)!, base)
        ? priced.slice(n + 1).find((m) => states[m]!.date <= limit && !outside(states[m]!.priceEur.get(id)!, base))
        : undefined;
      if (back === undefined) {
        good = k;
        n++;
        continue;
      }
      const end = priced.indexOf(back);
      for (const m of priced.slice(n, end)) {
        const state = fixed[m]!;
        state.totalEur += (state.before.get(id) ?? 0) * (base - state.priceEur.get(id)!);
        state.priceEur.set(id, base);
        replaced.set(m, [...(replaced.get(m) ?? []), id]);
      }
      good = back;
      n = end + 1;
    }
  }
  return { states: fixed, replaced };
}

/**
 * Verlauf aus Tagesständen und Rückrechnung; leer ohne Stand. Stände mit Wert 0 am Anfang (Portfolio angelegt, Bestand noch
 * nicht eingetragen) zählen nicht; die Rückrechnung beginnt beim ersten Stand mit Wert.
 */
export function portfolioHistory(input: HistoryInput): HistoryPoint[] {
  const firstValued = input.states.findIndex((s) => s.totalEur > 0);
  const { states, replaced } = withoutSpikes(inTodaysShares(input, firstValued > 0 ? input.states.slice(firstValued) : input.states));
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
    const jumps: string[] = [...(replaced.get(k) ?? [])];
    let end = rest;
    let paid = 0;
    for (const [id, shares] of valued) {
      const dividend = shares * dividendsBetween(input, id, prev.date, next.date);
      paid += dividend;
      // Wert des früheren Bestands zu heutigen Kursen; alles schon in heutigen Aktien.
      const then = shares * priceThen(id)!;
      let now = shares * priceNow(id)!;
      const ratio = then > 0 ? now / then : 1;
      const close = Date.parse(next.date) - Date.parse(prev.date) <= JUMP_MAX_DAYS * DAY;
      if (close && (ratio > JUMP_FACTOR || ratio < 1 / JUMP_FACTOR)) {
        if (!jumps.includes(id)) jumps.push(id);
        now = then;
      }
      end += now + dividend;
      delta.set(id, now - then + dividend);
    }
    if (prev.totalEur > 0) index *= end / prev.totalEur;
    gains = addGains(gains, delta);
    dividendsEur += paid;
    points.push({
      date: next.date,
      valueEur: next.totalEur,
      index,
      real: true,
      dividendsEur,
      gains,
      ...(jumps.length > 0 ? { jumps } : {}),
    });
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
  /** Unplausible Kurssprünge im Zeitraum, die nicht als Gewinn zählen (Titel und Tag des späteren Stands). */
  jumps: { id: string; date: string }[];
}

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
    jumps: shown.slice(1).flatMap((p) => (p.jumps ?? []).map((id) => ({ id, date: p.date }))),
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
