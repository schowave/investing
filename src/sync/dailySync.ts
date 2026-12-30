// Täglicher Abgleich (Spezifikation Abschnitt 5): Kurse und Wechselkurse laden, dann Bewertungen und
// Zielportfolios neu rechnen und als Tagesstand speichern (`recomputeAll`). Ein Fehler bei einem Titel hält den Lauf nicht auf.
//
// Der Abgleich richtet sich nach dem Tagesbudget des Tarifs. Reicht es nicht für alle Titel, kommen zuerst
// gehaltene Aktien, dann die Watchlist, jeweils die mit dem ältesten Kurs zuerst; der Rest folgt am nächsten Tag.

import type { Database, Stock } from "../data/db.ts";
import { BOND_KEY } from "../data/db.ts";
import { fetchEcbRates } from "../data/ecb.ts";
import type { DailyClose } from "../data/eodhd.ts";
import { EodhdError, fetchAccount, fetchDailyCloses } from "../data/eodhd.ts";
import { searchEodhd } from "../data/eodhdFundamentals.ts";
import { fetchBulkLastDay, fetchSplits } from "../data/eodhdHistory.ts";
import { fetchSupplementRates } from "../data/fxSupplement.ts";
import { fetchBondYield, fetchInflationForecasts } from "../data/reference.ts";
import { runSecChecks, type SecReport } from "../data/sec.ts";
import { fetchYahooChart, rangeForGap } from "../data/yahoo.ts";
import { refreshDividends } from "./dividendRefresh.ts";
import { type FundamentalsRefresh, fundamentalsQueue, refreshStaleFundamentals } from "./fundamentalsRefresh.ts";
import { loadHistoryData } from "./historyData.ts";
import { recomputeAll } from "./recompute.ts";

/** Der kostenlose Tarif liefert höchstens ein Jahr Kurshistorie. */
const MAX_LOOKBACK_DAYS = 360;
const MIN_LOOKBACK_DAYS = 10;
/** Abrufe am Tag, wenn das Konto nicht abgefragt werden kann (kostenloser Tarif). */
const FALLBACK_BUDGET = 20;
/** Abrufe, die für Handarbeit am selben Tag übrig bleiben sollen. */
const RESERVE = 2;
/** Der Datenvorrat bekommt nur Kurse, wenn das Budget deutlich über dem kostenlosen Tarif liegt. */
const STOCKPILE_MIN_BUDGET = 500;
const PARALLEL = 4;
/** Ein Sammelabruf zählt beim Anbieter als 100 Abrufe. */
const BULK_COST = 100;
const BULK_MIN_STOCKS = 150;
/** Ein Titel im Datenvorrat, dessen Kurs dreimal in Folge nicht kam, wird erst nach so vielen Tagen wieder versucht. */
const RETRY_AFTER_DAYS = 30;
const FAILURES_BEFORE_PAUSE = 3;

export interface SyncReport {
  date: string;
  /** Stichtag der Wechselkurse; `null`, wenn der Abruf scheiterte. */
  fxDate: string | null;
  fxError: string | null;
  /** Abrufe, die dem Lauf zur Verfügung standen. */
  budget: number;
  pricesLoaded: number;
  /** Kurs war schon aktuell, kein Abruf nötig. */
  pricesCurrent: number;
  /** Watchlist- und Portfolio-Titel, die wegen des Budgets oder des Tageslimits auf den nächsten Lauf warten. */
  pricesDeferred: string[];
  /** Beobachtete und gehaltene Titel insgesamt; daran misst sich, ob viele Kurse fehlen (fehlt in älteren Läufen). */
  pricesTracked?: number;
  priceErrors: { id: string; error: string }[];
  /** Anleiherendite oder Inflationsprognosen nicht geladen; dann gelten die alten Werte. */
  referenceErrors: string[];
  /** Wechselkurse der Vergangenheit und Vergleichsindex für den Verlauf der Portfolios (fehlt in älteren Läufen). */
  historyErrors?: string[];
  /** Watchlist- und Portfolio-Titel, deren Dividenden und Splits dieser Lauf aufgefrischt hat (fehlt in älteren Läufen). */
  dividendsLoaded?: number;
  dividendErrors?: { id: string; error: string }[];
  /** Aufgefrischte Jahresabschlüsse (fehlt in älteren Läufen und ohne Token). */
  fundamentals?: FundamentalsRefresh;
  /** Vergleich der Abschlüsse mit den Meldungen bei der SEC (fehlt in älteren Läufen). */
  sec?: SecReport;
  valuations: number;
  screened: number;
  portfolios: number;
  valuationErrors: { id: string; error: string }[];
}

