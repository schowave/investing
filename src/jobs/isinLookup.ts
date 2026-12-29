// Fehlende ISINs beim Anbieter nachschlagen, damit ein Abgleich mit comdirect oder wikifolio gehaltene Titel erkennt
// (Spezifikation 4 und 6.1).

import { z } from "zod";
import type { Database } from "../data/db.ts";
import { type SearchHit, searchEodhd } from "../data/eodhdFundamentals.ts";
import { eodhdIdOf, pickYahooQuote, searchYahoo } from "../data/yahoo.ts";
import { isDailyLimit } from "./context.ts";
import { failedIsinsSince } from "./stockpile.ts";

/** Höchstens so viele ISINs schlägt ein Lauf bei EODHD nach (je ISIN ein Abruf). */
const MAX_ISIN_LOOKUPS = 60;
/** Eine ISIN, deren Aufnahme scheiterte, wird so lange nicht erneut angestoßen. */
const RETRY_IMPORT_DAYS = 30;

interface LookupOptions {
  /** Token für EODHD; ohne ihn wird nichts nachgeschlagen. */
  token: string | null;
  fetchFn?: typeof fetch;
  now?: () => number;
  /** Für die Hinweise: woher die ISINs kommen und wie der Lauf heißt. */
  source: "Depot" | "Wikifolio";
  run: "Abruf" | "Abgleich";
}

interface LookupResult {
  /** Notizen, die ihre ISIN neu bekommen haben. */
  found: string[];
  warnings: string[];
}

/** ISINs, deren Aufnahme in den letzten 30 Tagen scheiterte. */
export function recentlyFailedIsins(db: Database, now: number): Set<string> {
  return failedIsinsSince(db, new Date(now - RETRY_IMPORT_DAYS * 86_400_000).toISOString().slice(0, 10));
}

/** Je Suche bei EODHD höchstens so lange warten, und für alle Suchen zusammen höchstens so lange. */
const LOOKUP_TIMEOUT_MS = 10_000;
const LOOKUP_BUDGET_MS = 60_000;

/**
 * Notizen der Datenbank ohne ISIN, die zu den Treffern der Suche nach `isin` gehören. Eine Notiz, die schon eine ISIN hat,
 * behält sie: Sonst fände ein späterer Abruf sie unter der alten nicht mehr.
 *
 * Bei US-Titeln trifft die Suche zwar genau, die Antwort nennt aber keine ISIN. Dann zählt nur die US-Notiz oder eine, die
 * allein in der Datenbank steht: Unter den übrigen sind CEDEAR und CDR mit eigenem Bezugsverhältnis, nicht als solche erkennbar.
 */
function matchingListings(db: Database, isin: string, hits: readonly SearchHit[]): string[] {
  const exact = db.stockIdsWithoutIsin(hits.filter((hit) => hit.isin === isin).map((hit) => hit.symbol));
  if (exact.length > 0) return exact;
  const unnamed = db.stockIdsWithoutIsin(hits.filter((hit) => hit.isin === null).map((hit) => hit.symbol));
  const home = unnamed.filter((id) => id.endsWith(".US"));
  if (home.length > 0) return home;
  return unnamed.length === 1 ? unnamed : [];
}

/** Notiz ohne ISIN, die Yahoo an der Heimatbörse zu `isin` nennt. Steht genau sie nicht in der Datenbank, zählt keine andere. */
async function yahooListing(db: Database, isin: string, fetchFn: typeof fetch): Promise<string[]> {
  const quote = pickYahooQuote(isin, await searchYahoo(isin, fetchFn));
  return quote ? db.stockIdsWithoutIsin([eodhdIdOf(quote.symbol)]) : [];
}

/**
 * Schlägt ISINs einer Bestandsquelle (comdirect, wikifolio), die in der Datenbank fehlen, in der Symbolsuche von EODHD
 * nach. Liegt eine gefundene Notiz schon in der Datenbank und hat noch keine ISIN, bekommt sie diese: Die Stammdaten des Anbieters nennen
 * sie oft nicht (z. B. bei US-Aktien und Hinterlegungsscheinen), und ohne sie würde ein gehaltener Titel nicht erkannt.
 * Nennt EODHD keine vorhandene Notiz, entscheidet die Suche bei Yahoo. ISINs, deren Aufnahme kürzlich scheiterte oder schon eingestellt ist, bleiben aus.
 */
export async function resolveIsins(db: Database, isins: readonly string[], options: LookupOptions): Promise<LookupResult> {
  const now = options.now ?? Date.now;
  const skip = new Set([...recentlyFailedIsins(db, now()), ...queuedIsins(db)]);
  const known = db.stockIdsByIsin(isins);
  const unknown = [...new Set(isins)].filter((isin) => !known.has(isin) && !skip.has(isin));
  if (unknown.length === 0) return { found: [], warnings: [] };
  const { token } = options;
  if (!token) {
    return { found: [], warnings: [`Kein EODHD-Token: ${unknown.length} ISINs aus dem ${options.source} wurden nicht nachgeschlagen.`] };
  }
  const found: string[] = [];
  const warnings: string[] = [];
  if (unknown.length > MAX_ISIN_LOOKUPS) {
    warnings.push(
      `${unknown.length - MAX_ISIN_LOOKUPS} ISINs aus dem ${options.source} wurden nicht nachgeschlagen (höchstens ${MAX_ISIN_LOOKUPS} je ${options.run}).`,
    );
  }
  const base = options.fetchFn ?? fetch;
  const timed = ((url: string | URL | Request, init?: RequestInit) =>
    base(url, { ...init, signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS) })) as typeof fetch;
  const started = now();
  let failed = 0;
  let skipped = 0;
  let yahooFailed = 0;
  for (const [index, isin] of unknown.slice(0, MAX_ISIN_LOOKUPS).entries()) {
    if (now() - started > LOOKUP_BUDGET_MS) {
      skipped = Math.min(unknown.length, MAX_ISIN_LOOKUPS) - index;
      break;
    }
    try {
      let ids = matchingListings(db, isin, await searchEodhd(isin, token, timed));
      if (ids.length === 0) {
        try {
          ids = await yahooListing(db, isin, timed);
        } catch {
          yahooFailed++;
        }
      }
      for (const id of ids) {
        db.setIsin(id, isin);
        found.push(id);
      }
    } catch (error) {
      if (isDailyLimit(error)) {
        skipped = Math.min(unknown.length, MAX_ISIN_LOOKUPS) - index;
        warnings.push("Das Tageslimit bei EODHD ist erreicht.");
        break;
      }
      failed++;
    }
  }
  if (failed + skipped > 0) {
    warnings.push(
      `${failed + skipped} ISINs ließen sich bei EODHD nicht nachschlagen; sie zählen bis zum nächsten ${options.run} als sonstige Anlagen.`,
    );
  }
  if (yahooFailed > 0) warnings.push(`Yahoo antwortete bei ${yahooFailed} ISINs nicht; der nächste ${options.run} versucht es erneut.`);
  return { found, warnings };
}

const QueuedArgs = z.looseObject({ isins: z.array(z.string()) });

/** ISINs, die schon in einem offenen Lauf „Titel aufnehmen“ stehen. */
export function queuedIsins(db: Database): Set<string> {
  return new Set(db.activeJobs().flatMap((job) => (job.kind === "add-stocks" ? (QueuedArgs.safeParse(job.args).data?.isins ?? []) : [])));
}
