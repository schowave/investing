// Woher der Datenvorrat seine Liste einer Strategie liest. Jede Strategie reiht nach ihrer Kennzahl aus `strategy_screening`;
// die Rückflussrendite rechnet beim Abgleich mehr (Rückfluss, Wachstum, Risiko, Lücken) und liest aus `screening`. Die Seite und
// die Aktienseite (Vorheriger/Nächster) sehen so dieselbe Reihenfolge.

import type { Database, ScreeningFilter, ScreeningRow, Stock, StrategyScreeningRow } from "../../data/db.ts";

/** Eine Zeile des Datenvorrats, für jede Strategie in derselben Form; `detail` ist die gespeicherte Zeile der Quelle. */
export interface StockpileRow {
  stock: Stock;
  metric: number | null;
  /** Warum die Kennzahl nicht belastbar ist; `null`, wenn sie es ist. */
  doubtful: string | null;
  /** Risikowert, soweit die Strategie ihn schon im Datenvorrat kennt; sonst 0. */
  riskScore: number;
  price: { value: number | null; currency: string; date: string | null };
  detail: ScreeningRow | StrategyScreeningRow;
}

interface StockpileSource {
  count(db: Database, filter: ScreeningFilter): number;
  rows(db: Database, filter: ScreeningFilter, limit: number, offset?: number): StockpileRow[];
  /** Kennungen der ganzen Liste in der Reihenfolge von `rows`. */
  ids(db: Database, filter: ScreeningFilter): string[];
}

const byMetric = (strategyId: string): StockpileSource => ({
  count: (db, filter) => db.countStrategyScreening(strategyId, filter),
  ids: (db, filter) => db.strategyScreeningIds(strategyId, filter),
  rows: (db, filter, limit, offset = 0) =>
    db.strategyScreening(strategyId, filter, limit, offset).map(({ stock, row }) => {
      const price = db.latestPrice(stock.id);
      return {
        stock,
        metric: row.metric,
        doubtful: row.doubtful,
        riskScore: 0,
        price: { value: price?.close ?? null, currency: stock.priceCurrency, date: price?.date ?? null },
        detail: row,
      };
    }),
});

/** Die vorläufige Rechnung der Rückflussrendite (`screening`), gerechnet allein aus den Vorschlägen. */
const preliminaryReturn: StockpileSource = {
  count: (db, filter) => db.countScreening(filter),
  ids: (db, filter) => db.screeningIds(filter),
  rows: (db, filter, limit, offset = 0) =>
    db.screening(filter, limit, offset).map(({ stock, row }) => ({
      stock,
      metric: row.innerReturn,
      doubtful: row.implausible ? "Zahlen passen nicht zum Kurs" : null,
      riskScore: row.riskScore,
      price: { value: row.price, currency: stock.reportingCurrency, date: row.priceDate },
      detail: row,
    })),
};

const SOURCES: Record<string, StockpileSource> = { rueckflussrendite: preliminaryReturn };

export const stockpileSource = (strategyId: string): StockpileSource => SOURCES[strategyId] ?? byMetric(strategyId);