const isoDay = (time: number) => new Date(time).toISOString().slice(0, 10);

/**
 * Kurse, die der Abgleich holen will: alles mit Kurs älter als gestern, außer pausierten Titeln im Datenvorrat.
 * Reihenfolge: gehaltene Titel, Watchlist, Datenvorrat; je Gruppe der älteste Kurs zuerst.
 */
function priceQueue(db: Database, now: Date) {
  const yesterday = isoDay(now.getTime() - 86_400_000);
  const all = db.stocks({ includeStockpile: true });
  const held = db.heldStockIds();
  const priceDates = db.latestPriceDates();
  const watched = db.watchlistIds();
  const group = (s: Stock) => (held.has(s.id) ? 0 : watched.has(s.id) ? 1 : 2);
  // Titel im Datenvorrat, deren Kurs wiederholt nicht kam (eingestellt, Symbol unbekannt), kosten sonst jeden Tag Budget.
  const failures = db.priceFailures();
  const retryFrom = isoDay(now.getTime() - RETRY_AFTER_DAYS * 86_400_000);
  const paused = (s: Stock) => {
    const failure = failures.get(s.id);
    return (
      group(s) === 2 && failure !== undefined && failure.attempts >= FAILURES_BEFORE_PAUSE && failure.failedAt.slice(0, 10) > retryFrom
    );
  };
  const queue = all
    .filter((s) => (priceDates.get(s.id) ?? "") < yesterday && !paused(s))
    .sort(
      (a, b) => group(a) - group(b) || (priceDates.get(a.id) ?? "").localeCompare(priceDates.get(b.id) ?? "") || a.id.localeCompare(b.id),
    );
  return { all, priceDates, group, queue, paused: all.filter(paused).length };
}

const exchangeOf = (s: Stock) => s.id.slice(s.id.lastIndexOf(".") + 1);
const fromYahoo = (s: Stock) => s.source === "yahoo";

export interface PricePlan {
  /** Titel mit aktuellem Kurs (von gestern oder heute). */
  current: number;
  /** Titel, deren Kurs der Abgleich bei EODHD holen will. */
  stale: number;
  /** Titel, deren Kurs der Abgleich bei Yahoo holen will (kostet kein Budget). */
  yahoo: number;
  /** Davon ohne jeden gespeicherten Kurs. */
  neverPriced: number;
  /** Pausiert nach wiederholtem Fehlschlag. */
  paused: number;
  /** Abrufe bei vollem Budget: Sammelabrufe (je Börse 100) und Einzelabrufe. */
  bulkCalls: number;
  singleCalls: number;
  /** Höchstens so viele Einzelabrufe kommen dazu für Titel, die im Sammelabruf fehlen (noch nie ein Kurs). */
  stragglers: number;
  /** Titel im Datenvorrat, die bei zu kleinem Budget keinen Kurs bekommen. */
  stockpileSkipped: number;
}

/**
 * Was der nächste Abgleich an Kursen holen würde und was das kostet, ohne etwas abzurufen.
 * @param budget Tagesbudget des Kontos; darunter `STOCKPILE_MIN_BUDGET` holt der Abgleich weder Sammelabrufe noch
 * Kurse für den Datenvorrat. Ohne Angabe gilt ein großes Budget. Ob der Tarif Sammelabrufe enthält, zeigt erst der Abruf.
 */
