// Stellt für ein Portfolio aus der Datenbank Ist und Ziel gegenüber, nach der Strategie des Portfolios.

import type { Profile } from "../calc/index.ts";
import type { Database, Portfolio, Stock } from "../data/db.ts";
import { dailyProfile, type Strategy, type StrategyChoice, strategyOf } from "../strategies/index.ts";
import type { PortfolioView } from "./portfolioView.ts";
import { buildPortfolioView } from "./portfolioView.ts";
import type { StockValuation } from "./run.ts";
import { computeValuation } from "./run.ts";

/**
 * Bewertungen, die erst beim ersten Abruf gerechnet und dann behalten werden. Mehrere Portfolios oder Strategien auf einer
 * Seite teilen sich so eine Rechnung je Titel; Strategien ohne Bewertung rechnen nichts.
 */
export function lazyValuations(db: Database, date: string): ReadonlyMap<string, StockValuation> {
  const cache = new Map<string, StockValuation>();
  return new (class extends Map<string, StockValuation> {
    override get(id: string): StockValuation | undefined {
      if (!cache.has(id)) {
        const stock = db.stock(id);
        if (!stock) return undefined;
        cache.set(id, computeValuation(db, stock, date));
      }
      return cache.get(id);
    }
  })();
}

export interface LoadedPortfolio {
  strategy: Strategy;
  /** Strategie und Profil, nach denen gerechnet wurde. */
  choice: StrategyChoice;
  profile: Profile;
  /** Stückzahlen je Aktie. */
  holdings: Map<string, number>;
  /** Watchlist und zusätzlich gehaltene Titel, die nicht mehr darauf stehen; mit der Auswahl „bestand“ nur die gehaltenen. */
  stocks: Stock[];
  view: PortfolioView;
  /** Titel, deren Zahlen nicht zum Kurs passen, mit Begründung (siehe `doubtfulNumbers`). */
  doubtful: Map<string, string>;
}

/**
 * @param valued Schon gerechnete Bewertungen nach Aktie; fehlt eine, wird sie hier gerechnet. Der Abgleich reicht
 * so die Bewertungen eines Laufs an alle Portfolios weiter, statt sie je Portfolio neu zu rechnen.
 * @param choice Andere Strategie als die des Portfolios, etwa für die Vorschau beim Umschalten; Standard die eigene.
 */
export function loadPortfolio(
  db: Database,
  portfolio: Portfolio,
  date: string,
  valued: ReadonlyMap<string, StockValuation> = new Map(),
  choice: StrategyChoice = strategyOf(portfolio),
): LoadedPortfolio {
  const strategy = choice.strategy;
  const profile = dailyProfile(db, choice);
  const holdings = db.holdings(portfolio.id);
  // Mit der Auswahl „bestand“ sind nur die gehaltenen Titel Kandidaten (Strategie 7.1), etwa um ein Wikifolio nachzubilden.
  const watchlist = portfolio.selection === "bestand" ? [] : db.stocks();
  const extra = [...holdings.keys()].filter((id) => !watchlist.some((s) => s.id === id)).map((id) => db.stock(id)!);
  const stocks = [...watchlist, ...extra];
  // Bei einem Wikifolio nur, was sein Anlageuniversum enthält; solange es nie geladen wurde, gilt keine Einschränkung.
  const tradable = portfolio.wikifolio === null ? null : db.tradable(portfolio.id);

  const doubtful = new Map<string, string>();
  const view = buildPortfolioView(
    profile,
    portfolio.cashEur,
    stocks.map((stock) => {
      const score = strategy.score(db, stock, date, valued);
      if (score.doubtful) doubtful.set(stock.id, score.doubtful);
      const price = db.latestPrice(stock.id);
      const perEur = db.latestFxRate(stock.priceCurrency);
      return {
        id: stock.id,
        sector: stock.sector,
        region: stock.region,
        innerReturn: score.metric,
        riskScore: score.riskScore,
        complete: score.complete,
        shares: holdings.get(stock.id) ?? 0,
        priceEur: price && perEur ? price.close / perEur : null,
        doubtful: score.doubtful !== null,
        tradable: tradable === null || tradable.stockIds.has(stock.id),
      };
    }),
    portfolio.otherEur,
    strategy,
  );
  return { strategy, choice, profile, holdings, stocks, view, doubtful };
}

export interface StrategyComparison {
  choice: StrategyChoice;
  /** Titel im Zielportfolio. */
  positions: number;
  /** Vorgeschlagene Käufe und Verkäufe. */
  trades: number;
  /** Anteil des Portfolios, der dafür umgeschichtet würde (Käufe plus Verkäufe, halbiert). */
  turnover: number;
  /** Kennzahl der Strategie im Schnitt des Zielportfolios. */
  targetMetric: number | null;
  targetCashWeight: number;
}

/** Was jedes Paar aus Strategie und Profil aus demselben Bestand machen würde; für den Vergleich auf der Portfolioseite. */
export function compareStrategies(
  db: Database,
  portfolio: Portfolio,
  date: string,
  choices: readonly StrategyChoice[],
  valued: ReadonlyMap<string, StockValuation> = lazyValuations(db, date),
): StrategyComparison[] {
  return choices.map((choice) => {
    const { view } = loadPortfolio(db, portfolio, date, valued, choice);
    const trades = view.rows.filter((r) => r.action === "kaufen" || r.action === "verkaufen");
    return {
      choice,
      positions: view.rows.filter((r) => r.targetWeight > 0).length,
      trades: trades.length,
      turnover: trades.reduce((sum, r) => sum + Math.abs(r.change), 0) / 2,
      targetMetric: view.targetReturn,
      targetCashWeight: view.targetCashWeight,
    };
  });
}
