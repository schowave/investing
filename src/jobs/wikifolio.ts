// Abgleich der eigenen Wikifolios (Bestandsquelle wikifolio): Bargeld und Stückzahlen übernehmen, Positionen über die ISIN
// zuordnen (fehlende ISINs schlägt er beim Anbieter nach), das Anlageuniversum höchstens einmal je Woche laden
// (Strategie 7.1, Spezifikation 4).

import type { Portfolio, UnmatchedPosition } from "../data/db.ts";
import { backfillIsins, type Listing, listingsFor, pickListing } from "../data/listings.ts";
import { type WikifolioCredentials, type WikifolioPosition, WikifolioSession } from "../data/wikifolio.ts";
import { germanNumber } from "../numbers.ts";
import { settleOrder, waitingOrders } from "../portfolio/brokerOrders.ts";
import { type JobContext, type JobResult, reason } from "./context.ts";
import { resolveIsins } from "./isinLookup.ts";

/** So alt darf das gespeicherte Anlageuniversum werden, bevor der Abgleich es neu lädt (kostet Hunderte Abrufe). */
export const UNIVERSE_MAX_AGE_DAYS = 7;

export interface MatchedPositions {
  /** Stückzahlen je Aktie. */
  holdings: Map<string, number>;
  unmatched: UnmatchedPosition[];
}

/**
 * Ordnet die Positionen eines Wikifolios den Aktien der Datenbank zu; bei mehreren Notizen einer ISIN wie bei der comdirect
 * (`pickListing`). Ohne passende Aktie bleibt die Position nicht zugeordnet und zählt mit ihrem Einstandswert zu den
 * sonstigen Anlagen.
 */
export function matchPositions(
  positions: readonly WikifolioPosition[],
  listings: ReadonlyMap<string, readonly Listing[]>,
  held: ReadonlyMap<string, number>,
): MatchedPositions {
  const holdings = new Map<string, number>();
  const unmatched = new Map<string, UnmatchedPosition>();
  for (const position of positions) {
    if (!(position.quantity > 0)) continue;
    const found = listings.get(position.isin);
    if (found?.length) {
      const id = pickListing(found, held);
      holdings.set(id, (holdings.get(id) ?? 0) + position.quantity);
      continue;
    }
    const value = position.averagePurchasePrice === null ? null : position.averagePurchasePrice * position.quantity;
    const known = unmatched.get(position.isin);
    unmatched.set(position.isin, {
      isin: position.isin,
      quantity: (known?.quantity ?? 0) + position.quantity,
      valueEur: known && known.valueEur === null ? null : value === null ? null : (known?.valueEur ?? 0) + value,
    });
  }
  return { holdings, unmatched: [...unmatched.values()] };
}

const ageInDays = (from: string, now: Date) => (now.getTime() - Date.parse(from)) / 86_400_000;

/** Schlüssel je Nutzer (src/data/credentials.ts); ein fester Wert gilt für alle. */
export type WikifolioKeys = WikifolioCredentials | null | ((userId: number) => WikifolioCredentials | null);

export interface WikifolioSyncOptions {
  credentials: WikifolioKeys;
  now: Date;
  /** Nur dieses Portfolio (Knopf auf der Portfolioseite); sonst alle mit Bestandsquelle wikifolio. */
  portfolioId?: number;
  /** Anlageuniversum unabhängig vom Alter neu laden. */
  reloadUniverse?: boolean;
}

/**
 * Sieht nach, was aus den Orders wurde, die die Anwendung aufgegeben hat (Spezifikation 6.4). Ein Fehler bei einer Order hält
 * weder die anderen noch den Bestand auf: Sie bleibt als wartend stehen und wird beim nächsten Abgleich wieder gefragt.
 */
async function settleOrders(ctx: JobContext, session: WikifolioSession, portfolio: Portfolio & { wikifolio: string }): Promise<void> {
  for (const entry of waitingOrders(ctx.db.orders(portfolio.id))) {
    if (!entry.brokerOrderId) continue;
    try {
      const state = await session.limitOrder(entry.brokerOrderId);
      settleOrder(ctx.db, portfolio.id, entry, state);
      ctx.log(`ok     ${portfolio.wikifolio.padEnd(12)} Order ${entry.action} ${entry.stockId}: ${state.status}`);
    } catch (error) {
      ctx.log(`fehlt  ${portfolio.wikifolio.padEnd(12)} Order ${entry.action} ${entry.stockId}: ${reason(error)}`);
    }
  }
}