export function planPrices(db: Database, now: Date, budget: number | null = null): PricePlan {
  const { all, priceDates, group, queue: stale, paused } = priceQueue(db, now);
  const yahoo = stale.filter(fromYahoo).length;
  const queue = stale.filter((s) => !fromYahoo(s));
  const large = budget === null || budget >= STOCKPILE_MIN_BUDGET;
  const loaded = large ? queue : queue.filter((s) => group(s) < 2);
  const perExchange = new Map<string, Stock[]>();
  for (const stock of loaded) perExchange.set(exchangeOf(stock), [...(perExchange.get(exchangeOf(stock)) ?? []), stock]);
  let bulkCalls = 0;
  let singleCalls = 0;
  let stragglers = 0;
  for (const stocks of perExchange.values()) {
    if (large && stocks.length >= BULK_MIN_STOCKS) {
      bulkCalls += BULK_COST;
      stragglers += stocks.filter((s) => !priceDates.has(s.id)).length;
    } else singleCalls += stocks.length;
  }
  return {
    current: all.length - stale.length - paused,
    stale: queue.length,
    yahoo,
    neverPriced: queue.filter((s) => !priceDates.has(s.id)).length,
    paused,
    bulkCalls,
    singleCalls,
    stragglers,
    stockpileSkipped: queue.length - loaded.length,
  };
}

/** So viele Titel frischt der nächste Abgleich bei diesem Tagesbudget höchstens mit neuen Jahresabschlüssen auf. */
export function planFundamentals(db: Database, now: Date, budget: number): { tracked: number; stockpile: number } {
  const prices = planPrices(db, now, budget);
  const tracked = new Set([...db.watchlistIds(), ...db.heldStockIds()]);
  const due = fundamentalsQueue(db, db.stocks({ includeStockpile: true }), {
    spare: budget - RESERVE - prices.bulkCalls - prices.singleCalls - prices.stragglers,
    isTracked: (stock) => tracked.has(stock.id),
    withStockpile: budget >= STOCKPILE_MIN_BUDGET,
    now,
  });
  return { tracked: due.tracked.length, stockpile: due.stockpile.length };
}

/** Ab so vielen gescheiterten Abrufen in Folge warnt die Seite „Abgleich“, dass Yahoo ausfällt (Spezifikation 4.1). */
export const YAHOO_WARN_AFTER = 3;

/** Titel von Yahoo, deren Kurs an mindestens `YAHOO_WARN_AFTER` Tagen in Folge nicht kam; ältester Fehlschlag zuerst. */
export function failingYahooStocks(db: Database): { stock: Stock; attempts: number }[] {
  const failures = db.priceFailures();
  return db
    .stocks({ includeStockpile: true })
    .filter(fromYahoo)
    .flatMap((stock) => {
      const failure = failures.get(stock.id);
      return failure && failure.attempts >= YAHOO_WARN_AFTER ? [{ stock, attempts: failure.attempts }] : [];
    })
    .sort((a, b) => b.attempts - a.attempts || a.stock.id.localeCompare(b.stock.id));
}

/** Vollständig heißt: Wechselkurse da, kein Kursfehler, kein beobachteter Titel zurückgestellt. */
export function syncSucceeded(report: SyncReport): boolean {
  return report.fxError === null && report.priceErrors.length === 0 && report.pricesDeferred.length === 0;
}

function describe(error: unknown): string {
  if (!(error instanceof EodhdError)) return (error as Error).message;
  const hint = error.status === 403 ? " (im Tarif nicht enthalten)" : error.status === 402 ? " (Tageslimit erreicht)" : "";
  return `HTTP ${error.status}${hint}`;
}

/**
 * @param token EODHD-Token; `null` überspringt den Kursabruf (Bewertungen werden trotzdem gespeichert).
 * @param now Zeitpunkt des Laufs; bestimmt den Tagesstand.
 */
