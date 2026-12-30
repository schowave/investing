// Rechnet alles neu, was aus den Daten abgeleitet gespeichert ist: Tagesstände der beobachteten Titel, das Screening
// des Datenvorrats und die Tagesstände der Portfolios. Braucht nur die Datenbank, keinen Abruf. Bewertung, Screening und
// Vorwärtsprotokoll sind die der Rückflussrendite; die anderen Strategien halten ihre Kennzahl für den Datenvorrat fest, und
// die Portfolios rechnet jedes nach seiner Strategie.
//
// Der Abgleich ruft es nach dem Laden der Kurse auf; der Worker stellt es beim Start ein, wenn die gespeicherten
// Stände mit einer anderen Version der Rechnung entstanden sind (`CALC_VERSION`). So zeigt der Datenvorrat nach einem
// Deployment nicht bis zum nächsten Abgleich die alte Rechnung. Musterportfolios handeln nur, wenn der Aufrufer es sagt
// (`follow`: der tägliche Abgleich); ein Neurechnen zwischendurch (Urteil gesetzt, „Neu rechnen“) bucht nur Splits und
// Dividenden und hält den Tagesstand fest.

import type { Database, Portfolio, ScreeningRow, StrategyScreeningRow } from "../data/db.ts";
import { parseListing } from "../data/eodhdFundamentals.ts";
import { FUNDAMENTALS_KIND } from "../data/eodhdSnapshot.ts";
import { type ForwardScore, logStrategyForward } from "../portfolio/forward.ts";
import { bookingStates, type FollowedTrade, followProposals, settleCorporateActions } from "../portfolio/musterportfolio.ts";
import { loadPortfolio } from "../portfolio/portfolioRun.ts";
import { type ScoreCache, STRATEGIES } from "../strategies/index.ts";
import { RUECKFLUSSRENDITE, valuationCache } from "../strategies/rueckflussrendite/index.ts";
import { logForward } from "../strategies/rueckflussrendite/valuation/forwardLog.ts";
import type { StockValuation } from "../strategies/rueckflussrendite/valuation/run.ts";
import { CALC_VERSION, computeValuation, storedBaseline, valueStock } from "../strategies/rueckflussrendite/valuation/run.ts";
import { doubtfulNumbers } from "../strategies/rueckflussrendite/valuation/valuation.ts";

/** Einstellung mit den Versionen der Rechnung, mit denen die gespeicherten Stände entstanden sind. */
const CALC_VERSION_KEY = "calc-version";

/**
 * Versionen der Rechnung aller Strategien in einer Marke, z. B. `rueckflussrendite:10,dividendenrendite:1`. Ändert sich eine,
 * rechnet der Worker beim Start alles neu, auch die Kennzahlen der anderen Strategien im Datenvorrat.
 */
export const calcStamp = (): string => STRATEGIES.map((s) => `${s.id}:${s.calcVersion}`).join(",");
export const RECOMPUTE_JOB = "recompute";

export interface RecomputeReport {
  /** Tagesstände mit Verlauf (Watchlist und gehaltene Titel). */
  valuations: number;
  /** Titel im Screening mit innerer Rendite. */
  screened: number;
  portfolios: number;
  /** Titel, deren Bewertung scheiterte (etwa unbrauchbare gespeicherte Zahlen); der Lauf geht weiter. */
  valuationErrors: { id: string; error: string }[];
}

/**
 * Der Tagesstand von heute stammt aus einer älteren Rechnung. Er bleibt stehen: Wurde heute bewertet, ist er der
 * Prüfstand, und „Bewertung prüfen“ soll die Verschiebung durch die neue Rechnung zeigen. Morgen gilt ein neuer Tag.
 */
function olderCalcToday(db: Database, stockId: string, date: string): boolean {
  if (db.valuationHistory(stockId, 1)[0]?.date !== date) return false;
  const baseline = storedBaseline(db.valuationDetailsAsOf(stockId, date));
  return baseline !== null && baseline.calcVersion !== CALC_VERSION;
}