async function syncOne(
  ctx: JobContext,
  session: WikifolioSession,
  portfolio: Portfolio & { wikifolio: string },
  options: WikifolioSyncOptions,
): Promise<void> {
  // Erst die Orders, dann der Bestand: So steht eine ausgeführte Order nie mit dem Bestand von vor ihr auf der Seite.
  await settleOrders(ctx, session, portfolio);
  const snapshot = await session.wikifolio(portfolio.wikifolio);
  if (snapshot.baseCurrency !== "EUR") throw new Error(`Basiswährung ${snapshot.baseCurrency}, erwartet EUR`);
  // Leere Positionen zählen nicht zum Bestand und kosten deshalb keinen Abruf.
  const isins = [...new Set(snapshot.positions.filter((p) => p.quantity > 0).map((p) => p.isin))];
  const lookup = await resolveIsins(ctx.db, isins, { token: ctx.token, fetchFn: ctx.fetchFn, source: "Wikifolio", run: "Abgleich" });
  if (lookup.found.length) ctx.log(`ISIN beim Anbieter gefunden: ${lookup.found.join(", ")}`);
  for (const warning of lookup.warnings) ctx.log(warning);
  const listings = listingsFor(ctx.db, isins);
  const { holdings, unmatched } = matchPositions(snapshot.positions, listings, ctx.db.holdings(portfolio.id));
  ctx.db.replaceWithWikifolio(portfolio.id, {
    cashEur: snapshot.cash,
    holdings,
    unmatched,
    syncedAt: options.now.toISOString(),
  });
  ctx.log(
    `ok     ${portfolio.wikifolio.padEnd(12)} ${snapshot.status}, bar ${germanNumber(snapshot.cash, 2)} €, ${holdings.size} Positionen${
      unmatched.length ? `, nicht zugeordnet: ${unmatched.map((u) => u.isin).join(", ")}` : ""
    }`,
  );

  const tradable = ctx.db.tradable(portfolio.id);
  if (options.reloadUniverse || !tradable || ageInDays(tradable.loadedAt, options.now) >= UNIVERSE_MAX_AGE_DAYS) {
    const universe = await session.underlyings(portfolio.wikifolio, { onPage: ctx.progress });
    const byIsin = ctx.db.stocksByIsin();
    const stockIds = [...universe].flatMap((isin) => (byIsin.get(isin) ?? []).map((s) => s.id));
    ctx.db.setTradable(portfolio.id, stockIds, options.now.toISOString(), universe.size);
    ctx.log(`ok     ${portfolio.wikifolio.padEnd(12)} Anlageuniversum: ${universe.size} ISINs, davon ${stockIds.length} Notizen bekannt`);
  }
}

/**
 * Gleicht alle (oder ein) Portfolio mit Bestandsquelle wikifolio ab, je Nutzer mit dessen Schlüsseln in einer eigenen Sitzung.
 * Ein Fehler bei einem Wikifolio oder Nutzer hält die anderen nicht auf.
 */
export async function syncWikifolios(ctx: JobContext, options: WikifolioSyncOptions): Promise<JobResult> {
  const portfolios = ctx.db
    .portfolios()
    .filter((p): p is Portfolio & { wikifolio: string } => p.wikifolio !== null)
    .filter((p) => options.portfolioId === undefined || p.id === options.portfolioId);
  if (portfolios.length === 0) return { summary: "kein Portfolio mit Bestandsquelle wikifolio", ok: true };
  const keys = options.credentials;
  const keysFor = typeof keys === "function" ? keys : () => keys;
  const byUser = Map.groupBy(portfolios, (p) => p.userId);
  const withKeys = [...byUser].flatMap(([userId, own]) => {
    const credentials = keysFor(userId);
    if (!credentials)
      ctx.log(`Schlüssel für wikifolio fehlen bei Nutzer ${userId}; ${own.length} Wikifolio(s) behalten ihren letzten Stand.`);
    return credentials ? [{ credentials, own }] : [];
  });
  if (withKeys.length === 0) return { summary: "wikifolio übersprungen, Schlüssel fehlen", ok: true };

  const added = backfillIsins(ctx.db, [...ctx.db.stocks().map((s) => s.id), ...ctx.db.heldStockIds()]);
  if (added > 0) ctx.log(`ISIN aus gespeicherten Abschlüssen ergänzt: ${added} Titel`);

  let failed = 0;
  const done: string[] = [];
  for (const { credentials, own } of withKeys) {
    let session: WikifolioSession;
    try {
      session = await WikifolioSession.open(credentials, ctx.fetchFn);
    } catch (error) {
      failed += own.length;
      ctx.log(`fehlt  Anmeldung bei wikifolio: ${reason(error)}`);
      continue;
    }
    try {
      for (const portfolio of own) {
        try {
          await syncOne(ctx, session, portfolio, options);
          done.push(portfolio.name);
        } catch (error) {
          failed++;
          ctx.log(`fehlt  ${portfolio.wikifolio.padEnd(12)} ${reason(error)}`);
        }
      }
    } finally {
      await session.close();
    }
  }
  return {
    summary: `${done.length} von ${portfolios.length} Wikifolios abgeglichen${failed ? `, ${failed} fehlgeschlagen` : ""}`,
    ok: failed === 0,
  };
}
