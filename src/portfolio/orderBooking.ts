// Einen Vorschlag als ausgeführt oder übergangen festhalten (Spezifikation 6.4, ADR 0002). „Ausgeführt“ ändert Stückzahl,
// Barbestand und Einstand in einem Schritt und lässt sich zurücknehmen, solange der Bestand nicht ersetzt wurde.

import type { Database, OrderEntry, Portfolio } from "../data/db.ts";
import type { ScoreCache } from "../strategies/index.ts";
import { loadPortfolio } from "./portfolioRun.ts";

/** Grund, aus dem eine Buchung nicht geht, als Satz für die Seite. */
export class BookingError extends Error {}

type Action = OrderEntry["action"];

/** Worauf die Entscheidung stand: vorgeschlagener Betrag, Kennzahl und Rang nach der Strategie des Portfolios. */
function decisionBasis(db: Database, portfolio: Portfolio, stockId: string, action: Action, date: string) {
  const cache: ScoreCache = new Map();
  const { strategy, stocks, view } = loadPortfolio(db, portfolio, date, cache);
  const metrics = new Map(
    stocks.map((stock) => {
      const score = strategy.score(db, stock, date, cache, portfolio.userId);
      return [stock.id, score.doubtful === null ? score.metric : null];
    }),
  );
  const metric = metrics.get(stockId) ?? null;
  const row = view.rows.find((r) => r.id === stockId);
  return {
    proposedEur: row?.action === action ? Math.abs(row.changeEur) : null,
    metric,
    rank: metric === null ? null : 1 + [...metrics.values()].filter((other) => other !== null && other > metric).length,
    strategy: strategy.id,
    strategyVersion: strategy.version,
  };
}

const round = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits;
const same = (a: number, b: number) => Math.abs(a - b) < 1e-6;

export interface Execution {
  stockId: string;
  action: Action;
  shares: number;
  priceEur: number;
  feeEur: number;
  /** Stückzahl, die die Seite vor der Buchung zeigte; weicht der Bestand ab, wurde schon gebucht oder gepflegt. */
  sharesBefore: number;
}

/**
 * Bucht einen ausgeführten Auftrag. Der Einstand wächst um den Kaufpreis ohne Gebühr und sinkt beim Verkauf anteilig; war er
 * unbekannt, bleibt er es. Reicht der Barbestand nicht, steht er danach auf 0: Dann fehlte in der Anwendung eine Einzahlung.
 */
export function bookExecution(db: Database, portfolioId: number, order: Execution, now: Date): void {
  db.atomic(() => {
    const portfolio = db.portfolio(portfolioId)!;
    const held = db.holdings(portfolioId).get(order.stockId) ?? 0;
    if (!same(held, order.sharesBefore)) throw new BookingError("Der Bestand hat sich inzwischen geändert; prüfe ihn und buche neu.");
    if (order.action === "verkaufen" && order.shares > held + 1e-6)
      throw new BookingError("Mehr verkauft als gehalten; prüfe die Stückzahl.");
    const basis = decisionBasis(db, portfolio, order.stockId, order.action, now.toISOString().slice(0, 10));
    const costBefore = db.holdingCosts(portfolioId).get(order.stockId) ?? null;
    const volume = order.shares * order.priceEur;
    const buying = order.action === "kaufen";
    const after = buying ? held + order.shares : same(held, order.shares) ? 0 : held - order.shares;
    const cost = buying
      ? held === 0
        ? volume
        : costBefore === null
          ? null
          : costBefore + volume
      : after === 0 || costBefore === null
        ? null
        : (costBefore * after) / held;
    const cash = Math.max(0, round(portfolio.cashEur + (buying ? -volume : volume) - order.feeEur, 2));
    db.setHolding(portfolioId, order.stockId, round(after, 6));
    db.setHoldingCost(portfolioId, order.stockId, cost === null ? null : round(cost, 2));
    db.setCash(portfolioId, cash);
    const at = now.toISOString();
    db.touchHoldings(portfolioId, at);
    db.addOrder(portfolioId, {
      ...basis,
      proposedEur: basis.proposedEur ?? volume,
      stockId: order.stockId,
      at,
      action: order.action,
      status: "ausgeführt",
      shares: order.shares,
      priceEur: order.priceEur,
      feeEur: order.feeEur,
      note: "",
      undo: { shares: held, costEur: costBefore, cashDelta: round(cash - portfolio.cashEur, 2) },
    });
  });
}

