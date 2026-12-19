// Musterportfolio (GLOSSARY): ein Portfolio ohne echtes Geld, das den Vorschlägen seiner Strategie selbst folgt. Vor jedem
// Tagesstand bucht es Splits und Dividenden seit dem letzten, danach setzt es die Käufe und Verkäufe des Orderzettels zum letzten
// Kurs um, ohne Kosten, Steuern und mit Bruchstücken, damit sich Strategien im Lauf nebeneinander zeigen (Spezifikation 6).

import type { Database, Portfolio } from "../data/db.ts";
import type { PortfolioView } from "./portfolioView.ts";
import { MINOR_UNIT } from "./valuation.ts";

/** Startkapital, wenn beim Anlegen keines angegeben ist. */
export const DEFAULT_START_EUR = 100_000;

export interface FollowedTrade {
  id: string;
  action: "kaufen" | "verkaufen";
  /** Stückzahl vorher und nachher. */
  before: number;
  after: number;
  /** Betrag in Euro, positiv beim Kauf. */
  amountEur: number;
}

/**
 * Neue Stückzahlen und Barbestand, wenn die Vorschläge umgesetzt werden: erst die Verkäufe, dann die Käufe aus dem Bargeld. Reicht
 * das Bargeld nicht (Rundung, sonstige Anlagen), werden alle Käufe im selben Verhältnis gekürzt. Titel ohne Kurs bleiben, wie sie
 * sind. Reine Rechnung.
 */
export function proposedTrades(
  view: Pick<PortfolioView, "rows">,
  cashEur: number,
): { trades: FollowedTrade[]; shares: Map<string, number>; cashEur: number } {
  const shares = new Map(view.rows.filter((r) => r.shares > 0).map((r) => [r.id, r.shares]));
  const trades: FollowedTrade[] = [];
  let cash = cashEur;
  const priced = view.rows.filter((r) => r.priceEur !== null && r.priceEur > 0 && r.changeEur !== 0);
  for (const row of priced.filter((r) => r.action === "verkaufen")) {
    // Ein Verkauf löst die Position ganz auf; der Erlös ist ihr Wert, nicht der gerundete Vorschlag.
    const amount = row.shares * row.priceEur!;
    cash += amount;
    shares.delete(row.id);
    trades.push({ id: row.id, action: "verkaufen", before: row.shares, after: 0, amountEur: -amount });
  }
  const buys = priced.filter((r) => r.action === "kaufen" && r.changeEur > 0);
  const wanted = buys.reduce((sum, r) => sum + r.changeEur, 0);
  const scale = wanted > cash ? Math.max(0, cash) / wanted : 1;
  for (const row of buys) {
    const amount = row.changeEur * scale;
    if (!(amount > 0)) continue;
    const after = row.shares + amount / row.priceEur!;
    cash -= amount;
    shares.set(row.id, after);
    trades.push({ id: row.id, action: "kaufen", before: row.shares, after, amountEur: amount });
  }
  // Rundungsreste unter einem Cent nicht als negativen Barbestand stehen lassen.
  return { trades, shares, cashEur: Math.max(0, cash) };
}

export interface CorporateActions {
  /** Gutgeschriebene Dividenden in Euro (ohne Quellensteuer). */
  dividendsEur: number;
  /** Splits, um die die Stückzahl gewachsen ist. */
  splits: { id: string; date: string; ratio: number }[];
}

/**
 * Bucht für ein Musterportfolio, was zwischen `since` (ausschließlich) und `until` geschah: Splits vervielfachen die Stückzahl,
 * Dividenden (Ex-Tag im Zeitraum, auch Sonderzahlungen; mit der Stückzahl nach Splits, weil die Datenquelle die Beträge je Aktie
 * auf heutige Aktien umrechnet) gehen zum Wechselkurs des Tages in den Barbestand. Andere Portfolios bleiben unberührt.
 */
export function settleCorporateActions(db: Database, portfolio: Portfolio, since: string, until: string): CorporateActions {
  const result: CorporateActions = { dividendsEur: 0, splits: [] };
  if (portfolio.source !== "muster" || since >= until) return result;
  const shares = db.holdings(portfolio.id);
  for (const [id, before] of shares) {
    let count = before;
    for (const split of db.splits(id))
      if (split.date > since && split.date <= until && split.ratio > 0 && split.ratio !== 1) {
        count *= split.ratio;
        result.splits.push({ id, date: split.date, ratio: split.ratio });
      }
    shares.set(id, count);
    for (const payment of db.dividends(id) ?? []) {
      if (payment.date <= since || payment.date > until) continue;
      const minor = MINOR_UNIT[payment.currency.toUpperCase()];
      const perEur = db.latestFxRate(minor?.currency ?? payment.currency.toUpperCase());
      if (perEur) result.dividendsEur += (count * payment.value) / (minor?.divisor ?? 1) / perEur;
    }
  }
  if (result.splits.length > 0 || result.dividendsEur > 0)
    db.replaceHoldings(portfolio.id, { cashEur: portfolio.cashEur + result.dividendsEur, otherEur: portfolio.otherEur, shares });
  return result;
}

/** Setzt die Vorschläge eines Musterportfolios um; andere Portfolios bleiben unberührt. Liefert die Aufträge. */
export function followProposals(db: Database, portfolio: Portfolio, view: Pick<PortfolioView, "rows">): FollowedTrade[] {
  if (portfolio.source !== "muster") return [];
  const result = proposedTrades(view, portfolio.cashEur);
  if (result.trades.length === 0) return [];
  db.replaceHoldings(portfolio.id, { cashEur: result.cashEur, otherEur: portfolio.otherEur, shares: result.shares });
  return result.trades;
}