export async function runDailySync(
  db: Database,
  token: string | null,
  now: Date = new Date(),
  fetchFn: typeof fetch = fetch,
): Promise<SyncReport> {
  const date = isoDay(now.getTime());
  const yesterday = isoDay(now.getTime() - 86_400_000);
  const report: SyncReport = {
    date,
    fxDate: null,
    fxError: null,
    budget: 0,
    pricesLoaded: 0,
    pricesCurrent: 0,
    pricesDeferred: [],
    priceErrors: [],
    referenceErrors: [],
    valuations: 0,
    screened: 0,
    portfolios: 0,
    valuationErrors: [],
  };

  // --- Wechselkurse: EZB, dazu eine zweite Quelle für Währungen, die dort fehlen ---
  try {
    const rates = await fetchEcbRates(fetchFn);
    db.saveFxRates(rates.date, rates.perEur);
    report.fxDate = rates.date;
    const missing = db.currencies().filter((c) => c !== "EUR" && rates.perEur[c] === undefined);
    if (missing.length > 0) {
      try {
        db.saveFxRates(rates.date, await fetchSupplementRates(missing, fetchFn));
      } catch {
        // Ohne Zusatzkurse bleiben nur die betroffenen Titel unbewertet.
      }
    }
  } catch (error) {
    report.fxError = (error as Error).message;
  }

  // --- Bezugsgrößen: Anleiherendite für die Mindestrendite, Inflationsprognosen für den Währungsabgleich.
  // Fällt eine Quelle aus, gelten die zuletzt gespeicherten Werte weiter.
  try {
    const bond = await fetchBondYield(fetchFn);
    db.setReferenceRate(BOND_KEY, bond.rate, bond.date);
  } catch (error) {
    report.referenceErrors.push((error as Error).message);
  }
  try {
    const forecasts = await fetchInflationForecasts(now.getUTCFullYear(), fetchFn);
    for (const [currency, rate] of Object.entries(forecasts)) db.setReferenceRate(`inflation:${currency}`, rate, date);
  } catch (error) {
    report.referenceErrors.push((error as Error).message);
  }

  // --- Verlauf der Portfolios: Wechselkurse der Vergangenheit (einmal) und Vergleichsindex ---
  // Fehlen sie, fehlt nur ein Teil des Verlaufs; der Abgleich gilt deshalb nicht als unvollständig.
  report.historyErrors = await loadHistoryData(db, date, fetchFn);

  const { all, priceDates, group, queue: stale, paused: stalePaused } = priceQueue(db, now);
  // Titel von Yahoo laufen neben EODHD her: ohne Budget, ohne Sammelabruf (Spezifikation 4.1).
  const yahooQueue = stale.filter(fromYahoo);
  let queue = stale.filter((s) => !fromYahoo(s));
  // Pausierte Titel sind nicht aktuell, sie werden nur gerade nicht versucht (wie in `planPrices`).
  report.pricesCurrent = all.length - queue.length - stalePaused;
  report.pricesTracked = all.filter((s) => group(s) < 2).length;

  if (token !== null) {
    try {
      const account = await fetchAccount(token, fetchFn);
      report.budget = Math.max(0, account.dailyRateLimit - account.requestsToday - RESERVE);
    } catch {
      report.budget = FALLBACK_BUDGET - RESERVE;
    }
  }
  // --- Sammelabruf: Mit großem Budget kommen die Schlusskurse einer ganzen Börse in einem Abruf (zählt als 100).
  // Das lohnt sich ab einer Handvoll Titeln je Börse und schont das Budget für den Datenvorrat.
  if (token !== null && report.budget >= STOCKPILE_MIN_BUDGET) {
    const perExchange = new Map<string, Stock[]>();
    for (const stock of queue) perExchange.set(exchangeOf(stock), [...(perExchange.get(exchangeOf(stock)) ?? []), stock]);
    for (const [exchange, stocks] of perExchange) {
      if (stocks.length < BULK_MIN_STOCKS || report.budget < BULK_COST) continue;
      try {
        const closes = await fetchBulkLastDay(exchange, token, fetchFn);
        report.budget -= BULK_COST;
        for (const stock of stocks) {
          const close = closes.get(stock.id);
          if (!close) continue;
          db.saveRawCloses(stock.id, [close]);
          priceDates.set(stock.id, close.date);
          report.pricesLoaded++;
        }
      } catch (error) {
        // Im Tarif nicht enthalten: Es bleibt beim Einzelabruf.
        if (error instanceof EodhdError && (error.status === 403 || error.status === 402)) break;
      }
    }
    queue = queue.filter((s) => (priceDates.get(s.id) ?? "") < yesterday);
  }

  const tracked = queue.filter((s) => group(s) < 2);
  const stockpile = report.budget >= STOCKPILE_MIN_BUDGET ? queue.filter((s) => group(s) === 2) : [];
  const planned = [...tracked, ...stockpile].slice(0, report.budget);
  report.pricesDeferred = tracked.slice(report.budget).map((s) => s.id);

  // Der Tarif "Fundamentals" sperrt die Kurshistorie; dann liefert die Symbolsuche den letzten Schlusskurs.
  let historyBlocked = false;
  async function closesFor(stock: Stock): Promise<DailyClose[]> {
    if (!historyBlocked) {
      try {
        const last = priceDates.get(stock.id);
        const gapDays = last ? Math.round((Date.parse(date) - Date.parse(last)) / 86_400_000) : MAX_LOOKBACK_DAYS;
        const lookback = Math.min(MAX_LOOKBACK_DAYS, Math.max(MIN_LOOKBACK_DAYS, gapDays));
        return await fetchDailyCloses(stock.id, isoDay(now.getTime() - lookback * 86_400_000), date, token!, fetchFn);
      } catch (error) {
        if (!(error instanceof EodhdError && error.status === 403)) throw error;
        historyBlocked = true;
      }
    }
    const hit = (await searchEodhd(stock.id, token!, fetchFn)).find((h) => h.symbol === stock.id);
    if (!hit || hit.previousClose === null || hit.previousCloseDate === null) throw new Error("kein Kurs in der Symbolsuche");
    return [{ date: hit.previousCloseDate, close: hit.previousClose }];
  }

  let next = 0;
  let limitReached = false;
  async function loadNext(): Promise<void> {
    const stock = planned[next++]!;
    try {
      const closes = await closesFor(stock);
      // Im Datenvorrat gilt eine leere Antwort als Fehlschlag; bei beobachteten Titeln kann ein Feiertag dahinterstecken.
      if (closes.length === 0 && group(stock) === 2) throw new Error("keine Kurse geliefert");
      db.saveRawCloses(stock.id, closes);
      report.pricesLoaded++;
    } catch (error) {
      if (error instanceof EodhdError && error.status === 402) limitReached = true;
      else db.recordPriceFailure(stock.id, describe(error), date);
      // Fehler im Datenvorrat sind erwartbar (eingestellte Titel) und füllen den Bericht nicht.
      if (group(stock) < 2) report.priceErrors.push({ id: stock.id, error: describe(error) });
    }
  }
  async function worker(): Promise<void> {
    while (next < planned.length && !limitReached) await loadNext();
  }
  let nextYahoo = 0;
  async function yahooWorker(): Promise<void> {
    while (nextYahoo < yahooQueue.length) {
      const stock = yahooQueue[nextYahoo++]!;
      try {
        const last = priceDates.get(stock.id);
        const gapDays = last ? Math.round((Date.parse(date) - Date.parse(last)) / 86_400_000) : MAX_LOOKBACK_DAYS;
        if (!stock.yahooSymbol) throw new Error("kein Kürzel bei Yahoo");
        const chart = await fetchYahooChart(stock.yahooSymbol, rangeForGap(gapDays), "1d", fetchFn);
        if (chart.closes.length === 0 && group(stock) === 2) throw new Error("keine Kurse geliefert");
        db.saveRawCloses(
          stock.id,
          chart.closes.map(({ date: day, close }) => ({ date: day, close })),
        );
        report.pricesLoaded++;
      } catch (error) {
        const message = describe(error).startsWith("Yahoo") ? describe(error) : `Yahoo: ${describe(error)}`;
        db.recordPriceFailure(stock.id, message, date);
        if (group(stock) < 2) report.priceErrors.push({ id: stock.id, error: message });
      }
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, yahooWorker));

  if (token === null) {
    report.priceErrors.push(...tracked.map((s) => ({ id: s.id, error: "kein Token" })));
  } else if (planned.length > 0) {
    // Der erste Abruf läuft allein, damit eine gesperrte Kurshistorie nur einmal festgestellt wird.
    await loadNext();
    await Promise.all(Array.from({ length: PARALLEL }, worker));
    // Nach dem Tageslimit blieb der Rest liegen.
    report.pricesDeferred.unshift(...planned.slice(next).flatMap((s) => (group(s) < 2 ? [s.id] : [])));
  }

  // --- Splits für beobachtete Titel mit manuellem Rückfluss: Der Betrag je Aktie wird danach bereinigt
  // (`computeValuation`), der gemeinsame wie der eigene eines Nutzers. Ein Abruf je Titel, nur aus dem Rest des Budgets.
  let spare = limitReached ? 0 : report.budget - planned.length;
  // Rest für die Abschlüsse, getrennt gezählt: Ein Tarif kann sie enthalten, Dividenden und Splits aber nicht.
  let left = spare;
  const splitsDone = new Set<string>();
  if (token !== null) {
    const ownPayout = db.stockIdsWithOverride("payoutLevel");
    const manualPayout = all.filter(
      (s) => !fromYahoo(s) && group(s) < 2 && (ownPayout.has(s.id) || db.manualInputs(s.id).some((i) => i.key === "payoutLevel")),
    );
    for (const stock of manualPayout) {
      if (spare <= 0) break;
      spare--;
      left--;
      try {
        db.saveSplits(stock.id, await fetchSplits(stock.id, token, fetchFn));
        splitsDone.add(stock.id);
      } catch (error) {
        // Nicht im Tarif oder Limit erreicht: Dann bleibt es bei den gespeicherten Splits.
        if (error instanceof EodhdError && (error.status === 403 || error.status === 402)) spare = 0;
        if (error instanceof EodhdError && error.status === 402) left = 0;
      }
    }
  }

  // --- Dividenden und Splits der gehaltenen und beobachteten Titel, reihum etwa einmal je Woche ---
  const dividends = await refreshDividends(
    db,
    all.filter((s) => group(s) < 2),
    { token, spare, splitsDone, now, fetchFn },
  );
  report.dividendsLoaded = dividends.loaded;
  report.dividendErrors = dividends.errors;
  left = dividends.limitReached ? 0 : left - dividends.calls;

  // --- Jahresabschlüsse: Bestand und Watchlist etwa einmal je Woche, der Datenvorrat reihum etwa einmal im Monat ---
  if (token !== null) {
    report.fundamentals = await refreshStaleFundamentals(db, all, {
      token,
      spare: left,
      isTracked: (s) => group(s) < 2,
      withStockpile: report.budget >= STOCKPILE_MIN_BUDGET,
      now,
      fetchFn,
    });
  }

  // --- Zweite Quelle: Abschlüsse der gehaltenen und beobachteten Titel mit den Meldungen bei der SEC vergleichen ---
  report.sec = await runSecChecks(
    db,
    all.filter((s) => group(s) < 2),
    now,
    fetchFn,
  );

  // --- Bewertungen, Screening und Portfolios aus den frischen Kursen ---
  Object.assign(report, recomputeAll(db, date, { follow: true }));

  db.saveSyncRun(syncSucceeded(report), report);
  return report;
}
