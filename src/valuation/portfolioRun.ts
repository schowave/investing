// Stellt für ein Portfolio aus der Datenbank Ist und Ziel gegenüber, nach der Strategie des Portfolios.

import type { Profile } from "../calc/index.ts";
import type { Database, Portfolio, Stock } from "../data/db.ts";
import { type Strategy, strategyOf } from "../strategies/index.ts";
import type { PortfolioView } from "./portfolioView.ts";
import { buildPortfolioView } from "./portfolioView.ts";
import type { StockValuation } from "./run.ts";

export interface LoadedPortfolio {
  strategy: Strategy;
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
 */
export function loadPortfolio(
  db: Database,
  portfolio: Portfolio,
  date: string,
  valued: ReadonlyMap<string, StockValuation> = new Map(),
): LoadedPortfolio {
  const chosen = strategyOf(portfolio);
  const strategy = chosen.strategy;
  const profile = strategy.profile(db, chosen.profile.key);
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
  return { strategy, profile, holdings, stocks, view, doubtful };
}