/** Älter als so viele Tage gilt ein Kurs im Datenvorrat als veraltet (`plausibilitaet.kursalter`, Strategie 10.3). */
export const MAX_PRICE_AGE_DAYS = 30;

/**
 * Kurs fehlt nicht, liegt aber mehr als `MAX_PRICE_AGE_DAYS` hinter dem jüngsten Kurs derselben Börse. Gemessen an der Börse,
 * nicht am Kalender: Lädt der Abgleich den Datenvorrat eine Weile nicht (Budget) oder ist die Datenbank eine ältere Kopie,
 * veralten alle Kurse einer Börse gemeinsam und gelten nicht als Datenfehler.
 */
export function stalePrice(priceDate: string | null, newestOnExchange: string | undefined): boolean {
  if (priceDate === null || newestOnExchange === undefined) return false;
  return (Date.parse(newestOnExchange) - Date.parse(priceDate)) / 86_400_000 > MAX_PRICE_AGE_DAYS;
}

const exchangeOf = (stockId: string) => stockId.slice(stockId.lastIndexOf(".") + 1);

/**
 * Trägt die Gegenprobe zur Aktienzahl und den Stichtag des letzten Abschlusses aus den gespeicherten Rohantworten nach. Nötig für
 * Titel, die vor dieser Angabe geladen wurden: beim ersten Neurechnen nach dem Deployment alle, danach keine.
 */
function fillListings(db: Database): void {
  for (const id of db.stockIdsWithoutListing(FUNDAMENTALS_KIND)) {
    const document = db.rawDocument(id, FUNDAMENTALS_KIND);
    if (document) db.setListing(id, parseListing(document.body), document.fetchedAt.slice(0, 10));
  }
}

/**
 * @param date ISO-Datum der Tagesstände, z. B. 2026-11-19.
 * @param follow Musterportfolios setzen die Vorschläge um; nur der tägliche Abgleich.
 * @param others Kennzahlen der anderen Strategien neu rechnen, auch ohne Abgleich und neue Version: der Auftrag „Neu rechnen“,
 *   den man nach dem Laden von Dividenden oder Kursen auf der Seite Abgleich startet.
 */