/** Blendet einen Vorschlag aus, bis er sich deutlich ändert; ohne diesen Vorschlag gibt es nichts zu übergehen. */
export function skipOrder(db: Database, portfolioId: number, order: { stockId: string; action: Action; note: string }, now: Date): void {
  db.atomic(() => {
    const portfolio = db.portfolio(portfolioId)!;
    const { proposedEur, ...basis } = decisionBasis(db, portfolio, order.stockId, order.action, now.toISOString().slice(0, 10));
    if (proposedEur === null) throw new BookingError("Diesen Vorschlag gibt es nicht mehr.");
    db.addOrder(portfolioId, {
      ...basis,
      proposedEur,
      stockId: order.stockId,
      at: now.toISOString(),
      action: order.action,
      status: "übergangen",
      shares: null,
      priceEur: null,
      feeEur: null,
      note: order.note,
      undo: null,
    });
  });
}

/** Was bei wikifolio aufgegeben wurde, mit der Kennung der Order dort. */
export interface PlacedOrder {
  stockId: string;
  action: Action;
  shares: number;
  limitEur: number;
  validUntil: string;
  brokerOrderId: string;
}

/**
 * Hält eine bei wikifolio aufgegebene Order im Orderprotokoll fest. Am Bestand ändert sie nichts: Ausgeführt ist sie erst, wenn
 * der Kurs das Limit erreicht, und Stückzahl und Barbestand bringt der Abgleich mit.
 */
export function recordPlacedOrder(db: Database, portfolioId: number, order: PlacedOrder, now: Date): number {
  const portfolio = db.portfolio(portfolioId)!;
  const { proposedEur, ...basis } = decisionBasis(db, portfolio, order.stockId, order.action, now.toISOString().slice(0, 10));
  return db.addOrder(portfolioId, {
    ...basis,
    proposedEur: proposedEur ?? order.shares * order.limitEur,
    stockId: order.stockId,
    at: now.toISOString(),
    action: order.action,
    status: "aufgegeben",
    shares: order.shares,
    priceEur: null,
    feeEur: null,
    note: "",
    undo: null,
    limitEur: order.limitEur,
    validUntil: order.validUntil,
    brokerOrderId: order.brokerOrderId,
    brokerStatus: null,
  });
}

/** Stückzahl, die nach der Buchung im Bestand stand. */
const sharesAfter = (entry: OrderEntry) => entry.undo!.shares + (entry.action === "kaufen" ? (entry.shares ?? 0) : -(entry.shares ?? 0));

/** Stand des Portfolios, an dem sich entscheidet, ob ein Eintrag zurücknehmbar ist. */
export interface UndoState {
  holdings: ReadonlyMap<string, number>;
  cashEur: number;
  /** Alle Einträge des Orderprotokolls. */
  entries: readonly OrderEntry[];
}

/** Warum sich ein Eintrag nicht zurücknehmen lässt, als Satz; `null`, wenn es geht. Übergangenes geht immer. */
export function undoProblem(entry: OrderEntry, state: UndoState): string | null {
  if (entry.status === "übergangen") return null;
  if (entry.brokerOrderId !== null) return "Die Order lief über wikifolio; zurück geht sie nur dort.";
  if (entry.undo === null || !same(sharesAfter(entry), state.holdings.get(entry.stockId) ?? 0))
    return "Der Bestand hat sich seit der Buchung geändert; korrigiere ihn unter „Bestand pflegen“.";
  // Kauf, Verkauf, Kauf derselben Aktie: Die Stückzahl passt auch zur ersten Buchung, gemeint ist aber die letzte. Und wer den
  // Erlös eines Verkaufs schon ausgegeben hat, nimmt zuerst den Kauf zurück, sonst stünde danach zu viel Bargeld da.
  const later = state.entries.some((e) => e.id > entry.id && e.stockId === entry.stockId && e.status === "ausgeführt");
  if (later || round(state.cashEur - entry.undo.cashDelta, 2) < 0) return "Nimm zuerst die spätere Buchung zurück.";
  return null;
}

/** Nimmt einen Eintrag zurück: Stückzahl und Einstand wie davor, der Barbestand um den gebuchten Betrag. */
export function undoOrder(db: Database, portfolioId: number, entryId: number): void {
  db.atomic(() => {
    const entries = db.orders(portfolioId);
    const entry = entries.find((e) => e.id === entryId);
    if (!entry) return;
    const { cashEur } = db.portfolio(portfolioId)!;
    const problem = undoProblem(entry, { holdings: db.holdings(portfolioId), cashEur, entries });
    if (problem !== null) throw new BookingError(problem);
    if (entry.undo) {
      db.setHolding(portfolioId, entry.stockId, entry.undo.shares);
      db.setHoldingCost(portfolioId, entry.stockId, entry.undo.costEur);
      db.setCash(portfolioId, round(cashEur - entry.undo.cashDelta, 2));
    }
    db.deleteOrder(portfolioId, entry.id);
  });
}
