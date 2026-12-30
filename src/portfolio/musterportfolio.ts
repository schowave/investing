// Musterportfolio (GLOSSARY): ein Portfolio ohne echtes Geld, das den Vorschlägen seiner Strategie selbst folgt. Vor jedem
// Tagesstand bucht es Splits und Dividenden, die noch nicht gebucht sind, danach setzt es die Käufe und Verkäufe des Orderzettels zum letzten
// Kurs um, ohne Kosten, Steuern und mit Bruchstücken, damit sich Strategien im Lauf nebeneinander zeigen (Spezifikation 6).

import { inMajorUnit } from "../data/currency.ts";
import type { Database, Portfolio } from "../data/db.ts";
import type { PortfolioView } from "./portfolioView.ts";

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
    // Fällt der Titel aus dem Ziel, löst der Verkauf die Position ganz auf: Der Erlös ist ihr Wert, nicht der gerundete Vorschlag.
    const amount = row.targetWeight > 0 ? Math.min(-row.changeEur, row.shares * row.priceEur!) : row.shares * row.priceEur!;
    const after = row.targetWeight > 0 ? row.shares - amount / row.priceEur! : 0;
    cash += amount;
    if (after > 0) shares.set(row.id, after);
    else shares.delete(row.id);
    trades.push({ id: row.id, action: "verkaufen", before: row.shares, after, amountEur: -amount });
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

/** Was ein früherer Tagesstand eines Musterportfolios für die Buchung festhält. */
export interface BookingState {
  date: string;
  /** Stückzahlen nach dem Handel des Tages; fehlt bei Tagesständen ohne diese Angabe. */
  sharesAfter: Record<string, number> | null;
  /**
   * Schon gebuchte Splits und Dividenden (`split:<id>:<tag>`, `div:<id>:<tag>`), fortgeschrieben. Ohne Betrag im Schlüssel: Nach
   * einem Split lädt der Abgleich die Dividenden je heutiger Aktie neu, mit anderem Betrag (Schlüssel der Tabelle: Aktie und Tag).
   */
  booked: string[];
}

/** Liest den Buchungsstand aus den gespeicherten Tagesständen (beliebige Reihenfolge). */
export function bookingStates(snapshots: readonly { date: string; details: unknown }[]): BookingState[] {
  return snapshots
    .map(({ date, details }) => {
      const d = (details ?? {}) as { sharesAfter?: unknown; booked?: unknown };
      const sharesAfter = d.sharesAfter && typeof d.sharesAfter === "object" ? (d.sharesAfter as Record<string, number>) : null;
      const booked = Array.isArray(d.booked) ? d.booked.filter((k): k is string => typeof k === "string") : [];
      return { date, sharesAfter, booked };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Bucht für ein Musterportfolio alle Splits und Dividenden seit dem Start bis `until`, die noch nicht gebucht sind. Dividenden und
 * Splits kommen oft erst Wochen später in die Datenbank (mit den Abschlüssen); deshalb zählt nicht der Zeitraum seit dem letzten
 * Tagesstand, sondern was gebucht ist. Maßgeblich ist die Stückzahl am Ende des letzten Tagesstands vor dem Ereignis, umgerechnet
 * um die Splits vor dem Ereignis, die dieser Tagesstand noch nicht gebucht hatte (auch verspätet geladene); ohne diese Angabe der
 * Bestand vor dieser Buchung. Dividenden gibt die Datenquelle je heutiger Aktie an, deshalb zählen alle Splits ab dem Ex-Tag mit;
 * sie gehen (auch Sonderzahlungen) zum Wechselkurs des Ex-Tags in den Barbestand. Eine Dividende ohne Wechselkurs bleibt
 * ungebucht und kommt beim nächsten Lauf wieder dran. Ein Split erhöht die heutige Stückzahl um die damals gehaltenen Aktien mal
 * (Verhältnis − 1). Andere Portfolios bleiben unberührt.
 */
export function settleCorporateActions(
  db: Database,
  portfolio: Portfolio,
  history: readonly BookingState[],
  until: string,
): CorporateActions & { booked: string[] } {
  const booked = new Set(history.at(-1)?.booked ?? []);
  const result = { dividendsEur: 0, splits: [] as CorporateActions["splits"], booked: [...booked] };
  if (portfolio.source !== "muster") return result;
  const start = portfolio.startedOn ?? history[0]?.date ?? until;
  const shares = db.holdings(portfolio.id);
  // Ohne festgehaltene Stückzahlen gilt der Bestand vor dieser Buchung, Stand des letzten Tagesstands.
  const original = new Map(shares);
  const ids = new Set([...shares.keys(), ...history.flatMap((h) => Object.keys(h.sharesAfter ?? {}))]);
  const lastBooked = new Set(history.at(-1)?.booked ?? []);
  for (const id of ids) {
    const priceCurrency = db.stock(id)?.priceCurrency ?? "EUR";
    const splits = db.splits(id).filter((s) => s.ratio > 0 && s.ratio !== 1 && s.date > start && s.date <= until);
    // Die Stückzahl wächst erst, wenn der letzte Kurs vom Tag des Splits oder später ist: Bis dahin bewertet der Tagesstand
    // mit dem Kurs vor dem Split, und mehr Stück zu diesem Kurs blähten Wert und Gewichte auf. Ohne Kurs am Tag selbst.
    const priced = db.latestPrice(id)?.date ?? until;
    const splitKey = (split: { date: string }) => `split:${id}:${split.date}`;
    /** Splits vor `date`, die in Stückzahlen mit diesem Buchungsstand noch nicht stecken. */
    const missingFactor = (date: string, alreadyBooked: ReadonlySet<string>) =>
      splits.filter((s) => s.date < date && !alreadyBooked.has(splitKey(s))).reduce((f, s) => f * s.ratio, 1);
    /** Damals gehaltene Aktien in Stück des Ereignistags (alle Splits davor eingerechnet). */
    const heldAt = (date: string) => {
      const state = history.filter((h) => h.date < date).at(-1);
      return state?.sharesAfter
        ? (state.sharesAfter[id] ?? 0) * missingFactor(date, new Set(state.booked))
        : (original.get(id) ?? 0) * missingFactor(date, lastBooked);
    };
    for (const split of splits.filter((s) => s.date <= priced)) {
      const key = splitKey(split);
      if (booked.has(key)) continue;
      booked.add(key);
      const count = heldAt(split.date);
      if (count <= 0) continue;
      shares.set(id, (shares.get(id) ?? 0) + count * (split.ratio - 1));
      result.splits.push({ id, date: split.date, ratio: split.ratio });
    }
    for (const payment of db.dividends(id) ?? []) {
      const key = `div:${id}:${payment.date}`;
      if (payment.date <= start || payment.date > until || booked.has(key)) continue;
      // In heutigen Aktien: damals gehalten mal alle Splits ab dem Ex-Tag.
      const count = heldAt(payment.date) * splits.filter((s) => s.date >= payment.date).reduce((f, s) => f * s.ratio, 1);
      if (count <= 0) {
        booked.add(key);
        continue;
      }
      const paid = inMajorUnit(payment, priceCurrency);
      const perEur = db.fxRateOn(paid.currency, payment.date);
      if (!perEur) continue;
      booked.add(key);
      result.dividendsEur += (count * paid.value) / perEur;
    }
  }
  result.booked = [...booked];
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