export function recomputeAll(
  db: Database,
  date: string,
  { follow = false, others = false }: { follow?: boolean; others?: boolean } = {},
): RecomputeReport {
  fillListings(db);
  const held = new Set<string>();
  for (const portfolio of db.portfolios()) for (const id of db.holdings(portfolio.id).keys()) held.add(id);
  const report: RecomputeReport = { valuations: 0, screened: 0, portfolios: 0, valuationErrors: [] };

  // Mit Verlauf für beobachtete Titel, als Momentaufnahme für den Datenvorrat.
  const screening: ScreeningRow[] = [];
  const valued = new Map<string, StockValuation>();
  // Beobachtet: auf irgendeiner Watchlist oder gehalten.
  const watched = db.watchlistIds();
  for (const stock of db.stocks({ includeStockpile: true })) {
    const tracked = watched.has(stock.id) || held.has(stock.id);
    const keep = tracked && olderCalcToday(db, stock.id, date);
    let result: StockValuation;
    try {
      result = tracked && !keep ? valueStock(db, stock, date) : computeValuation(db, stock, date);
    } catch (error) {
      report.valuationErrors.push({ id: stock.id, error: error instanceof Error ? error.message : String(error) });
      continue;
    }
    valued.set(stock.id, result);
    const { valuation, priceDate, proposals } = result;
    if (tracked && !keep) report.valuations++;
    screening.push({
      stockId: stock.id,
      date,
      priceDate,
      price: valuation.price,
      payoutLevel: valuation.inputs.payoutLevel ?? null,
      growth: valuation.inputs.growth ?? null,
      riskScore: valuation.riskScore,
      innerReturn: valuation.returns?.base ?? null,
      implausible: doubtfulNumbers(valuation, proposals) !== null,
    });
  }
  // Ein Kurs, der seit Wochen nicht kommt, gehört oft zu einem umbenannten oder eingestellten Kürzel (ASGN → EFOR 2026).
  const newest = new Map<string, string>();
  for (const row of screening) {
    const exchange = exchangeOf(row.stockId);
    if (row.priceDate && row.priceDate > (newest.get(exchange) ?? "")) newest.set(exchange, row.priceDate);
  }
  for (const row of screening) if (stalePrice(row.priceDate, newest.get(exchangeOf(row.stockId)))) row.implausible = true;
  db.saveScreening(screening);
  report.screened = screening.filter((r) => r.innerReturn !== null).length;
  try {
    logForward(db, date, valued);
  } catch (error) {
    // Das Protokoll ist ein Nebenprodukt; die Tagesstände der Portfolios und die Version sollen trotzdem stehen.
    report.valuationErrors.push({ id: "Vorwärtsprotokoll", error: error instanceof Error ? error.message : String(error) });
  }

  const cache = valuationCache(valued.values());
  // Die anderen Strategien reihen den Datenvorrat nach ihrer Kennzahl (`strategy_screening`). Das kostet je Strategie einen Blick
  // auf jeden Titel; nötig nur, wenn neue Kurse und Dividenden da sein können (Abgleich, „Neu rechnen“) oder sich eine Rechnung
  // geändert hat. Ein gespeichertes Urteil (set-assessment, prefilter) ändert ihre Kennzahlen nicht.
  const screenOthers = follow || others || db.setting(CALC_VERSION_KEY) !== calcStamp();
  for (const strategy of STRATEGIES.filter((s) => screenOthers && s.id !== RUECKFLUSSRENDITE.id)) {
    const rows: StrategyScreeningRow[] = [];
    const scored: ForwardScore[] = [];
    for (const stock of db.stocks({ includeStockpile: true })) {
      try {
        const score = strategy.score(db, stock, date, cache);
        scored.push({ stock, score });
        if (score.metric !== null || score.doubtful !== null)
          rows.push({ stockId: stock.id, metric: score.metric, doubtful: score.doubtful });
      } catch (error) {
        report.valuationErrors.push({ id: `${strategy.name}: ${stock.id}`, error: error instanceof Error ? error.message : String(error) });
      }
    }
    db.saveStrategyScreening(strategy.id, date, rows);
    // Vorwärtsprotokoll aus denselben Kennzahlen; der erste Abgleich des Monats zählt (Spezifikation 8.2).
    try {
      logStrategyForward(db, strategy, date, scored);
    } catch (error) {
      report.valuationErrors.push({
        id: `Vorwärtsprotokoll ${strategy.name}`,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
  // Ein Portfolio, das scheitert, hält die anderen und die Version nicht auf.
  for (const portfolio of db.portfolios()) {
    try {
      snapshotPortfolio(db, portfolio, date, cache, { follow });
      report.portfolios++;
    } catch (error) {
      report.valuationErrors.push({
        id: `Portfolio ${portfolio.name}`,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  db.setSetting(CALC_VERSION_KEY, calcStamp());
  return report;
}

/** Zahl oder Liste, die ein früherer Lauf desselben Tages im Tagesstand festgehalten hat. */
function numberOf(details: unknown, key: string): number {
  const value = (details as Record<string, unknown> | null)?.[key];
  return typeof value === "number" ? value : 0;
}
function listOf<T>(details: unknown, key: string): T[] {
  const value = (details as Record<string, unknown> | null)?.[key];
  return Array.isArray(value) ? (value as T[]) : [];
}

/** Aufträge, die ein früherer Lauf desselben Tages schon im Tagesstand festgehalten hat. */
function tradesOf(details: unknown): FollowedTrade[] {
  const trades = (details as { trades?: unknown } | null)?.trades;
  return Array.isArray(trades) ? (trades as FollowedTrade[]) : [];
}

/**
 * Speichert den Tagesstand eines Portfolios (Ist, Ziel, Vorschläge). Ein Musterportfolio bucht vorher Splits und Dividenden
 * seit dem letzten Tagesstand und setzt danach, mit `follow`, die Vorschläge um; der Tagesstand zeigt so, was es vor dem Handel
 * hielt und warum es handelt. Läuft der Abgleich mehrmals am Tag, kommen die Aufträge zu denen des Tages hinzu. Buchung,
 * Aufträge und Tagesstand sind eine Transaktion: Scheitert ein Schritt, bleibt der Bestand, wie er war, und nichts wird doppelt
 * gebucht. Die Transaktion liest das Portfolio selbst neu, denn `portfolio` kann vor einem anderen Lauf gelesen sein, und
 * die Bewertungen rechnet sie vorher außerhalb, damit sie die Schreibsperre nicht für die ganze Watchlist hält.
 */
export function snapshotPortfolio(
  db: Database,
  portfolio: Portfolio,
  date: string,
  cache: ScoreCache = new Map(),
  { follow = false }: { follow?: boolean } = {},
): FollowedTrade[] {
  loadPortfolio(db, portfolio, date, cache);
  return db.atomic(() => snapshotInTransaction(db, portfolio.id, date, cache, follow));
}

function snapshotInTransaction(db: Database, id: number, date: string, cache: ScoreCache, follow: boolean): FollowedTrade[] {
  const portfolio = db.portfolio(id);
  if (!portfolio) return [];
  const model = portfolio.source === "muster";
  const previous = db.portfolioSnapshots(portfolio.id, 1)[0];
  const sameDay = previous?.date === date ? previous.details : null;
  // Alle Tagesstände: Stückzahlen vor jedem Ereignis und die gebuchten Schlüssel (ein zweiter Lauf am selben Tag sieht die des ersten).
  const actions = model ? settleCorporateActions(db, portfolio, bookingStates(db.bookingHistory(portfolio.id)), date) : null;
  const current = actions && (actions.dividendsEur > 0 || actions.splits.length > 0) ? db.portfolio(portfolio.id)! : portfolio;
  const { strategy, choice, view } = loadPortfolio(db, current, date, cache);
  const trades = model && follow ? followProposals(db, current, view) : [];
  db.savePortfolioSnapshot(portfolio.id, date, view.totalEur, {
    strategy: strategy.id,
    strategyVersion: strategy.version,
    profile: choice.profile.key,
    cashEur: current.cashEur,
    targetCashWeight: view.targetCashWeight,
    rows: view.rows,
    ...(model && actions
      ? {
          trades: [...tradesOf(sameDay), ...trades],
          // Buchungen eines früheren Laufs am selben Tag bleiben stehen.
          dividendsEur: numberOf(sameDay, "dividendsEur") + actions.dividendsEur,
          splits: [...listOf(sameDay, "splits"), ...actions.splits],
          booked: actions.booked,
          sharesAfter: Object.fromEntries(db.holdings(portfolio.id)),
        }
      : {}),
  });
  return trades;
}

/**
 * Stellt das Neurechnen ein, wenn die gespeicherten Stände aus einer anderen Version der Rechnung stammen.
 * Eine leere Datenbank hat nichts zu rechnen und bekommt nur die Version. `true`, wenn ein Lauf eingestellt wurde.
 */
export function enqueueRecomputeIfOutdated(db: Database): boolean {
  if (db.setting(CALC_VERSION_KEY) === calcStamp()) return false;
  if (db.stocks({ includeStockpile: true }).length === 0) {
    db.setSetting(CALC_VERSION_KEY, calcStamp());
    return false;
  }
  db.enqueueJob(RECOMPUTE_JOB, {});
  return true;
}
