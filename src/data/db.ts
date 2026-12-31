// SQLite-Zugriff für Stammdaten, Kurse, Wechselkurse und Fundamentaldaten, über Drizzle (Schema: schema.ts).

import { DatabaseSync } from "node:sqlite";
import { gunzipSync, gzipSync } from "node:zlib";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  like,
  lte,
  max,
  ne,
  notInArray,
  or,
  type SQL,
  sql,
} from "drizzle-orm";
import { drizzle, type NodeSQLiteDatabase } from "drizzle-orm/node-sqlite";
import { STRATEGY_IDS } from "../strategies/ids.ts";
import { migrateDatabase } from "./migrate.ts";
import type { DataCheckNote, JudgementUsage, ModelCall } from "./schema.ts";
import * as t from "./schema.ts";
import { normalizeSector } from "./sector.ts";

export const FUNDAMENTAL_FIELDS = [
  "epsDiluted",
  "dividendPerShare",
  "shares",
  "repurchases",
  "issuance",
  "stockBasedCompensation",
  "revenue",
  "ebit",
  "totalAssets",
  "equity",
  "currentAssets",
  "currentLiabilities",
  "longTermDebt",
  "cash",
  "operatingCashFlow",
  "freeCashFlow",
  "netDebt",
  "interestExpense",
  "ebitda",
] as const;

export type FundamentalField = (typeof FUNDAMENTAL_FIELDS)[number];
/** Vermerk in `history_loaded`: Der letzte nächtliche Abruf der Abschlüsse brachte nichts (`markFundamentalsTried`). */
export const FUNDAMENTALS_TRIED_KIND = "fundamentals-tried";

export type FundamentalsSource = "eodhd" | "sec" | "csv" | "manuell" | "bericht";

export type FundamentalsYear = { fiscalYear: number } & Record<FundamentalField, number | null>;

export interface Stock {
  /** EODHD-Symbol, z. B. IMB.LSE. */
  id: string;
  name: string;
  sector: string;
  region: string;
  country: string;
  reportingCurrency: string;
  priceCurrency: string;
  /** 100, wenn der Kurs in einer Unterwährung notiert (Pence in London), sonst 1. */
  priceDivisor: number;
  foundedYear: number | null;
  /** Bank oder Versicherer: Risikofaktoren 2, 8 und 9 ohne Vorschlag. */
  isFinancial: boolean;
  /** Sektor nach GICS laut Anbieter; fehlt bei Titeln ohne Anbieterdaten. */
  gicSector?: string | null;
  /** Art des Wertpapiers laut Anbieter, z. B. "Common Stock"; `null`, wenn unbekannt. */
  securityType?: string | null;
  /** Letzter Kurstag eines eingestellten Titels; nur der Rückblick (`includeDelisted`) kennt solche Titel. */
  delistedOn?: string | null;
  /** ISIN laut Anbieter; `null`, solange sie nicht aus den Abschlüssen gelesen ist. */
  isin?: string | null;
  /** Quelle von Kursen, Dividenden und Splits; ohne Angabe EODHD. */
  source?: StockSource;
  /** Kürzel bei Yahoo Finance, nur bei `source` "yahoo". */
  yahooSymbol?: string | null;
  /** Aktienzahl der Notiz laut Kennzahlen des Anbieters und das Quartal dazu; Gegenprobe (`dataStatus.ts`). */
  providerShares?: number | null;
  providerQuarter?: string | null;
  /** Ende des letzten Geschäftsjahrs mit Abschluss. */
  lastReport?: string | null;
}

/** Herkunft eines Prüfvermerks (`data_checks`). */
export type DataCheckSource = "sec" | "hand" | "gemini" | "quartal";
type DataCheckState = "bestätigt" | "widersprüchlich" | "offen";

export interface DataCheck {
  state: DataCheckState;
  /** ISO-Zeitpunkt. */
  checkedAt: string;
  /** Geschäftsjahr oder Quartalsende, für das der Vermerk gilt. */
  period: string;
  shares: number | null;
  dividend: number | null;
  note: DataCheckNote;
}

/** Datenquelle eines Titels: EODHD oder, für Titel, die EODHD nicht führt, Yahoo Finance (Spezifikation 4.1). */
type StockSource = "eodhd" | "yahoo";

export interface Price {
  date: string;
  /** Schlusskurs in der Hauptwährung (bereits durch den Divisor geteilt). */
  close: number;
}

/** Schlüssel der Anleiherendite in den Bezugsgrößen. */
export const BOND_KEY = "bond:EUR10Y";

/** Art eines Portfolios und damit Herkunft seines Bestands; ein Musterportfolio folgt den Vorschlägen selbst (GLOSSARY). */
export const PORTFOLIO_SOURCES = ["hand", "comdirect", "wikifolio", "muster"] as const;
export type PortfolioSource = (typeof PORTFOLIO_SOURCES)[number];

export interface Portfolio {
  id: number;
  /** Besitzer (`User.id`). */
  userId: number;
  name: string;
  /** Kennung der Strategie (`src/strategies`); eine unbekannte ergibt dort die Standardstrategie. */
  strategy: string;
  /** Profil der Strategie; passt es nicht zu ihr, gilt ihr erstes. */
  profile: string;
  source: PortfolioSource;
  /** Barbestand in Euro. */
  cashEur: number;
  /** Musterportfolio: Startkapital in Euro und Tag des Starts; sonst `null`. */
  startEur: number | null;
  startedOn: string | null;
  /** Wert der Anlagen, die die Strategie nicht bewertet (Fonds, Anleihen, ETF), in Euro. */
  otherEur: number;
  /** Depot bei der comdirect, aus dem der Bestand übernommen wird. */
  comdirectDepotId: string | null;
  /** Symbol des eigenen Wikifolios (nur bei `source` "wikifolio"); `null`, solange keins eingetragen ist. */
  wikifolio: string | null;
  /** Letzter erfolgreicher Abgleich mit wikifolio (ISO-Zeitpunkt). */
  syncedAt: string | null;
  /** Kandidaten des Zielportfolios: die Watchlist oder nur die gehaltenen Titel. */
  selection: PortfolioSelection;
  /** Wann der Nutzer den Bestand zuletzt bestätigt hat (gespeichert, übernommen oder einen Auftrag gebucht; ISO-Zeitpunkt). */
  confirmedAt: string | null;
  /** So viele neue Kandidaten nimmt „Kandidaten vorbereiten“ je Nacht auf (Spezifikation 6.7); 0 heißt aus. */
  autoCandidates: number;
}

/** Stand einer Position vor einer Buchung; damit nimmt „Rückgängig“ sie zurück. */
interface OrderUndo {
  shares: number;
  costEur: number | null;
  /** Um so viel hat die Buchung den Barbestand geändert. */
  cashDelta: number;
}

/** Eintrag im Orderprotokoll (Spezifikation 6.4). */
export interface OrderEntry {
  id: number;
  stockId: string;
  at: string;
  action: "kaufen" | "verkaufen";
  /**
   * „aufgegeben“: Die Order liegt bei wikifolio und wartet auf ihr Limit; der Abgleich macht daraus „ausgeführt“ oder
   * „verfallen“ (gelöscht, abgelehnt, abgelaufen).
   */
  status: "ausgeführt" | "übergangen" | "aufgegeben" | "verfallen";
  proposedEur: number;
  shares: number | null;
  priceEur: number | null;
  feeEur: number | null;
  note: string;
  metric: number | null;
  rank: number | null;
  strategy: string;
  strategyVersion: string;
  undo: OrderUndo | null;
  /** Nur Orders bei wikifolio: Limit je Stück, letzter Tag der Gültigkeit, Kennung und Zustand dort. */
  limitEur: number | null;
  validUntil: string | null;
  brokerOrderId: string | null;
  brokerStatus: string | null;
}

/** Felder, die nur eine bei wikifolio aufgegebene Order trägt. */
type BrokerFields = "limitEur" | "validUntil" | "brokerOrderId" | "brokerStatus";

/** Titelwunsch eines Nutzers (Spezifikation 6.3), mit seinem Namen. */
export interface StockRequest {
  id: number;
  userId: number;
  name: string;
  query: string;
  createdAt: string;
  status: "offen" | "aufgenommen" | "abgelehnt";
  decidedAt: string | null;
}

/** Position eines Wikifolios oder comdirect-Depots ohne passende Aktie in der Datenbank. */
export interface UnmatchedPosition {
  /** ISIN; ohne ISIN „WKN <wkn>“. */
  isin: string;
  /** Name laut Bank; wikifolio nennt keinen. */
  name?: string | null;
  quantity: number;
  /** Wert in Euro (wikifolio: Einstand, comdirect: Kurswert); `null`, wenn keiner genannt ist. */
  valueEur: number | null;
}

/** Bestand eines Wikifolios, wie der Abgleich ihn übernimmt. */
export interface WikifolioState {
  cashEur: number;
  /** Stückzahlen je Aktie. */
  holdings: ReadonlyMap<string, number>;
  unmatched: readonly UnmatchedPosition[];
  syncedAt: string;
}

export type PortfolioSelection = "watchlist" | "bestand";

/** Herkunft der Werte von Hand eines Titels im Datenvorrat (`assessmentSources`). */
export type AssessmentSource = "opus" | "hand" | "haiku" | "gemini" | "claude" | "jev" | "vorschlag";

/**
 * Anfang der Notizen, die Modelle und Einstufer (Gemini, Claude, Jev) an Werte von Hand schreiben; daran erkennt die Anwendung ihre Herkunft. Opus wird nur am
 * Wort erkannt, weil ältere Notizen auch „Opus: …“ lauten.
 */
export const MODEL_NOTE = {
  opus: "Opus-Einschätzung",
  haiku: "Haiku-Einschätzung",
  gemini: "Gemini-Vorschlag",
  claude: "Claude-Vorschlag",
  jev: "Jev-Vorschlag",
} as const;
const OPUS_MARK = "Opus";

/** Wer einen Wert von Hand gesetzt hat, an seiner Notiz erkannt: Opus, Haiku (Vorfilter), ein übernommener Vorschlag des Einstufers, oder ein Mensch. */
export function sourceOfNote(note: string): Exclude<AssessmentSource, "vorschlag"> {
  if (note.startsWith(OPUS_MARK)) return "opus";
  if (note.startsWith(MODEL_NOTE.haiku)) return "haiku";
  if (note.startsWith(MODEL_NOTE.gemini)) return "gemini";
  if (note.startsWith(MODEL_NOTE.claude)) return "claude";
  if (note.startsWith(MODEL_NOTE.jev)) return "jev";
  return "hand";
}

export interface StockSearchHit {
  stock: Stock;
  /** Anzahl gespeicherter Geschäftsjahre. */
  fiscalYears: number;
}

/** Vorläufige Bewertung eines Titels aus den Vorschlägen, ohne Verlauf. */
/** Jüngstes Geschäftsjahr, dessen Abschluss vorliegen sollte: ab Juni das Vorjahr, davor das Jahr davor. */
export function expectedFiscalYear(today: string): number {
  const year = Number(today.slice(0, 4));
  return Number(today.slice(5, 7)) >= 6 ? year - 1 : year - 2;
}

export interface ScreeningFilter {
  region?: string;
  /** Risikowert höchstens. */
  maxRisk?: number;
  maxReturn?: number;
  /** Suche in Name, Symbol und ISIN. */
  query?: string;
  includeImplausible?: boolean;
  /**
   * Nur Titel mit Werten von Hand („bewertet“), nur mit Opus-Einschätzung („opus“), nur mit Haiku-Einschätzung und ohne Opus
   * („haiku“, vom Vorfilter) oder nur ohne Werte von Hand („offen“).
   */
  assessed?: "bewertet" | "opus" | "haiku" | "offen";
  /** Nur Titel, die nicht auf der Watchlist dieser Strategie stehen. */
  outsideWatchlist?: string;
  /** Wessen Watchlist `outsideWatchlist` meint; ohne Angabe die aller Nutzer. */
  user?: number;
}

/** Warum für einen Titel keine innere Rendite gerechnet werden kann. */
/** Titel einer Börse aus einem Sitzland. */
export interface CoverageRow {
  /** Endung des Symbols, z. B. LSE. */
  exchange: string;
  region: string;
  /** ISO-Code des Sitzlands; leer, wenn unbekannt. */
  country: string;
  stocks: number;
  /** Davon mit innerer Rendite und plausiblen Zahlen. */
  rated: number;
}

export type RatingGap = "kurs-nicht-abrufbar" | "kein-kurs" | "rueckfluss-fehlt" | "rueckfluss-null" | "wachstum-fehlt" | "keine-loesung";

/** Eine Position im Zielportfolio des Vorwärtsprotokolls. */
export interface ForwardLogRow {
  stockId: string;
  weight: number;
  innerReturn: number;
  riskScore: number;
  priceEur: number;
}

/** Wozu ein Eintrag des Vorwärtsprotokolls gehört: Strategie und die Versionen, nach denen er entstand. */
export interface ForwardStamp {
  strategy: string;
  calcVersion: number;
  strategyVersion: string;
}

export interface ForwardLogEntry extends ForwardLogRow {
  strategy: string;
  date: string;
  arm: string;
  profile: string;
  calcVersion: number;
  /** Version der Strategie (`docs/strategien/rueckflussrendite/STRATEGIE.md`), nach der der Eintrag entstand. */
  strategyVersion: string;
}

/** Ein Rangplatz in der Rangliste des Vorwärtsprotokolls. */
export interface ForwardRankingRow {
  rank: number;
  stockId: string;
  innerReturn: number;
  riskScore: number;
  sector: string;
  region: string;
  priceEur: number;
}

export interface ForwardRankingEntry extends ForwardRankingRow {
  strategy: string;
  date: string;
  arm: string;
  calcVersion: number;
  strategyVersion: string;
}

export interface ScreeningRow {
  stockId: string;
  date: string;
  priceDate: string | null;
  /** Kurs in Berichtswährung. */
  price: number | null;
  payoutLevel: number | null;
  growth: number | null;
  /** Summe der gesetzten Risikofaktoren (Untergrenze). */
  riskScore: number;
  innerReturn: number | null;
  /** Zahlen passen nicht zum Kurs (z. B. Hinterlegungsschein mit anderem Verhältnis). */
  implausible: boolean;
}

/** Titel zum Anlegen; `watched: true` setzt ihn auf die Watchlist jeder Strategie (Beispieldaten, Tests). */
export type NewStock = Stock & { watched?: boolean };

/** Kennzahl einer Strategie für einen Titel im Datenvorrat (`Strategy.score`). */
export interface StrategyScreeningRow {
  stockId: string;
  metric: number | null;
  doubtful: string | null;
}

export interface ManualInput {
  key: string;
  value: number;
  note: string;
  updatedAt: string;
}

export interface StoredValuation {
  complete: boolean;
  /** Kurs je Aktie in Berichtswährung. */
  price: number | null;
  riskScore: number;
  innerReturn: number | null;
  innerReturnCautious: number | null;
  innerReturnOptimistic: number | null;
  /** Geltende Eingaben, Vorschläge und Hinweise zum Nachvollziehen. */
  details: unknown;
}

/** Vorschläge des Einstufers (Gemini oder Jev) für die Urteilsfaktoren einer Aktie, mit den Belegen dazu. */
export interface StoredJudgement {
  createdAt: string;
  /** Modell des Einstufers, z. B. „gemini-3.8-flash“ oder „jev-latest“. */
  judgeModel: string;
  /** `null`, wenn ohne Recherche im Netz eingestuft wurde. */
  researchModel: string | null;
  research: string | null;
  /** Tag der Recherche (YYYY-MM-DD); bei Urteilen von vor dieser Spalte `null`, dann gilt `createdAt`. */
  researchedAt: string | null;
  /** Quellen der Recherche und, mit `kind: "sec"`, die Mitteilungen an die SEC (`pageAge` ist dann das Datum). */
  sources: { url: string; title: string; pageAge: string | null; kind?: "sec" }[];
  /** Je Faktor (z. B. "forecast"): Abzug, Sicherheit und Wahrscheinlichkeit je Stufe; bei Gemini auch Begründung und Belege. */
  proposals: Record<
    string,
    {
      value: number;
      confidence: number;
      probabilities: Record<string, number>;
      reason?: string;
      evidence?: { fact: string; date: string | null; source: string | null }[];
    }
  >;
  /** Fassung der Stufen, nach der eingestuft wurde (`LEVELS_VERSION` in `src/strategies/rueckflussrendite/judgement/factors.ts`). */
  levelsVersion: number;
  /** Gemessener Verbrauch; fehlt bei älteren Urteilen und bei Jev. */
  usage?: JudgementUsage | null;
}

type JobStatus = "queued" | "running" | "done" | "failed" | "cancelled";

/** Ein Hintergrundlauf aus der Warteschlange (src/jobs/). */
export interface Job {
  id: number;
  kind: string;
  args: unknown;
  status: JobStatus;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  cancelRequested: boolean;
  progressDone: number | null;
  progressTotal: number | null;
  log: string;
  summary: string | null;
}

/** Schlüssel der Einstellung für den nächtlichen Abgleich. */
const AUTO_SYNC = "auto-sync";

const toJob = (row: typeof t.jobs.$inferSelect): Job => ({ ...row, status: row.status as JobStatus });

export const toColumn = (field: string) => field.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

/** Wert der neuen Zeile in `ON CONFLICT … DO UPDATE SET`. */
const excluded = (column: { name: string }) => sql.raw(`excluded."${column.name}"`);

/** Muster für LIKE: Teilwort, Platzhalterzeichen der Eingabe gelten wörtlich (mit ESCAPE '\'). */
const containing = (query: string) => `%${query.trim().replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
const likeEscaped = (column: SQL.Aliased | typeof t.stocks.name | typeof t.stocks.id | typeof t.stocks.isin, pattern: string) =>
  sql`${column} LIKE ${pattern} ESCAPE '\\'`;

type StockRow = typeof t.stocks.$inferSelect;
type PortfolioRow = typeof t.portfolios.$inferSelect;

function toStock(r: StockRow): Stock {
  return {
    id: r.id,
    name: r.name,
    // Einheitlich, damit die Höchstgrenze je Branche nicht an Namensvarianten vorbeiläuft (sector.ts).
    sector: normalizeSector(r.sector, r.gicSector),
    region: r.region,
    country: r.country,
    reportingCurrency: r.reportingCurrency,
    priceCurrency: r.priceCurrency,
    priceDivisor: r.priceDivisor,
    foundedYear: r.foundedYear,
    isFinancial: r.isFinancial,
    gicSector: r.gicSector,
    securityType: r.securityType,
    delistedOn: r.delistedOn,
    isin: r.isin,
    source: r.source === "yahoo" ? "yahoo" : "eodhd",
    yahooSymbol: r.yahooSymbol,
    providerShares: r.providerShares,
    providerQuarter: r.providerQuarter,
    lastReport: r.lastReport,
  };
}

function toPortfolio(r: PortfolioRow): Portfolio {
  return {
    id: r.id,
    userId: r.userId,
    name: r.name,
    strategy: r.strategy,
    profile: r.profile,
    source: PORTFOLIO_SOURCES.find((source) => source === r.source) ?? "hand",
    cashEur: r.cashEur,
    startEur: r.startEur,
    startedOn: r.startedOn,
    otherEur: r.otherEur,
    comdirectDepotId: r.comdirectDepotId,
    selection: r.selection === "bestand" ? "bestand" : "watchlist",
    wikifolio: r.wikifolio,
    syncedAt: r.syncedAt,
    confirmedAt: r.confirmedAt,
    autoCandidates: r.autoCandidates,
  };
}

/** Der erste Nutzer: ihm gehören die Daten aus der Zeit vor den Nutzern (ADR 0003); Vorgabe für Abgleich und Tests. */
export const FIRST_USER_ID = 1;

const SEEN_EVERY_MS = 5 * 60 * 1000;

export interface User {
  id: number;
  /** Adresse aus dem Token von Cloudflare Access; `null` beim ersten Nutzer, bis sich ein Verwalter anmeldet. */
  email: string | null;
  name: string;
  createdAt: string;
  lastSeenAt: string | null;
}

/** Anfrage eines Nutzers nach mehr Läufen (Spezifikation 6.2), mit seinem Namen. */
export interface RunRequest {
  id: number;
  userId: number;
  name: string;
  reason: string;
  createdAt: string;
  status: "offen" | "freigegeben" | "abgelehnt";
  /** Zusätzliche Läufe im Monat `month`. */
  granted: number;
  /** Dauerhaft neues Kontingent, falls so entschieden. */
  newLimit: number | null;
  month: string | null;
  decidedAt: string | null;
}

/** Ein Nutzer mit dem Umfang seiner Daten (Seite „Nutzer“). */
export interface UserOverview extends User {
  portfolios: number;
  watched: number;
}

const GZIP_MAGIC = [0x1f, 0x8b];
const isGzip = (body: Uint8Array) => body[0] === GZIP_MAGIC[0] && body[1] === GZIP_MAGIC[1];

/** Urteil einer Rückmeldung zu einem Szenario. */
export const FEEDBACK_VERDICTS = ["passt", "passt-nicht", "fehlt"] as const;
export type FeedbackVerdict = (typeof FEEDBACK_VERDICTS)[number];
/** offen; übernommen (eingearbeitet), abgelehnt (mit Begründung) oder beantwortet (Frage geklärt, nichts zu ändern). */
export const FEEDBACK_STATUSES = ["offen", "uebernommen", "abgelehnt", "beantwortet"] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export interface NewScenarioFeedback {
  strategy: string;
  feature: string;
  scenario: string | null;
  version: string;
  author: string;
  verdict: FeedbackVerdict;
  text: string;
}

export interface ScenarioFeedback extends NewScenarioFeedback {
  id: number;
  createdAt: string;
  status: FeedbackStatus;
  answer: string | null;
  answeredAt: string | null;
}

export class Database {
  readonly #client: DatabaseSync;
  readonly #db: NodeSQLiteDatabase;

  /** `path` ist eine Datei oder `:memory:`. */
  constructor(path: string) {
    this.#client = new DatabaseSync(path);
    this.#client.exec("PRAGMA foreign_keys = ON");
    // Oberfläche und Abgleich greifen gleichzeitig zu: Schreibsperren abwarten statt abzubrechen, und mit
    // Schreibprotokoll (WAL) blockiert ein laufender Abgleich das Lesen nicht.
    this.#client.exec("PRAGMA busy_timeout = 10000");
    if (path !== ":memory:") this.#client.exec("PRAGMA journal_mode = WAL");
    this.#db = drizzle({ client: this.#client });
    // Offene Migrationen aus db/migrations anwenden, auch für ":memory:" in Tests.
    migrateDatabase(this.#db);
  }

  /** Tiefe von `atomic`; darin laufen die Schreibvorgänge ohne eigene Transaktion mit. */
  #atomicDepth = 0;

  /** Transaktion eines Schreibvorgangs; innerhalb von `atomic` gehört er zu deren Transaktion. */
  #transaction<T>(fn: (tx: NodeSQLiteDatabase) => T): T {
    if (this.#atomicDepth > 0) return fn(this.#db);
    let result: T | undefined;
    this.#db.transaction((tx) => {
      result = fn(tx as unknown as NodeSQLiteDatabase);
    });
    return result as T;
  }

  /**
   * Führt mehrere Schreibvorgänge als eine Transaktion aus: Wirft `fn`, wird alles zurückgenommen. Verschachtelt läuft der
   * innere Aufruf in der äußeren Transaktion mit. Die Schreibsperre gilt vom Anfang an (`IMMEDIATE`): Liest `fn` erst und
   * schreibt dann, ließe ein anderer Schreiber dazwischen (der Worker) den Schreibvorgang sonst sofort scheitern
   * (SQLITE_BUSY_SNAPSHOT, ohne die Wartezeit). Hat SQLite selbst schon zurückgerollt, bleibt der ursprüngliche Fehler stehen.
   */
  atomic<T>(fn: () => T): T {
    if (this.#atomicDepth > 0) return fn();
    this.#client.exec("BEGIN IMMEDIATE");
    this.#atomicDepth++;
    try {
      const result = fn();
      this.#client.exec("COMMIT");
      return result;
    } catch (error) {
      if (this.#client.isTransaction) this.#client.exec("ROLLBACK");
      throw error;
    } finally {
      this.#atomicDepth--;
    }
  }

  /**
   * Einheiten der Währung je Euro am letzten Tag bis `date` (Kurs des Ex-Tags); ohne Kurs bis dahin der früheste danach,
   * ohne jeden Kurs `null`.
   */
  fxRateOn(currency: string, date: string): number | null {
    if (currency === "EUR") return 1;
    const before = this.#db
      .select({ perEur: t.fxRates.perEur })
      .from(t.fxRates)
      .where(and(eq(t.fxRates.currency, currency), lte(t.fxRates.date, date)))
      .orderBy(desc(t.fxRates.date))
      .limit(1)
      .get();
    if (before) return before.perEur;
    const after = this.#db
      .select({ perEur: t.fxRates.perEur })
      .from(t.fxRates)
      .where(eq(t.fxRates.currency, currency))
      .orderBy(asc(t.fxRates.date))
      .limit(1)
      .get();
    return after ? after.perEur : null;
  }

  close(): void {
    this.#client.close();
  }

  /** Konsistente Kopie der ganzen Datenbank in eine neue Datei (auch während andere schreiben). */
  backupTo(path: string): void {
    this.#client.prepare("VACUUM INTO ?").run(path);
  }

  /** Legt eine Aktie an; vorhandene Einträge bleiben unverändert. */
  /** Legt einen Titel an, falls er fehlt; mit `watched` steht ein neuer Titel gleich auf allen Watchlists des ersten Nutzers. */
  addStockIfMissing({ watched, ...stock }: NewStock): void {
    const inserted = this.#db.insert(t.stocks).values(stock).onConflictDoNothing().returning({ id: t.stocks.id }).all();
    if (watched && inserted.length > 0) for (const strategyId of STRATEGY_IDS) this.setWatched(strategyId, stock.id, true);
  }

  /**
   * Ohne Angabe die Titel auf irgendeiner Watchlist irgendeines Nutzers (Abgleich, Kursverlauf), mit `watchlist` die einer
   * Strategie, mit `user` nur die Watchlists dieses Nutzers, mit `includeStockpile` auch der Datenvorrat. Eingestellte Titel (Survivorship-Daten für den
   * Rückblick) gehören nicht zum Datenvorrat und kommen nur mit `includeDelisted`, damit Abgleich und Bewertung sie überspringen.
   */
  stocks(options: { watchlist?: string; user?: number; includeStockpile?: boolean; includeDelisted?: boolean } = {}): Stock[] {
    return this.#db
      .select()
      .from(t.stocks)
      .where(
        and(
          options.includeStockpile ? undefined : inArray(t.stocks.id, this.#watchlistIds(options.watchlist, options.user)),
          options.includeDelisted ? undefined : isNull(t.stocks.delistedOn),
        ),
      )
      .orderBy(t.stocks.id)
      .all()
      .map(toStock);
  }

  stock(id: string): Stock | null {
    const row = this.#db.select().from(t.stocks).where(eq(t.stocks.id, id)).get();
    return row ? toStock(row) : null;
  }

  /** Symbole der eingestellten Titel (Survivorship-Daten); ein neues Listing mit gleichem Kürzel darf sie nicht überschreiben. */
  delistedStockIds(): Set<string> {
    const rows = this.#db.select({ id: t.stocks.id }).from(t.stocks).where(sql`${t.stocks.delistedOn} IS NOT NULL`).all();
    return new Set(rows.map((r) => r.id));
  }

  /** Kennzeichnet einen Titel als eingestellt (letzter Kurstag). */
  setDelistedOn(id: string, date: string): void {
    this.#db.update(t.stocks).set({ delistedOn: date }).where(eq(t.stocks.id, id)).run();
  }

  /** Nimmt eine Aktie auf die Watchlist eines Nutzers für eine Strategie oder legt sie dort zurück in den Datenvorrat. */
  setWatched(strategyId: string, id: string, watched: boolean, user: number = FIRST_USER_ID): void {
    if (watched) this.#db.insert(t.watchlist).values({ userId: user, strategyId, stockId: id }).onConflictDoNothing().run();
    else
      this.#db
        .delete(t.watchlist)
        .where(and(eq(t.watchlist.userId, user), eq(t.watchlist.strategyId, strategyId), eq(t.watchlist.stockId, id)))
        .run();
  }

  /**
   * Titel auf der Watchlist einer Strategie, ohne Strategie auf irgendeiner; mit `user` nur die dieses Nutzers, ohne die aller
   * Nutzer (Abgleich). Die Oberfläche gibt den Nutzer immer an (`src/repo/userScope.test.ts`).
   */
  watchlistIds(strategyId?: string, user?: number): Set<string> {
    return new Set(
      this.#watchlistIds(strategyId, user)
        .all()
        .map((r) => r.stockId),
    );
  }

  /** Unterabfrage der Titel einer Watchlist (oder aller), für `inArray`. */
  #watchlistIds(strategyId?: string, user?: number) {
    return this.#db
      .selectDistinct({ stockId: t.watchlist.stockId })
      .from(t.watchlist)
      .where(
        and(
          strategyId === undefined ? undefined : eq(t.watchlist.strategyId, strategyId),
          user === undefined ? undefined : eq(t.watchlist.userId, user),
        ),
      );
  }

  /** Sucht in Watchlist und Datenvorrat nach Name oder Symbol (Teilwort, Groß- und Kleinschreibung egal); die Watchlists von `user` zuerst. */
  searchStocks(query: string, limit: number, user?: number): StockSearchHit[] {
    const pattern = containing(query);
    const fiscalYears = this.#db.select({ n: count() }).from(t.fundamentals).where(eq(t.fundamentals.stockId, t.stocks.id));
    return this.#db
      .select({ stock: t.stocks, fiscalYears: sql<number>`(${fiscalYears})`.mapWith(Number) })
      .from(t.stocks)
      .where(
        and(
          isNull(t.stocks.delistedOn),
          or(likeEscaped(t.stocks.name, pattern), likeEscaped(t.stocks.id, pattern), likeEscaped(t.stocks.isin, pattern)),
        ),
      )
      .orderBy(desc(inArray(t.stocks.id, this.#watchlistIds(undefined, user))), t.stocks.name)
      .limit(limit)
      .all()
      .map((r) => ({ stock: toStock(r.stock), fiscalYears: Number(r.fiscalYears) }));
  }

  /**
   * Legt ein Portfolio an; bei der comdirect optional mit Depot, bei wikifolio optional mit Symbol, ein Musterportfolio mit
   * seinem Startkapital als Barbestand und dem Tag des Starts.
   */
  createPortfolio(
    name: string,
    profile: string,
    source: PortfolioSource = "hand",
    link: { comdirectDepotId?: string | null; wikifolio?: string | null } = {},
    strategy = STRATEGY_IDS[0]!,
    cashEur = 0,
    startedOn: string | null = null,
    user: number = FIRST_USER_ID,
  ): number {
    const model = source === "muster";
    return this.#db
      .insert(t.portfolios)
      .values({
        userId: user,
        name,
        strategy,
        profile,
        source,
        cashEur,
        startEur: model ? cashEur : null,
        startedOn: model ? startedOn : null,
        comdirectDepotId: source === "comdirect" ? (link.comdirectDepotId ?? null) : null,
        wikifolio: source === "wikifolio" ? (link.wikifolio ?? null) : null,
      })
      .returning({ id: t.portfolios.id })
      .get().id;
  }

  /**
   * Ändert die Art eines Portfolios. Verbindungen der anderen Arten fallen weg (Depot, Symbol, Abgleich, Anlageuniversum);
   * der Bestand bleibt, bis die neue Quelle ihn ersetzt.
   */
  setPortfolioSource(
    portfolioId: number,
    source: PortfolioSource,
    link: { comdirectDepotId?: string | null; wikifolio?: string | null } = {},
  ): void {
    const before = this.portfolio(portfolioId);
    const wikifolio = source === "wikifolio" ? (link.wikifolio ?? null) : null;
    this.#transaction((tx) => {
      tx.update(t.portfolios)
        .set({
          source,
          comdirectDepotId: source === "comdirect" ? (link.comdirectDepotId ?? before?.comdirectDepotId ?? null) : null,
          wikifolio,
          ...(before?.wikifolio !== wikifolio ? { syncedAt: null } : {}),
        })
        .where(eq(t.portfolios.id, portfolioId))
        .run();
      if (before?.source !== source) tx.delete(t.unmatchedPositions).where(eq(t.unmatchedPositions.portfolioId, portfolioId)).run();
      if (before?.wikifolio !== wikifolio) {
        tx.delete(t.tradableIsins).where(eq(t.tradableIsins.portfolioId, portfolioId)).run();
        tx.delete(t.tradableLoaded).where(eq(t.tradableLoaded.portfolioId, portfolioId)).run();
      }
    });
  }

  /** Merkt sich Depots, die ein Abruf eines Nutzers bei der comdirect gesehen hat. */
  rememberComdirectDepots(depots: readonly { id: string; displayId: string }[], seenAt: string, user: number = FIRST_USER_ID): void {
    for (const depot of depots)
      this.#db
        .insert(t.comdirectDepots)
        .values({ userId: user, depotId: depot.id, displayId: depot.displayId, seenAt })
        .onConflictDoUpdate({
          target: [t.comdirectDepots.userId, t.comdirectDepots.depotId],
          set: { displayId: depot.displayId, seenAt },
        })
        .run();
  }

  /** Depots bei der comdirect, die ein Abruf des Nutzers gesehen hat, nach Depotnummer. */
  comdirectDepots(user: number): { id: string; displayId: string }[] {
    return this.#db
      .select({ id: t.comdirectDepots.depotId, displayId: t.comdirectDepots.displayId })
      .from(t.comdirectDepots)
      .where(eq(t.comdirectDepots.userId, user))
      .orderBy(t.comdirectDepots.displayId)
      .all();
  }

  /** Portfolios eines Nutzers nach Name; ohne Nutzer alle (Abgleich und Neurechnen). */
  portfolios(user?: number): Portfolio[] {
    return this.#db
      .select()
      .from(t.portfolios)
      .where(user === undefined ? undefined : eq(t.portfolios.userId, user))
      .orderBy(t.portfolios.name)
      .all()
      .map(toPortfolio);
  }

  portfolio(id: number): Portfolio | null {
    const row = this.#db.select().from(t.portfolios).where(eq(t.portfolios.id, id)).get();
    return row ? toPortfolio(row) : null;
  }

  deletePortfolio(id: number): void {
    this.#db.delete(t.portfolios).where(eq(t.portfolios.id, id)).run();
  }

  /**
   * Der Bestand ist ganz ersetzt oder neu eingetragen und gilt als bestätigt. Frühere Buchungen lassen sich danach nicht mehr
   * zurücknehmen: Ihr „Stand davor“ passt nicht mehr zum Bestand.
   */
  confirmHoldings(portfolioId: number, at: string = new Date().toISOString()): void {
    this.#transaction((tx) => {
      tx.update(t.portfolios).set({ confirmedAt: at }).where(eq(t.portfolios.id, portfolioId)).run();
      tx.update(t.orderLog).set({ undo: null }).where(eq(t.orderLog.portfolioId, portfolioId)).run();
    });
  }

  /** Einträge des Orderprotokolls eines Portfolios, neueste zuerst. */
  orders(portfolioId: number, limit = 500): OrderEntry[] {
    return this.#db
      .select()
      .from(t.orderLog)
      .where(eq(t.orderLog.portfolioId, portfolioId))
      .orderBy(desc(t.orderLog.id))
      .limit(limit)
      .all()
      .map(({ portfolioId: _, ...row }) => ({
        ...row,
        action: row.action as OrderEntry["action"],
        status: row.status as OrderEntry["status"],
        undo: (row.undo as OrderUndo | null) ?? null,
      }));
  }

  addOrder(portfolioId: number, entry: Omit<OrderEntry, "id" | BrokerFields> & Partial<Pick<OrderEntry, BrokerFields>>): number {
    return this.#db
      .insert(t.orderLog)
      .values({ portfolioId, ...entry })
      .returning({ id: t.orderLog.id })
      .get().id;
  }

  /** Hält fest, was aus einer bei wikifolio aufgegebenen Order wurde. */
  updateOrder(
    portfolioId: number,
    id: number,
    change: Partial<Pick<OrderEntry, "status" | "shares" | "priceEur" | "note" | "brokerStatus">>,
  ): void {
    this.#db
      .update(t.orderLog)
      .set(change)
      .where(and(eq(t.orderLog.portfolioId, portfolioId), eq(t.orderLog.id, id)))
      .run();
  }

  /** Wie viele neue Kandidaten „Kandidaten vorbereiten“ je Nacht aufnimmt; 0 schaltet es aus. */
  setAutoCandidates(portfolioId: number, count: number): void {
    this.#db.update(t.portfolios).set({ autoCandidates: count }).where(eq(t.portfolios.id, portfolioId)).run();
  }

  deleteOrder(portfolioId: number, id: number): void {
    this.#db
      .delete(t.orderLog)
      .where(and(eq(t.orderLog.portfolioId, portfolioId), eq(t.orderLog.id, id)))
      .run();
  }

  /** Merkt sich, dass der Nutzer den Bestand mit einer Buchung bestätigt hat; frühere Buchungen bleiben rücknehmbar. */
  touchHoldings(portfolioId: number, at: string): void {
    this.#db.update(t.portfolios).set({ confirmedAt: at }).where(eq(t.portfolios.id, portfolioId)).run();
  }

  setCash(portfolioId: number, cashEur: number): void {
    this.#db.update(t.portfolios).set({ cashEur }).where(eq(t.portfolios.id, portfolioId)).run();
  }

  setOtherAssets(portfolioId: number, otherEur: number): void {
    this.#db.update(t.portfolios).set({ otherEur }).where(eq(t.portfolios.id, portfolioId)).run();
  }

  /** Setzt die Stückzahl einer Position; 0 entfernt sie. */
  setHolding(portfolioId: number, stockId: string, shares: number): void {
    if (shares === 0) {
      this.#db
        .delete(t.holdings)
        .where(and(eq(t.holdings.portfolioId, portfolioId), eq(t.holdings.stockId, stockId)))
        .run();
      return;
    }
    this.#db
      .insert(t.holdings)
      .values({ portfolioId, stockId, shares })
      .onConflictDoUpdate({ target: [t.holdings.portfolioId, t.holdings.stockId], set: { shares } })
      .run();
  }

  /** Kurzform: mit Symbol ein Wikifolio, ohne ein Portfolio von Hand (siehe `setPortfolioSource`). */
  setWikifolio(portfolioId: number, symbol: string | null): void {
    this.setPortfolioSource(portfolioId, symbol ? "wikifolio" : "hand", { wikifolio: symbol });
  }

  /**
   * Übernimmt den Bestand eines Wikifolios in einem Schritt: Bargeld, Stückzahlen, nicht zugeordnete Positionen. Deren
   * Einstandswert steht danach als sonstige Anlagen im Portfolio; Positionen, die nicht mehr im Wikifolio stehen, verschwinden.
   */
  replaceWithWikifolio(portfolioId: number, state: WikifolioState): void {
    const otherEur = state.unmatched.reduce((sum, p) => sum + (p.valueEur ?? 0), 0);
    this.#transaction((tx) => {
      tx.update(t.portfolios)
        .set({ cashEur: state.cashEur, otherEur, syncedAt: state.syncedAt })
        .where(eq(t.portfolios.id, portfolioId))
        .run();
      // Wie bei `confirmHoldings`: Der Stand vor einer Buchung passt nicht mehr zum Bestand.
      tx.update(t.orderLog).set({ undo: null }).where(eq(t.orderLog.portfolioId, portfolioId)).run();
      tx.delete(t.holdings).where(eq(t.holdings.portfolioId, portfolioId)).run();
      for (const [stockId, shares] of state.holdings) {
        if (shares > 0) tx.insert(t.holdings).values({ portfolioId, stockId, shares }).run();
      }
      tx.delete(t.unmatchedPositions).where(eq(t.unmatchedPositions.portfolioId, portfolioId)).run();
      for (const position of state.unmatched)
        tx.insert(t.unmatchedPositions)
          .values({ portfolioId, ...position })
          .run();
    });
  }

  unmatchedPositions(portfolioId: number): UnmatchedPosition[] {
    return this.#db
      .select({
        isin: t.unmatchedPositions.isin,
        name: t.unmatchedPositions.name,
        quantity: t.unmatchedPositions.quantity,
        valueEur: t.unmatchedPositions.valueEur,
      })
      .from(t.unmatchedPositions)
      .where(eq(t.unmatchedPositions.portfolioId, portfolioId))
      .orderBy(t.unmatchedPositions.isin)
      .all();
  }

  /** Speichert das Anlageuniversum eines Wikifolios als ISINs (ersetzt den vorigen Stand). */
  setTradable(portfolioId: number, isins: Iterable<string>, loadedAt: string): void {
    const unique = [...new Set(isins)];
    this.#transaction((tx) => {
      tx.delete(t.tradableIsins).where(eq(t.tradableIsins.portfolioId, portfolioId)).run();
      for (const isin of unique) tx.insert(t.tradableIsins).values({ portfolioId, isin }).run();
      tx.insert(t.tradableLoaded)
        .values({ portfolioId, loadedAt, isins: unique.length })
        .onConflictDoUpdate({ target: t.tradableLoaded.portfolioId, set: { loadedAt, isins: unique.length } })
        .run();
    });
  }

  /**
   * Handelbare Aktien eines Wikifolios; `null`, solange das Anlageuniversum nie geladen wurde (dann gilt keine Einschränkung).
   * Die Aktien hängen über ihre ISIN am Universum, gelesen mit dem Stand von jetzt: Eine später gefundene ISIN zählt sofort.
   */
  tradable(portfolioId: number): { stockIds: Set<string>; loadedAt: string; isins: number } | null {
    const loaded = this.#db.select().from(t.tradableLoaded).where(eq(t.tradableLoaded.portfolioId, portfolioId)).get();
    if (!loaded) return null;
    const rows = this.#db
      .select({ stockId: t.stocks.id })
      .from(t.tradableIsins)
      .innerJoin(t.stocks, eq(t.stocks.isin, t.tradableIsins.isin))
      .where(eq(t.tradableIsins.portfolioId, portfolioId))
      .all();
    return { stockIds: new Set(rows.map((r) => r.stockId)), loadedAt: loaded.loadedAt, isins: loaded.isins };
  }

  /** Stückzahlen je Aktie. */
  holdings(portfolioId: number): Map<string, number> {
    const rows = this.#db
      .select({ stockId: t.holdings.stockId, shares: t.holdings.shares })
      .from(t.holdings)
      .where(eq(t.holdings.portfolioId, portfolioId))
      .all();
    return new Map(rows.map((r) => [r.stockId, r.shares]));
  }

  /** Einstandswerte in Euro je gehaltener Aktie; fehlt ein Titel, ist sein Einstand unbekannt. */
  holdingCosts(portfolioId: number): Map<string, number> {
    const rows = this.#db
      .select({ stockId: t.holdingCosts.stockId, costEur: t.holdingCosts.costEur })
      .from(t.holdingCosts)
      .where(eq(t.holdingCosts.portfolioId, portfolioId))
      .all();
    return new Map(rows.map((r) => [r.stockId, r.costEur]));
  }

  /** Setzt den Einstandswert einer Position von Hand; `null` nimmt ihn zurück. */
  setHoldingCost(portfolioId: number, stockId: string, costEur: number | null): void {
    if (costEur === null) {
      this.#db
        .delete(t.holdingCosts)
        .where(and(eq(t.holdingCosts.portfolioId, portfolioId), eq(t.holdingCosts.stockId, stockId)))
        .run();
      return;
    }
    this.#db
      .insert(t.holdingCosts)
      .values({ portfolioId, stockId, costEur })
      .onConflictDoUpdate({ target: [t.holdingCosts.portfolioId, t.holdingCosts.stockId], set: { costEur } })
      .run();
  }

  /** Ersetzt alle Einstandswerte eines Portfolios (Abruf aus der comdirect, die sie für jede Position liefert). */
  replaceHoldingCosts(portfolioId: number, costs: ReadonlyMap<string, number>): void {
    this.#transaction((tx) => {
      tx.delete(t.holdingCosts).where(eq(t.holdingCosts.portfolioId, portfolioId)).run();
      for (const [stockId, costEur] of costs) tx.insert(t.holdingCosts).values({ portfolioId, stockId, costEur }).run();
    });
  }

  /** Speichert Schlusskurse eines Vergleichsindex; vorhandene Tage werden überschrieben. */
  saveBenchmarkPrices(symbol: string, points: readonly { date: string; close: number }[]): void {
    this.#transaction((tx) => {
      for (const { date, close } of points) {
        tx.insert(t.benchmarkPrices)
          .values({ symbol, date, close })
          .onConflictDoUpdate({ target: [t.benchmarkPrices.symbol, t.benchmarkPrices.date], set: { close } })
          .run();
      }
    });
  }

  /** Schlusskurse eines Vergleichsindex, ältester zuerst. */
  benchmarkPrices(symbol: string): { date: string; close: number }[] {
    return this.#db
      .select({ date: t.benchmarkPrices.date, close: t.benchmarkPrices.close })
      .from(t.benchmarkPrices)
      .where(eq(t.benchmarkPrices.symbol, symbol))
      .orderBy(asc(t.benchmarkPrices.date))
      .all();
  }

  /** Ältester gespeicherter Tag mit Wechselkursen; `null` ohne einen. Ob die Historie der EZB schon geladen ist. */
  oldestFxDate(): string | null {
    return (
      this.#db
        .select({ date: sql<string | null>`min(${t.fxRates.date})` })
        .from(t.fxRates)
        .get()?.date ?? null
    );
  }

  /** Trägt einen Kurs in der Hauptwährung von Hand ein (z. B. Pfund, nicht Pence). */
  saveManualPrice(stockId: string, date: string, close: number): void {
    const stock = this.stock(stockId);
    if (!stock) throw new Error(`Unbekannte Aktie ${stockId}`);
    this.saveRawCloses(stockId, [{ date, close: close * stock.priceDivisor }]);
  }

  /** Speichert Rohkurse, wie der Anbieter sie liefert (bei London in Pence). */
  saveRawCloses(stockId: string, closes: readonly { date: string; close: number }[]): void {
    if (closes.length === 0) return;
    this.#transaction((tx) => {
      tx.delete(t.priceFailures).where(eq(t.priceFailures.stockId, stockId)).run();
      for (const c of closes) {
        tx.insert(t.prices)
          .values({ stockId, date: c.date, close: c.close })
          .onConflictDoUpdate({ target: [t.prices.stockId, t.prices.date], set: { close: c.close } })
          .run();
      }
    });
  }

  /** Merkt, dass ein Kursabruf scheiterte; `attempts` zählt die Fehlschläge in Folge. */
  recordPriceFailure(stockId: string, error: string, at: string): void {
    this.#db
      .insert(t.priceFailures)
      .values({ stockId, failedAt: at, attempts: 1, error })
      .onConflictDoUpdate({
        target: t.priceFailures.stockId,
        set: { failedAt: at, error, attempts: sql`${t.priceFailures.attempts} + 1` },
      })
      .run();
  }

  /** Titel mit gescheitertem Kursabruf: wann zuletzt und wie oft. */
  priceFailures(): Map<string, { failedAt: string; attempts: number }> {
    return new Map(
      this.#db
        .select()
        .from(t.priceFailures)
        .all()
        .map((r) => [r.stockId, { failedAt: r.failedAt, attempts: r.attempts }] as const),
    );
  }

  /** Schlusskurse ab einem Tag, aufsteigend, in der Hauptwährung. */
  closesSince(stockId: string, since: string): Price[] {
    return this.#db
      .select({ date: t.prices.date, close: sql<number>`${t.prices.close} / ${t.stocks.priceDivisor}`.mapWith(Number) })
      .from(t.prices)
      .innerJoin(t.stocks, eq(t.stocks.id, t.prices.stockId))
      .where(and(eq(t.prices.stockId, stockId), gte(t.prices.date, since)))
      .orderBy(t.prices.date)
      .all();
  }

  latestPrice(stockId: string): Price | null {
    const row = this.#db
      .select({ date: t.prices.date, close: sql<number>`${t.prices.close} / ${t.stocks.priceDivisor}`.mapWith(Number) })
      .from(t.prices)
      .innerJoin(t.stocks, eq(t.stocks.id, t.prices.stockId))
      .where(eq(t.prices.stockId, stockId))
      .orderBy(desc(t.prices.date))
      .limit(1)
      .get();
    return row ? { date: row.date, close: row.close } : null;
  }

  saveFxRates(date: string, perEur: Readonly<Record<string, number>>): void {
    this.#transaction((tx) => {
      for (const [currency, rate] of Object.entries(perEur)) {
        tx.insert(t.fxRates)
          .values({ date, currency, perEur: rate })
          .onConflictDoUpdate({ target: [t.fxRates.date, t.fxRates.currency], set: { perEur: rate } })
          .run();
      }
    });
  }

  /** Speichert eine Historie von Wechselkursen (je Währung Tage mit Einheiten je Euro) in einem Schritt. */
  saveFxHistory(history: ReadonlyMap<string, readonly { date: string; rate: number }[]>): void {
    this.#transaction((tx) => {
      for (const [currency, series] of history) {
        for (const { date, rate } of series) {
          tx.insert(t.fxRates)
            .values({ date, currency, perEur: rate })
            .onConflictDoUpdate({ target: [t.fxRates.date, t.fxRates.currency], set: { perEur: rate } })
            .run();
        }
      }
    });
  }

  /** Einheiten der Währung je Euro am letzten verfügbaren Tag; `null`, wenn kein Kurs vorliegt. */
  latestFxRate(currency: string): number | null {
    if (currency === "EUR") return 1;
    const row = this.#db
      .select({ perEur: t.fxRates.perEur })
      .from(t.fxRates)
      .where(eq(t.fxRates.currency, currency))
      .orderBy(desc(t.fxRates.date))
      .limit(1)
      .get();
    return row ? row.perEur : null;
  }

  saveFundamentals(stockId: string, years: readonly FundamentalsYear[], source: FundamentalsSource): void {
    const updatedAt = new Date().toISOString();
    const set = Object.fromEntries(
      [...FUNDAMENTAL_FIELDS, "source", "updatedAt"].map((field) => [field, excluded(t.fundamentals[field as FundamentalField])]),
    );
    this.#transaction((tx) => {
      for (const year of years) {
        tx.insert(t.fundamentals)
          .values({ ...year, stockId, source, updatedAt })
          .onConflictDoUpdate({ target: [t.fundamentals.stockId, t.fundamentals.fiscalYear], set })
          .run();
      }
    });
  }

  /**
   * Setzt einen manuellen Wert für eine Eingabe (Rückfluss, Wachstum oder Risikofaktor). Ändern sich Wert oder Notiz, kommt der
   * neue Stand in den Verlauf (`manualInputHistory`) und der Wert bekommt den heutigen Tag; sonst bleibt alles, wie es ist.
   */
  setManualInput(stockId: string, key: string, value: number, note = ""): void {
    const updatedAt = new Date().toISOString();
    this.#transaction((tx) => {
      const before = this.#manualInput(tx, stockId, key);
      // Unverändert bleibt auch der Tag; bestätigt wird über `markAssessed`.
      if (before && Math.abs(before.value - value) <= 1e-12 && before.note === note) return;
      this.#keepEarlierInput(tx, stockId, key, before);
      tx.insert(t.manualInputHistory).values({ stockId, key, value, note, setAt: updatedAt }).run();
      tx.insert(t.manualInputs)
        .values({ stockId, key, value, note, updatedAt })
        .onConflictDoUpdate({ target: [t.manualInputs.stockId, t.manualInputs.key], set: { value, note, updatedAt } })
        .run();
    });
  }

  /** Entfernt den manuellen Wert; danach gilt wieder der Vorschlag. Der Verlauf vermerkt das als Zeile ohne Wert. */
  clearManualInput(stockId: string, key: string): void {
    this.#transaction((tx) => {
      const before = this.#manualInput(tx, stockId, key);
      if (!before) return;
      this.#keepEarlierInput(tx, stockId, key, before);
      tx.insert(t.manualInputHistory).values({ stockId, key, value: null, note: "", setAt: new Date().toISOString() }).run();
      tx.delete(t.manualInputs)
        .where(and(eq(t.manualInputs.stockId, stockId), eq(t.manualInputs.key, key)))
        .run();
    });
  }

  /** Hält fest, dass die Bewertung eines Titels an diesem Tag gespeichert und damit bestätigt wurde (Strategie 7.5). */
  markAssessed(stockId: string, date: string): void {
    this.#db
      .insert(t.assessments)
      .values({ stockId, assessedOn: date })
      .onConflictDoUpdate({ target: t.assessments.stockId, set: { assessedOn: date } })
      .run();
  }

  /** Tag, an dem die Bewertung zuletzt gespeichert wurde; `null` für Titel von vor dieser Angabe oder ohne Bewertung. */
  assessedOn(stockId: string): string | null {
    return (
      this.#db.select({ assessedOn: t.assessments.assessedOn }).from(t.assessments).where(eq(t.assessments.stockId, stockId)).get()
        ?.assessedOn ?? null
    );
  }

  /** Verlauf der Werte von Hand eines Titels, je Eingabe die jüngste Änderung zuerst. */
  manualInputHistory(stockId: string): { key: string; value: number | null; note: string; setAt: string }[] {
    return this.#db
      .select({
        key: t.manualInputHistory.key,
        value: t.manualInputHistory.value,
        note: t.manualInputHistory.note,
        setAt: t.manualInputHistory.setAt,
      })
      .from(t.manualInputHistory)
      .where(eq(t.manualInputHistory.stockId, stockId))
      .orderBy(t.manualInputHistory.key, desc(t.manualInputHistory.setAt), desc(t.manualInputHistory.id))
      .all();
  }

  #manualInput(tx: NodeSQLiteDatabase, stockId: string, key: string): { value: number; note: string; updatedAt: string } | undefined {
    return tx
      .select({ value: t.manualInputs.value, note: t.manualInputs.note, updatedAt: t.manualInputs.updatedAt })
      .from(t.manualInputs)
      .where(and(eq(t.manualInputs.stockId, stockId), eq(t.manualInputs.key, key)))
      .get();
  }

  /** Ein Wert von vor dem Verlauf kommt beim ersten Ändern mit seinem Tag hinein, damit er nicht verloren geht. */
  #keepEarlierInput(
    tx: NodeSQLiteDatabase,
    stockId: string,
    key: string,
    before: { value: number; note: string; updatedAt: string } | undefined,
  ): void {
    if (!before) return;
    const known = tx
      .select({ id: t.manualInputHistory.id })
      .from(t.manualInputHistory)
      .where(and(eq(t.manualInputHistory.stockId, stockId), eq(t.manualInputHistory.key, key)))
      .limit(1)
      .get();
    if (!known)
      tx.insert(t.manualInputHistory).values({ stockId, key, value: before.value, note: before.note, setAt: before.updatedAt }).run();
  }

  /**
   * Wer die Werte von Hand eines Titels gesetzt hat, für die Liste des Datenvorrats: „opus“ (Notiz „Opus-Einschätzung“), „hand“
   * (eigene Notiz), „haiku“ (Notiz „Haiku-Einschätzung“, vom Vorfilter), „gemini“, „claude“ und „jev“ (übernommene Vorschläge des Einstufers),
   * „vorschlag“ (eingestuft, nichts übernommen). Titel ohne beides fehlen.
   */
  assessmentSources(stockIds: readonly string[], levelsVersion: number): Map<string, { source: AssessmentSource; date: string | null }> {
    const result = new Map<string, { source: AssessmentSource; date: string | null }>();
    if (stockIds.length === 0) return result;
    const ids = [...new Set(stockIds)];
    const rows = this.#db
      .select({ stockId: t.manualInputs.stockId, note: t.manualInputs.note, updatedAt: t.manualInputs.updatedAt })
      .from(t.manualInputs)
      .where(inArray(t.manualInputs.stockId, ids))
      .all();
    const rank = { opus: 4, hand: 3, haiku: 2, gemini: 1, claude: 1, jev: 1, vorschlag: 0 } as const;
    for (const row of rows) {
      const source = sourceOfNote(row.note);
      const date = row.updatedAt.slice(0, 10);
      const known = result.get(row.stockId);
      if (!known || rank[source] > rank[known.source] || (source === known.source && date > (known.date ?? ""))) {
        result.set(row.stockId, { source, date });
      }
    }
    const judged = this.#db
      .select({ stockId: t.judgements.stockId, createdAt: t.judgements.createdAt })
      .from(t.judgements)
      // Vorschläge einer älteren Fassung der Stufen gelten nicht mehr (wie currentProposals).
      .where(and(inArray(t.judgements.stockId, ids), eq(t.judgements.levelsVersion, levelsVersion)))
      .all();
    for (const row of judged)
      if (!result.has(row.stockId)) result.set(row.stockId, { source: "vorschlag", date: row.createdAt.slice(0, 10) });
    return result;
  }

  /**
   * Je Titel, wann der Einstufer zuletzt lief (jede Fassung der Stufen), ob das nach der heutigen Fassung war, und wann die
   * Bewertung zuletzt gespeichert wurde: Grundlage für Spinner und Merker am Namen (`judgeStates`).
   */
  judgeStamps(
    stockIds: readonly string[],
    levelsVersion: number,
  ): Map<string, { judgedAt: string | null; current: boolean; assessedOn: string | null }> {
    const result = new Map<string, { judgedAt: string | null; current: boolean; assessedOn: string | null }>();
    if (stockIds.length === 0) return result;
    const ids = [...new Set(stockIds)];
    for (const row of this.#db
      .select({ stockId: t.judgements.stockId, createdAt: t.judgements.createdAt, levelsVersion: t.judgements.levelsVersion })
      .from(t.judgements)
      .where(inArray(t.judgements.stockId, ids))
      .all()) {
      result.set(row.stockId, { judgedAt: row.createdAt, current: row.levelsVersion === levelsVersion, assessedOn: null });
    }
    const setAssessed = (stockId: string, assessedOn: string) => {
      const known = result.get(stockId);
      result.set(stockId, { judgedAt: known?.judgedAt ?? null, current: known?.current ?? false, assessedOn });
    };
    // Titel von vor der Tabelle `assessments` nehmen den jüngsten Tag ihrer Werte von Hand (wie dort beschrieben).
    for (const row of this.#db
      .select({ stockId: t.manualInputs.stockId, last: max(t.manualInputs.updatedAt) })
      .from(t.manualInputs)
      .where(inArray(t.manualInputs.stockId, ids))
      .groupBy(t.manualInputs.stockId)
      .all()) {
      if (row.last) setAssessed(row.stockId, row.last.slice(0, 10));
    }
    for (const row of this.#db
      .select({ stockId: t.assessments.stockId, assessedOn: t.assessments.assessedOn })
      .from(t.assessments)
      .where(inArray(t.assessments.stockId, ids))
      .all()) {
      setAssessed(row.stockId, row.assessedOn);
    }
    return result;
  }

  /** Titel mit Vorschlägen des Einstufers nach dieser Fassung der Stufen, ohne die Urteile selbst zu lesen. */
  judgedIds(stockIds: readonly string[], levelsVersion: number): Set<string> {
    if (stockIds.length === 0) return new Set();
    const rows = this.#db
      .select({ stockId: t.judgements.stockId })
      .from(t.judgements)
      .where(and(inArray(t.judgements.stockId, [...new Set(stockIds)]), eq(t.judgements.levelsVersion, levelsVersion)))
      .all();
    return new Set(rows.map((row) => row.stockId));
  }

  manualInputs(stockId: string): ManualInput[] {
    return this.#db
      .select({ key: t.manualInputs.key, value: t.manualInputs.value, note: t.manualInputs.note, updatedAt: t.manualInputs.updatedAt })
      .from(t.manualInputs)
      .where(eq(t.manualInputs.stockId, stockId))
      .orderBy(t.manualInputs.key)
      .all();
  }

  /** Eigene Werte eines Nutzers für einen Titel (Spezifikation 6); sie übersteuern für ihn die gemeinsamen. */
  inputOverrides(userId: number, stockId: string): ManualInput[] {
    return this.#db
      .select({
        key: t.inputOverrides.key,
        value: t.inputOverrides.value,
        note: t.inputOverrides.note,
        updatedAt: t.inputOverrides.updatedAt,
      })
      .from(t.inputOverrides)
      .where(and(eq(t.inputOverrides.userId, userId), eq(t.inputOverrides.stockId, stockId)))
      .orderBy(t.inputOverrides.key)
      .all();
  }

  /** Titel, für die irgendein Nutzer diesen eigenen Wert gesetzt hat. */
  stockIdsWithOverride(key: string): Set<string> {
    const rows = this.#db
      .selectDistinct({ id: t.inputOverrides.stockId })
      .from(t.inputOverrides)
      .where(eq(t.inputOverrides.key, key))
      .all();
    return new Set(rows.map((r) => r.id));
  }

  /** Setzt einen eigenen Wert; ein unveränderter Wert behält seinen Tag. */
  setInputOverride(userId: number, stockId: string, key: string, value: number, note = ""): void {
    const before = this.inputOverrides(userId, stockId).find((input) => input.key === key);
    if (before && Math.abs(before.value - value) <= 1e-12 && before.note === note) return;
    const updatedAt = new Date().toISOString();
    this.#db
      .insert(t.inputOverrides)
      .values({ userId, stockId, key, value, note, updatedAt })
      .onConflictDoUpdate({
        target: [t.inputOverrides.userId, t.inputOverrides.stockId, t.inputOverrides.key],
        set: { value, note, updatedAt },
      })
      .run();
  }

  /** Entfernt einen eigenen Wert; danach gilt für den Nutzer wieder der gemeinsame. */
  clearInputOverride(userId: number, stockId: string, key: string): void {
    this.#db
      .delete(t.inputOverrides)
      .where(and(eq(t.inputOverrides.userId, userId), eq(t.inputOverrides.stockId, stockId), eq(t.inputOverrides.key, key)))
      .run();
  }

  /** Speichert den Tagesstand einer Bewertung; je Aktie und Tag gilt der letzte. */
  saveValuation(stockId: string, date: string, valuation: StoredValuation): void {
    const values = {
      complete: valuation.complete,
      price: valuation.price,
      riskScore: valuation.riskScore,
      innerReturn: valuation.innerReturn,
      innerReturnCautious: valuation.innerReturnCautious,
      innerReturnOptimistic: valuation.innerReturnOptimistic,
      details: valuation.details,
    };
    this.#db
      .insert(t.valuations)
      .values({ stockId, date, ...values })
      .onConflictDoUpdate({ target: [t.valuations.stockId, t.valuations.date], set: values })
      .run();
  }

  latestValuation(stockId: string): (StoredValuation & { date: string }) | null {
    const row = this.#db
      .select()
      .from(t.valuations)
      .where(eq(t.valuations.stockId, stockId))
      .orderBy(desc(t.valuations.date))
      .limit(1)
      .get();
    if (!row) return null;
    const { stockId: _, ...valuation } = row;
    return valuation;
  }

  /**
   * Einzelheiten des Tagesstands, der an einem Tag galt: der jüngste bis zu diesem Tag, sonst der erste danach.
   * `null`, wenn es keinen gibt.
   */
  valuationDetailsAsOf(stockId: string, date: string): unknown {
    return this.#valuationAsOf(stockId, date)?.details ?? null;
  }

  /** Kurs (Berichtswährung) des Tagesstands, der an einem Tag galt; Auswahl wie `valuationDetailsAsOf`. */
  valuationPriceAsOf(stockId: string, date: string): number | null {
    return this.#valuationAsOf(stockId, date)?.price ?? null;
  }

  #valuationAsOf(stockId: string, date: string): { details: unknown; price: number | null } | undefined {
    const pick = (condition: SQL, order: SQL) =>
      this.#db
        .select({ details: t.valuations.details, price: t.valuations.price })
        .from(t.valuations)
        .where(and(eq(t.valuations.stockId, stockId), condition))
        .orderBy(order)
        .limit(1)
        .get();
    return pick(lte(t.valuations.date, date), desc(t.valuations.date)) ?? pick(gt(t.valuations.date, date), asc(t.valuations.date));
  }

  /** Gespeicherte Tagesstände einer Aktie, jüngster zuerst. */
  valuationHistory(
    stockId: string,
    limit: number,
  ): { date: string; price: number | null; riskScore: number; innerReturn: number | null; complete: boolean }[] {
    return this.#db
      .select({
        date: t.valuations.date,
        price: t.valuations.price,
        riskScore: t.valuations.riskScore,
        innerReturn: t.valuations.innerReturn,
        complete: t.valuations.complete,
      })
      .from(t.valuations)
      .where(eq(t.valuations.stockId, stockId))
      .orderBy(desc(t.valuations.date))
      .limit(limit)
      .all();
  }

  /** Speichert den Tagesstand eines Portfolios (Ist, Ziel, Vorschläge); je Portfolio und Tag gilt der letzte. */
  savePortfolioSnapshot(portfolioId: number, date: string, totalEur: number, details: unknown): void {
    this.#db
      .insert(t.portfolioSnapshots)
      .values({ portfolioId, date, totalEur, details })
      .onConflictDoUpdate({ target: [t.portfolioSnapshots.portfolioId, t.portfolioSnapshots.date], set: { totalEur, details } })
      .run();
  }

  portfolioSnapshots(portfolioId: number, limit: number): { date: string; totalEur: number; details: unknown }[] {
    return this.#db
      .select({ date: t.portfolioSnapshots.date, totalEur: t.portfolioSnapshots.totalEur, details: t.portfolioSnapshots.details })
      .from(t.portfolioSnapshots)
      .where(eq(t.portfolioSnapshots.portfolioId, portfolioId))
      .orderBy(desc(t.portfolioSnapshots.date))
      .limit(limit)
      .all();
  }

  /**
   * Buchungsstand aller Tagesstände eines Portfolios (Musterportfolio): nur Datum, Stückzahlen danach und gebuchte Schlüssel,
   * ohne die Zeilen der Ansicht, damit ein langer Verlauf in der Transaktion des Tagesstands billig bleibt.
   */
  bookingHistory(portfolioId: number): { date: string; details: { sharesAfter: unknown; booked: unknown } }[] {
    const parse = (value: string | null): unknown => (value === null ? undefined : JSON.parse(value));
    return this.#db
      .select({
        date: t.portfolioSnapshots.date,
        sharesAfter: sql<string | null>`json_extract(${t.portfolioSnapshots.details}, '$.sharesAfter')`,
        booked: sql<string | null>`json_extract(${t.portfolioSnapshots.details}, '$.booked')`,
      })
      .from(t.portfolioSnapshots)
      .where(eq(t.portfolioSnapshots.portfolioId, portfolioId))
      .orderBy(asc(t.portfolioSnapshots.date))
      .all()
      .map(({ date, sharesAfter, booked }) => ({ date, details: { sharesAfter: parse(sharesAfter), booked: parse(booked) } }));
  }

  saveSyncRun(ok: boolean, report: unknown): void {
    this.#db.insert(t.syncRuns).values({ finishedAt: new Date().toISOString(), ok, report }).run();
  }

  latestSyncRun(): { finishedAt: string; ok: boolean; report: unknown } | null {
    const row = this.#db
      .select({ finishedAt: t.syncRuns.finishedAt, ok: t.syncRuns.ok, report: t.syncRuns.report })
      .from(t.syncRuns)
      .orderBy(desc(t.syncRuns.id))
      .limit(1)
      .get();
    return row ?? null;
  }

  /** Ersetzt die Dividendenhistorie einer Aktie und merkt, dass sie geladen ist (auch wenn sie leer ist). */
  saveDividends(stockId: string, payments: readonly { date: string; value: number; currency: string; period: string }[]): void {
    this.#transaction((tx) => {
      tx.delete(t.dividends).where(eq(t.dividends.stockId, stockId)).run();
      for (const p of payments)
        tx.insert(t.dividends)
          .values({ stockId, ...p })
          .onConflictDoUpdate({ target: [t.dividends.stockId, t.dividends.date], set: p })
          .run();
      this.#markLoaded(tx, stockId, "dividends");
    });
  }

  /** Dividendenzahlungen, älteste zuerst; `null`, wenn die Historie nie geladen wurde. */
  dividends(stockId: string): { date: string; value: number; currency: string; period: string }[] | null {
    if (!this.historyLoaded(stockId, "dividends")) return null;
    return this.#db
      .select({ date: t.dividends.date, value: t.dividends.value, currency: t.dividends.currency, period: t.dividends.period })
      .from(t.dividends)
      .where(eq(t.dividends.stockId, stockId))
      .orderBy(t.dividends.date)
      .all();
  }

  saveSplits(stockId: string, splits: readonly { date: string; ratio: number }[]): void {
    this.#transaction((tx) => {
      tx.delete(t.splits).where(eq(t.splits.stockId, stockId)).run();
      for (const x of splits)
        tx.insert(t.splits)
          .values({ stockId, ...x })
          .onConflictDoUpdate({ target: [t.splits.stockId, t.splits.date], set: x })
          .run();
      this.#markLoaded(tx, stockId, "splits");
    });
  }

  splits(stockId: string): { date: string; ratio: number }[] {
    return this.#db
      .select({ date: t.splits.date, ratio: t.splits.ratio })
      .from(t.splits)
      .where(eq(t.splits.stockId, stockId))
      .orderBy(t.splits.date)
      .all();
  }

  /** Monatsschlusskurse in der Einheit der Kursnotiz (bei London Pence). */
  saveMonthlyPrices(stockId: string, closes: readonly { date: string; close: number; adjustedClose: number }[]): void {
    this.#transaction((tx) => {
      for (const c of closes) {
        const values = { date: c.date, close: c.close, adjustedClose: c.adjustedClose };
        tx.insert(t.monthlyPrices)
          .values({ stockId, month: c.date.slice(0, 7), ...values })
          .onConflictDoUpdate({ target: [t.monthlyPrices.stockId, t.monthlyPrices.month], set: values })
          .run();
      }
      this.#markLoaded(tx, stockId, "monthly_prices");
    });
  }

  monthlyPrices(stockId: string): { month: string; date: string; close: number; adjustedClose: number }[] {
    return this.#db
      .select({
        month: t.monthlyPrices.month,
        date: t.monthlyPrices.date,
        close: t.monthlyPrices.close,
        adjustedClose: t.monthlyPrices.adjustedClose,
      })
      .from(t.monthlyPrices)
      .where(eq(t.monthlyPrices.stockId, stockId))
      .orderBy(t.monthlyPrices.month)
      .all();
  }

  #markLoaded(tx: Pick<NodeSQLiteDatabase, "insert">, stockId: string, kind: string): void {
    const fetchedAt = new Date().toISOString();
    tx.insert(t.historyLoaded)
      .values({ stockId, kind, fetchedAt })
      .onConflictDoUpdate({ target: [t.historyLoaded.stockId, t.historyLoaded.kind], set: { fetchedAt } })
      .run();
  }

  historyLoaded(stockId: string, kind: string): boolean {
    const row = this.#db
      .select({ kind: t.historyLoaded.kind })
      .from(t.historyLoaded)
      .where(and(eq(t.historyLoaded.stockId, stockId), eq(t.historyLoaded.kind, kind)))
      .get();
    return row !== undefined;
  }

  /** Zeitpunkt des letzten Ladens dieser Historie je Aktie; nie geladene fehlen. */
  historyLoadedAt(kind: string): Map<string, string> {
    const rows = this.#db
      .select({ id: t.historyLoaded.stockId, fetchedAt: t.historyLoaded.fetchedAt })
      .from(t.historyLoaded)
      .where(eq(t.historyLoaded.kind, kind))
      .all();
    return new Map(rows.map((r) => [r.id, r.fetchedAt]));
  }

  /** Merkt einen vergeblichen Abruf der Abschlüsse; der Titel kommt erst wieder an die Reihe, wenn er danach fällig wird. */
  markFundamentalsTried(stockId: string): void {
    this.#markLoaded(this.#db, stockId, FUNDAMENTALS_TRIED_KIND);
  }

  /** Kennungen aller Aktien, für die diese Historie geladen ist. */
  stockIdsWithHistory(kind: string): Set<string> {
    const rows = this.#db.select({ id: t.historyLoaded.stockId }).from(t.historyLoaded).where(eq(t.historyLoaded.kind, kind)).all();
    return new Set(rows.map((r) => r.id));
  }

  /** Bezugsgrößen des Marktes, z. B. `bond:EUR10Y` oder `inflation:KZT`, als Anteil (0.034). */
  setReferenceRate(key: string, value: number, date: string): void {
    this.#db
      .insert(t.referenceRates)
      .values({ key, value, date })
      .onConflictDoUpdate({ target: t.referenceRates.key, set: { value, date } })
      .run();
  }

  /** Ob der nächtliche Timer den Abgleich einstellt (Standard: ja). Von Hand geht der Abgleich immer. */
  autoSync(): boolean {
    return this.setting(AUTO_SYNC) !== "aus";
  }

  setAutoSync(on: boolean): void {
    this.setSetting(AUTO_SYNC, on ? "an" : "aus");
  }

  /** Neue Rückmeldung zu einem Szenario oder Thema (Seite „Szenarien“); Status „offen“. */
  addScenarioFeedback(entry: NewScenarioFeedback, createdAt: string = new Date().toISOString()): number {
    return this.#db
      .insert(t.scenarioFeedback)
      .values({ ...entry, createdAt, status: "offen" })
      .returning({ id: t.scenarioFeedback.id })
      .get().id;
  }

  /** Rückmeldungen, neueste zuerst; gefiltert nach Strategie, Thema oder Status. */
  scenarioFeedback(filter: { strategy?: string; feature?: string; status?: FeedbackStatus } = {}): ScenarioFeedback[] {
    const conditions = [
      filter.strategy === undefined ? undefined : eq(t.scenarioFeedback.strategy, filter.strategy),
      filter.feature === undefined ? undefined : eq(t.scenarioFeedback.feature, filter.feature),
      filter.status === undefined ? undefined : eq(t.scenarioFeedback.status, filter.status),
    ].filter((c) => c !== undefined);
    return this.#db
      .select()
      .from(t.scenarioFeedback)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(t.scenarioFeedback.createdAt), desc(t.scenarioFeedback.id))
      .all() as ScenarioFeedback[];
  }

  /** Schließt eine Rückmeldung mit Antwort ab; `false`, wenn es sie nicht gibt. */
  answerScenarioFeedback(
    id: number,
    status: Exclude<FeedbackStatus, "offen">,
    answer: string,
    answeredAt: string = new Date().toISOString(),
  ): boolean {
    const result = this.#db
      .update(t.scenarioFeedback)
      .set({ status, answer, answeredAt })
      .where(eq(t.scenarioFeedback.id, id))
      .returning({ id: t.scenarioFeedback.id })
      .all();
    return result.length > 0;
  }

  /**
   * Meldet einen Nutzer an (ADR 0003): Die Adresse gibt es schon, dann zählt nur der Besuch; meldet sich ein Verwalter an und
   * hat der erste Nutzer noch keine Adresse, übernimmt er ihn samt den Daten aus der Zeit vor den Nutzern; sonst entsteht ein
   * neuer Nutzer mit dem Teil der Adresse vor dem `@` als Name.
   */
  signIn(email: string, admin: boolean, now: string = new Date().toISOString()): User {
    const address = email.trim().toLowerCase();
    return this.#transaction((tx) => {
      const known = tx.select().from(t.users).where(eq(t.users.email, address)).get();
      if (known) {
        // Ein Besuch zählt höchstens alle fünf Minuten, damit nicht jede Anfrage schreibt.
        if (known.lastSeenAt !== null && Date.parse(now) - Date.parse(known.lastSeenAt) < SEEN_EVERY_MS) return known;
        tx.update(t.users).set({ lastSeenAt: now }).where(eq(t.users.id, known.id)).run();
        return { ...known, lastSeenAt: now };
      }
      const name = address.split("@")[0] || address;
      if (admin) {
        const claimed = tx
          .update(t.users)
          .set({ email: address, name, lastSeenAt: now })
          .where(and(eq(t.users.id, FIRST_USER_ID), isNull(t.users.email)))
          .returning()
          .get();
        if (claimed) return claimed;
      }
      return tx.insert(t.users).values({ email: address, name, createdAt: now, lastSeenAt: now }).returning().get();
    });
  }

  user(id: number): User | null {
    return this.#db.select().from(t.users).where(eq(t.users.id, id)).get() ?? null;
  }

  /** Alle Nutzer nach dem ersten Besuch, mit der Zahl ihrer Portfolios und der Titel auf ihren Watchlists. */
  users(): UserOverview[] {
    const portfolios = this.#db.select({ n: count() }).from(t.portfolios).where(eq(t.portfolios.userId, t.users.id));
    const watched = this.#db
      .select({ n: sql`count(distinct ${t.watchlist.stockId})` })
      .from(t.watchlist)
      .where(eq(t.watchlist.userId, t.users.id));
    return this.#db
      .select({
        user: t.users,
        portfolios: sql<number>`(${portfolios})`.mapWith(Number),
        watched: sql<number>`(${watched})`.mapWith(Number),
      })
      .from(t.users)
      .orderBy(t.users.id)
      .all()
      .map((r) => ({ ...r.user, portfolios: r.portfolios, watched: r.watched }));
  }

  renameUser(id: number, name: string): void {
    this.#db.update(t.users).set({ name }).where(eq(t.users.id, id)).run();
  }

  /** Hält fest, dass ein Verwalter den Nutzer angesehen hat. */
  logUserView(userId: number, viewerId: number, at: string = new Date().toISOString()): void {
    this.#db.insert(t.userViews).values({ userId, viewerId, at }).run();
  }

  /** Wann wer den Nutzer angesehen hat, neueste zuerst. */
  userViews(userId: number, limit = 50): { at: string; viewer: string }[] {
    return this.#db
      .select({ at: t.userViews.at, viewer: sql<string>`coalesce(${t.users.name}, 'unbekannt')` })
      .from(t.userViews)
      .leftJoin(t.users, eq(t.users.id, t.userViews.viewerId))
      .where(eq(t.userViews.userId, userId))
      .orderBy(desc(t.userViews.at), desc(t.userViews.id))
      .limit(limit)
      .all();
  }

  /** Verschlüsselte Zugangsdaten des Nutzers bei einem Broker; `null`, wenn keine hinterlegt sind. */
  sealedCredentials(userId: number, broker: string): { sealed: string; updatedAt: string } | null {
    return (
      this.#db
        .select({ sealed: t.userCredentials.sealed, updatedAt: t.userCredentials.updatedAt })
        .from(t.userCredentials)
        .where(and(eq(t.userCredentials.userId, userId), eq(t.userCredentials.broker, broker)))
        .get() ?? null
    );
  }

  /** Wann der Nutzer seine Zugangsdaten je Broker zuletzt gespeichert hat. */
  credentialDates(userId: number): Map<string, string> {
    const rows = this.#db
      .select({ broker: t.userCredentials.broker, updatedAt: t.userCredentials.updatedAt })
      .from(t.userCredentials)
      .where(eq(t.userCredentials.userId, userId))
      .all();
    return new Map(rows.map((r) => [r.broker, r.updatedAt]));
  }

  storeSealedCredentials(userId: number, broker: string, sealed: string, updatedAt: string): void {
    this.#db
      .insert(t.userCredentials)
      .values({ userId, broker, sealed, updatedAt })
      .onConflictDoUpdate({ target: [t.userCredentials.userId, t.userCredentials.broker], set: { sealed, updatedAt } })
      .run();
  }

  deleteCredentials(userId: number, broker: string): void {
    this.#db
      .delete(t.userCredentials)
      .where(and(eq(t.userCredentials.userId, userId), eq(t.userCredentials.broker, broker)))
      .run();
  }

  /** Entfernt einen Nutzer mit seinen Portfolios (samt Bestand und Tagesständen), Watchlists, Depots, Zugangsdaten und dem Protokoll. */
  deleteUser(id: number): void {
    this.#transaction((tx) => {
      tx.delete(t.portfolios).where(eq(t.portfolios.userId, id)).run();
      tx.delete(t.watchlist).where(eq(t.watchlist.userId, id)).run();
      tx.delete(t.comdirectDepots).where(eq(t.comdirectDepots.userId, id)).run();
      tx.delete(t.userViews).where(eq(t.userViews.userId, id)).run();
      tx.delete(t.userCredentials).where(eq(t.userCredentials.userId, id)).run();
      tx.delete(t.inputOverrides).where(eq(t.inputOverrides.userId, id)).run();
      tx.delete(t.runUsage).where(eq(t.runUsage.userId, id)).run();
      tx.delete(t.runRequests).where(eq(t.runRequests.userId, id)).run();
      tx.delete(t.stockRequests).where(eq(t.stockRequests.userId, id)).run();
      tx.delete(t.settings)
        .where(inArray(t.settings.key, [`laeufe-limit:${id}`, `ntfy:${id}`, `ntfy-stand:${id}`]))
        .run();
      tx.delete(t.users).where(eq(t.users.id, id)).run();
    });
  }

  /** Läufe eines Nutzers seit `since` (ISO-Zeitpunkt, etwa Monatsanfang). */
  runsSince(userId: number, since: string): number {
    return (
      this.#db
        .select({ n: count() })
        .from(t.runUsage)
        .where(and(eq(t.runUsage.userId, userId), gte(t.runUsage.at, since)))
        .get()?.n ?? 0
    );
  }

  /** Zählt angestoßene Läufe, einen je Titel. */
  recordRuns(userId: number, stockIds: readonly string[], at: string = new Date().toISOString()): void {
    if (stockIds.length === 0) return;
    this.#db
      .insert(t.runUsage)
      .values(stockIds.map((stockId) => ({ userId, stockId, at })))
      .run();
  }

  /** Neue Anfrage nach mehr Läufen; liefert ihre Kennung. */
  addRunRequest(userId: number, reason: string, createdAt: string = new Date().toISOString()): number {
    return this.#db.insert(t.runRequests).values({ userId, reason, createdAt }).returning({ id: t.runRequests.id }).get().id;
  }

  /** Anfragen eines Nutzers oder (ohne Angabe) die offenen aller, neueste zuerst, mit dem Namen des Nutzers. */
  runRequests(options: { userId?: number; open?: boolean; limit?: number } = {}): RunRequest[] {
    const where = and(
      options.userId === undefined ? undefined : eq(t.runRequests.userId, options.userId),
      options.open ? eq(t.runRequests.status, "offen") : undefined,
    );
    return this.#db
      .select({ request: t.runRequests, name: sql<string>`coalesce(${t.users.name}, 'unbekannt')` })
      .from(t.runRequests)
      .leftJoin(t.users, eq(t.users.id, t.runRequests.userId))
      .where(where)
      .orderBy(desc(t.runRequests.createdAt), desc(t.runRequests.id))
      .limit(options.limit ?? 50)
      .all()
      .map(({ request, name }) => ({ ...request, status: request.status as RunRequest["status"], name }));
  }

  runRequest(id: number): RunRequest | null {
    return this.runRequests({ limit: 10_000 }).find((request) => request.id === id) ?? null;
  }

  /** Entscheidet eine offene Anfrage; eine schon entschiedene bleibt, wie sie ist. */
  decideRunRequest(
    id: number,
    decision: { status: "freigegeben" | "abgelehnt"; granted?: number; newLimit?: number | null; month: string },
    decidedAt: string = new Date().toISOString(),
  ): boolean {
    const result = this.#db
      .update(t.runRequests)
      .set({
        status: decision.status,
        granted: decision.granted ?? 0,
        newLimit: decision.newLimit ?? null,
        month: decision.month,
        decidedAt,
      })
      .where(and(eq(t.runRequests.id, id), eq(t.runRequests.status, "offen")))
      .run();
    return Number(result.changes) > 0;
  }

  addStockRequest(userId: number, query: string, createdAt: string = new Date().toISOString()): number {
    return this.#db.insert(t.stockRequests).values({ userId, query, createdAt }).returning({ id: t.stockRequests.id }).get().id;
  }

  /** Titelwünsche eines Nutzers oder (ohne Angabe) aller, neueste zuerst. */
  stockRequests(options: { userId?: number; open?: boolean; limit?: number } = {}): StockRequest[] {
    return this.#db
      .select({ request: t.stockRequests, name: sql<string>`coalesce(${t.users.name}, 'unbekannt')` })
      .from(t.stockRequests)
      .leftJoin(t.users, eq(t.users.id, t.stockRequests.userId))
      .where(
        and(
          options.userId === undefined ? undefined : eq(t.stockRequests.userId, options.userId),
          options.open ? eq(t.stockRequests.status, "offen") : undefined,
        ),
      )
      .orderBy(desc(t.stockRequests.id))
      .limit(options.limit ?? 50)
      .all()
      .map(({ request, name }) => ({ ...request, status: request.status as StockRequest["status"], name }));
  }

  /** Entscheidet einen offenen Wunsch; ein schon entschiedener bleibt, wie er ist. */
  decideStockRequest(id: number, status: "aufgenommen" | "abgelehnt", decidedAt: string = new Date().toISOString()): boolean {
    const result = this.#db
      .update(t.stockRequests)
      .set({ status, decidedAt })
      .where(and(eq(t.stockRequests.id, id), eq(t.stockRequests.status, "offen")))
      .run();
    return Number(result.changes) > 0;
  }

  /** Im Monat `month` (JJJJ-MM) zusätzlich freigegebene Läufe eines Nutzers. */
  grantedRuns(userId: number, month: string): number {
    return (
      this.#db
        .select({ n: sql<number>`coalesce(sum(${t.runRequests.granted}), 0)`.mapWith(Number) })
        .from(t.runRequests)
        .where(and(eq(t.runRequests.userId, userId), eq(t.runRequests.month, month), eq(t.runRequests.status, "freigegeben")))
        .get()?.n ?? 0
    );
  }

  /** Wert einer Einstellung; `null`, wenn sie nie gesetzt wurde. */
  setting(key: string): string | null {
    return this.#db.select({ value: t.settings.value }).from(t.settings).where(eq(t.settings.key, key)).get()?.value ?? null;
  }

  setSetting(key: string, value: string): void {
    const updatedAt = new Date().toISOString();
    this.#db
      .insert(t.settings)
      .values({ key, value, updatedAt })
      .onConflictDoUpdate({ target: t.settings.key, set: { value, updatedAt } })
      .run();
  }

  referenceRate(key: string): number | null {
    return this.referenceRateEntry(key)?.value ?? null;
  }

  /** Bezugsgröße mit dem Tag, für den sie gilt; `null`, wenn sie nie geladen wurde. */
  referenceRateEntry(key: string): { value: number; date: string } | null {
    return (
      this.#db
        .select({ value: t.referenceRates.value, date: t.referenceRates.date })
        .from(t.referenceRates)
        .where(eq(t.referenceRates.key, key))
        .get() ?? null
    );
  }

  /** Datum des jüngsten Kurses je Aktie. */
  latestPriceDates(): Map<string, string> {
    const rows = this.#db
      .select({ stockId: t.prices.stockId, date: max(t.prices.date) })
      .from(t.prices)
      .groupBy(t.prices.stockId)
      .all();
    return new Map(rows.flatMap((r) => (r.date === null ? [] : [[r.stockId, r.date] as const])));
  }

  /** Alle Berichts- und Kurswährungen der gespeicherten Aktien. */
  currencies(): string[] {
    const reporting = this.#db.select({ c: t.stocks.reportingCurrency }).from(t.stocks);
    const quoted = this.#db.select({ c: t.stocks.priceCurrency }).from(t.stocks);
    return reporting
      .union(quoted)
      .all()
      .map((r) => r.c)
      .filter((c) => c !== "");
  }

  saveScreening(rows: readonly ScreeningRow[]): void {
    this.#transaction((tx) => {
      for (const { stockId, ...values } of rows) {
        tx.insert(t.screening)
          .values({ stockId, ...values })
          .onConflictDoUpdate({ target: t.screening.stockId, set: values })
          .run();
      }
    });
  }

  /** Ersetzt die Kennzahlen einer Strategie für den Datenvorrat (`strategy_screening`) durch die dieses Laufs. */
  saveStrategyScreening(strategy: string, date: string, rows: readonly StrategyScreeningRow[]): void {
    this.#transaction((tx) => {
      tx.delete(t.strategyScreening).where(eq(t.strategyScreening.strategy, strategy)).run();
      for (const row of rows)
        tx.insert(t.strategyScreening)
          .values({ strategy, date, ...row })
          .run();
    });
  }

  /** Reihenfolge der Listen im Datenvorrat; Liste und Vorheriger/Nächster müssen dieselbe sehen. */
  static readonly #strategyOrder = [
    sql`${t.strategyScreening.doubtful} IS NOT NULL`,
    sql`${t.strategyScreening.metric} IS NULL`,
    desc(t.strategyScreening.metric),
    asc(t.stocks.id),
  ];
  static readonly #screeningOrder = [desc(t.screening.innerReturn), asc(t.stocks.id)];

  #strategyRated(strategy: string, filter: ScreeningFilter): SQL | undefined {
    return this.#screeningWhere(
      { region: filter.region, query: filter.query, outsideWatchlist: filter.outsideWatchlist, user: filter.user },
      eq(t.strategyScreening.strategy, strategy),
      // Zweifelhafte Werte (die Dividendenrendite speichert sie ohne Kennzahl) nur auf Wunsch, hinter allen anderen.
      filter.includeImplausible
        ? or(gt(t.strategyScreening.metric, 0), isNotNull(t.strategyScreening.doubtful))
        : and(gt(t.strategyScreening.metric, 0), isNull(t.strategyScreening.doubtful)),
    );
  }

  /**
   * Titel mit Kennzahl über null nach einer anderen Strategie als der Rückflussrendite, höchste zuerst; mit `includeImplausible`
   * dazu die zweifelhaften, auch ohne Kennzahl, am Ende. Es zählen nur Suche, Region, `outsideWatchlist` und `includeImplausible` des Filters;
   * Risiko, Rendite und Bewertung sind die der Rückflussrendite.
   */
  strategyScreening(
    strategy: string,
    filter: ScreeningFilter,
    limit: number,
    offset = 0,
  ): { stock: Stock; row: StrategyScreeningRow & { date: string } }[] {
    return this.#db
      .select({ stock: t.stocks, row: t.strategyScreening })
      .from(t.strategyScreening)
      .innerJoin(t.stocks, eq(t.stocks.id, t.strategyScreening.stockId))
      .where(this.#strategyRated(strategy, filter))
      .orderBy(...Database.#strategyOrder)
      .limit(limit)
      .offset(offset)
      .all()
      .map(({ stock, row }) => ({
        stock: toStock(stock),
        row: { stockId: row.stockId, date: row.date, metric: row.metric, doubtful: row.doubtful },
      }));
  }

  /** Kennungen aller Titel in der Reihenfolge von `strategyScreening`, ohne Begrenzung (Vorheriger/Nächster). */
  strategyScreeningIds(strategy: string, filter: ScreeningFilter): string[] {
    return this.#db
      .select({ id: t.stocks.id })
      .from(t.strategyScreening)
      .innerJoin(t.stocks, eq(t.stocks.id, t.strategyScreening.stockId))
      .where(this.#strategyRated(strategy, filter))
      .orderBy(...Database.#strategyOrder)
      .all()
      .map((r) => r.id);
  }

  /** Anzahl der Titel, die `strategyScreening` ohne Begrenzung liefern würde. */
  countStrategyScreening(strategy: string, filter: ScreeningFilter): number {
    return this.#db
      .select({ n: count() })
      .from(t.strategyScreening)
      .innerJoin(t.stocks, eq(t.stocks.id, t.strategyScreening.stockId))
      .where(this.#strategyRated(strategy, filter))
      .get()!.n;
  }

  /** Bedingungen der Titelsuche im Datenvorrat. Nur Stammaktien: Vorzugspapiere und Anleihen tragen die Zahlen des Mutterkonzerns. */
  #screeningWhere(filter: ScreeningFilter, ...extra: (SQL | undefined)[]): SQL | undefined {
    const pattern = filter.query ? containing(filter.query) : null;
    return and(
      isNull(t.stocks.delistedOn),
      or(isNull(t.stocks.securityType), eq(t.stocks.securityType, "Common Stock")),
      filter.region ? eq(t.stocks.region, filter.region) : undefined,
      pattern ? or(likeEscaped(t.stocks.name, pattern), likeEscaped(t.stocks.id, pattern), likeEscaped(t.stocks.isin, pattern)) : undefined,
      this.#assessedWhere(filter.assessed),
      filter.outsideWatchlist ? notInArray(t.stocks.id, this.#watchlistIds(filter.outsideWatchlist, filter.user)) : undefined,
      ...extra,
    );
  }

  #assessedWhere(assessed: ScreeningFilter["assessed"]): SQL | undefined {
    if (!assessed) return undefined;
    const anyInput = sql`EXISTS (SELECT 1 FROM ${t.manualInputs} WHERE ${t.manualInputs.stockId} = ${t.stocks.id})`;
    if (assessed === "offen") return sql`NOT ${anyInput}`;
    if (assessed === "bewertet") return anyInput;
    // substr statt LIKE: LIKE ist in SQLite ohne Rücksicht auf Groß- und Kleinschreibung, startsWith in sourceOfNote nicht.
    const startsWith = (prefix: string) =>
      sql`EXISTS (SELECT 1 FROM ${t.manualInputs} WHERE ${t.manualInputs.stockId} = ${t.stocks.id} AND substr(${t.manualInputs.note}, 1, ${prefix.length}) = ${prefix})`;
    const opus = startsWith(OPUS_MARK);
    if (assessed === "opus") return opus;
    return sql`${startsWith(MODEL_NOTE.haiku)} AND NOT ${opus}`;
  }

  #rated(filter: ScreeningFilter): SQL | undefined {
    return this.#screeningWhere(
      filter,
      sql`${t.screening.innerReturn} IS NOT NULL`,
      filter.includeImplausible ? undefined : eq(t.screening.implausible, false),
      filter.maxRisk !== undefined ? lte(t.screening.riskScore, filter.maxRisk) : undefined,
      filter.maxReturn !== undefined ? lte(t.screening.innerReturn, filter.maxReturn) : undefined,
    );
  }

  /**
   * Titel mit berechenbarer innerer Rendite, höchste zuerst.
   * @param filter `region` und `maxRisk` (Risikowert höchstens) sind optional; `query` sucht in Name und Symbol.
   * @param offset Wie viele Treffer übersprungen werden (Blättern).
   */
  screening(filter: ScreeningFilter, limit: number, offset = 0): { stock: Stock; row: ScreeningRow }[] {
    return this.#db
      .select({ stock: t.stocks, row: t.screening })
      .from(t.screening)
      .innerJoin(t.stocks, eq(t.stocks.id, t.screening.stockId))
      .where(this.#rated(filter))
      .orderBy(...Database.#screeningOrder)
      .limit(limit)
      .offset(offset)
      .all()
      .map((r) => ({ stock: toStock(r.stock), row: r.row }));
  }

  /** Kennungen aller Titel in der Reihenfolge von `screening`, ohne Begrenzung (Vorheriger/Nächster). */
  screeningIds(filter: ScreeningFilter): string[] {
    return this.#db
      .select({ id: t.stocks.id })
      .from(t.screening)
      .innerJoin(t.stocks, eq(t.stocks.id, t.screening.stockId))
      .where(this.#rated(filter))
      .orderBy(...Database.#screeningOrder)
      .all()
      .map((r) => r.id);
  }

  /** Anzahl der Titel, die `screening` ohne Begrenzung liefern würde. */
  countScreening(filter: ScreeningFilter): number {
    return this.#db
      .select({ n: count() })
      .from(t.screening)
      .innerJoin(t.stocks, eq(t.stocks.id, t.screening.stockId))
      .where(this.#rated(filter))
      .get()!.n;
  }

  /** Warum eine Rendite fehlt, in der Reihenfolge der Prüfung. */
  static readonly #gapSql = sql<RatingGap>`CASE
    WHEN ${t.screening.price} IS NULL AND EXISTS (SELECT 1 FROM ${t.priceFailures} WHERE ${t.priceFailures.stockId} = ${t.screening.stockId}) THEN 'kurs-nicht-abrufbar'
    WHEN ${t.screening.price} IS NULL THEN 'kein-kurs'
    WHEN ${t.screening.payoutLevel} IS NULL THEN 'rueckfluss-fehlt'
    WHEN ${t.screening.payoutLevel} <= 0 THEN 'rueckfluss-null'
    WHEN ${t.screening.growth} IS NULL THEN 'wachstum-fehlt'
    ELSE 'keine-loesung' END`;

  /** Titel ohne berechenbare Rendite je Grund, soweit Region und Suche passen. */
  ratingGaps(filter: Pick<ScreeningFilter, "region" | "query" | "assessed">): Record<RatingGap, number> {
    const rows = this.#db
      .select({ gap: Database.#gapSql, n: count() })
      .from(t.screening)
      .innerJoin(t.stocks, eq(t.stocks.id, t.screening.stockId))
      .where(this.#screeningWhere(filter, sql`${t.screening.innerReturn} IS NULL`))
      .groupBy(Database.#gapSql)
      .all();
    const result: Record<RatingGap, number> = {
      "kurs-nicht-abrufbar": 0,
      "kein-kurs": 0,
      "rueckfluss-fehlt": 0,
      "rueckfluss-null": 0,
      "wachstum-fehlt": 0,
      "keine-loesung": 0,
    };
    for (const row of rows) result[row.gap] = row.n;
    return result;
  }

  /** Titel ohne berechenbare Rendite aus einem Grund, nach Name. */
  unrated(
    gap: RatingGap,
    filter: Pick<ScreeningFilter, "region" | "query" | "assessed">,
    limit: number,
    offset = 0,
  ): { stock: Stock; row: ScreeningRow }[] {
    return this.#db
      .select({ stock: t.stocks, row: t.screening })
      .from(t.screening)
      .innerJoin(t.stocks, eq(t.stocks.id, t.screening.stockId))
      .where(this.#screeningWhere(filter, sql`${t.screening.innerReturn} IS NULL`, sql`${Database.#gapSql} = ${gap}`))
      .orderBy(asc(t.stocks.name))
      .limit(limit)
      .offset(offset)
      .all()
      .map((r) => ({ stock: toStock(r.stock), row: r.row }));
  }

  /**
   * Abdeckung des Datenvorrats je Börse (Endung des Symbols) und Sitzland, nur Stammaktien wie im Screening.
   * „Bewertet“ zählt Titel mit innerer Rendite, die nicht als unplausibel ausgeblendet sind.
   */
  coverage(): CoverageRow[] {
    const rows = this.#db
      .select({
        id: t.stocks.id,
        region: t.stocks.region,
        country: t.stocks.country,
        rated: sql<number>`${t.screening.innerReturn} IS NOT NULL AND NOT ${t.screening.implausible}`.mapWith(Number),
      })
      .from(t.stocks)
      .leftJoin(t.screening, eq(t.screening.stockId, t.stocks.id))
      .where(and(isNull(t.stocks.delistedOn), or(isNull(t.stocks.securityType), eq(t.stocks.securityType, "Common Stock"))))
      .all();
    const groups = new Map<string, CoverageRow>();
    for (const row of rows) {
      const exchange = row.id.slice(row.id.lastIndexOf(".") + 1);
      const key = `${exchange}|${row.region}|${row.country}`;
      const group = groups.get(key) ?? { exchange, region: row.region, country: row.country, stocks: 0, rated: 0 };
      group.stocks++;
      if (row.rated) group.rated++;
      groups.set(key, group);
    }
    return [...groups.values()];
  }

  /** Regionen, für die es Titel gibt. */
  regions(): string[] {
    return this.#db
      .selectDistinct({ region: t.stocks.region })
      .from(t.stocks)
      .where(isNull(t.stocks.delistedOn))
      .orderBy(asc(t.stocks.region))
      .all()
      .map((r) => r.region);
  }

  /** Bewahrt die unveränderte Antwort eines Anbieters auf; je Aktie und Art gilt die jüngste. */
  saveRawDocument(stockId: string, kind: string, body: string): void {
    const values = { fetchedAt: new Date().toISOString(), body: gzipSync(body) };
    this.#db
      .insert(t.rawDocuments)
      .values({ stockId, kind, ...values })
      .onConflictDoUpdate({ target: [t.rawDocuments.stockId, t.rawDocuments.kind], set: values })
      .run();
  }

  /**
   * Stellt einen Lauf in die Warteschlange. Wartet oder läuft schon einer derselben Art mit denselben Parametern,
   * bleibt es bei diesem (kein doppelter Verbrauch des Tagesbudgets durch zweimal Klicken).
   */
  enqueueJob(kind: string, args: unknown): { id: number; existing: boolean } {
    const serialized = JSON.stringify(args);
    return this.#transaction((tx) => {
      const same = tx
        .select()
        .from(t.jobs)
        .where(and(eq(t.jobs.kind, kind), or(eq(t.jobs.status, "queued"), eq(t.jobs.status, "running"))))
        .all()
        .find((job) => JSON.stringify(job.args) === serialized);
      if (same) return { id: same.id, existing: true };
      const { id } = tx
        .insert(t.jobs)
        .values({ kind, args, status: "queued", createdAt: new Date().toISOString() })
        .returning({ id: t.jobs.id })
        .get();
      return { id, existing: false };
    });
  }

  job(id: number): Job | null {
    const row = this.#db.select().from(t.jobs).where(eq(t.jobs.id, id)).get();
    return row ? toJob(row) : null;
  }

  /** Jüngste Läufe zuerst. */
  jobs(limit: number): Job[] {
    return this.#db.select().from(t.jobs).orderBy(desc(t.jobs.id)).limit(limit).all().map(toJob);
  }

  /** Laufende und wartende Läufe in der Reihenfolge, in der der Worker sie abarbeitet. */
  activeJobs(): Job[] {
    return this.#db
      .select()
      .from(t.jobs)
      .where(or(eq(t.jobs.status, "running"), eq(t.jobs.status, "queued")))
      .orderBy(asc(t.jobs.id))
      .all()
      .map(toJob);
  }

  /**
   * Nimmt den ältesten wartenden Lauf und markiert ihn als laufend; `null`, wenn keiner wartet.
   * @param kinds nur diese Arten (`only`) oder alle außer diesen (`except`).
   */
  claimNextJob(kinds: { only?: readonly string[]; except?: readonly string[] } = {}): Job | null {
    return this.#transaction((tx) => {
      const next = tx
        .select()
        .from(t.jobs)
        .where(
          and(
            eq(t.jobs.status, "queued"),
            kinds.only ? inArray(t.jobs.kind, [...kinds.only]) : undefined,
            kinds.except ? notInArray(t.jobs.kind, [...kinds.except]) : undefined,
          ),
        )
        .orderBy(asc(t.jobs.id))
        .limit(1)
        .get();
      if (!next) return null;
      const startedAt = new Date().toISOString();
      tx.update(t.jobs).set({ status: "running", startedAt }).where(eq(t.jobs.id, next.id)).run();
      return toJob({ ...next, status: "running", startedAt });
    });
  }

  updateJobProgress(id: number, progress: { done: number | null; total: number | null; log: string }): void {
    this.#db
      .update(t.jobs)
      .set({ progressDone: progress.done, progressTotal: progress.total, log: progress.log })
      .where(eq(t.jobs.id, id))
      .run();
  }

  finishJob(id: number, status: "done" | "failed" | "cancelled", summary: string, log: string): void {
    this.#db.update(t.jobs).set({ status, summary, log, finishedAt: new Date().toISOString() }).where(eq(t.jobs.id, id)).run();
  }

  /** Ein wartender Lauf entfällt sofort; ein laufender hört beim nächsten Titel auf. */
  requestJobCancel(id: number): void {
    const job = this.job(id);
    if (job?.status === "queued") this.finishJob(id, "cancelled", "abgebrochen, bevor er begann", "");
    else if (job?.status === "running") this.#db.update(t.jobs).set({ cancelRequested: true }).where(eq(t.jobs.id, id)).run();
  }

  isJobCancelRequested(id: number): boolean {
    return this.#db.select({ c: t.jobs.cancelRequested }).from(t.jobs).where(eq(t.jobs.id, id)).get()?.c === true;
  }

  /** Speichert die jüngsten Vorschläge des Einstufers für eine Aktie; ältere werden ersetzt. */
  saveJudgement(stockId: string, judgement: StoredJudgement): void {
    this.#db
      .insert(t.judgements)
      .values({ stockId, ...judgement })
      .onConflictDoUpdate({ target: t.judgements.stockId, set: judgement })
      .run();
  }

  saveModelCall(call: Omit<ModelCall, "id">): void {
    this.#db.insert(t.modelCalls).values(call).run();
  }

  /** Aufrufe von Gemini in einem Monat (`YYYY-MM`), älteste zuerst. */
  modelCalls(month: string): ModelCall[] {
    return this.#db
      .select()
      .from(t.modelCalls)
      .where(like(t.modelCalls.at, `${month}-%`))
      .orderBy(asc(t.modelCalls.at))
      .all();
  }

  /**
   * Die jüngsten Messungen eines Teils (Einstufer oder Recherche) eines Modells, jüngste zuerst: Grundlage der Kostenschätzung
   * (`src/jobs/judgeCost.ts`). Gefiltert wird vor dem Abschneiden, sonst verdrängten Läufe ohne Recherche oder mit einem anderen
   * Modell die Messungen; die Zeile trägt nur den gefragten Teil.
   */
  judgementUsages(
    part: "judge" | "research",
    modelPrefix: string,
    limit: number,
  ): { judgeModel: string; researchModel: string | null; usage: JudgementUsage }[] {
    const model = part === "judge" ? t.judgements.judgeModel : t.judgements.researchModel;
    return this.#db
      .select({ judgeModel: t.judgements.judgeModel, researchModel: t.judgements.researchModel, usage: t.judgements.usage })
      .from(t.judgements)
      .where(and(like(model, `${modelPrefix}%`), sql`json_extract(${t.judgements.usage}, ${`$.${part}`}) is not null`))
      .orderBy(desc(t.judgements.createdAt))
      .limit(limit)
      .all()
      .flatMap((row) =>
        row.usage
          ? [
              {
                judgeModel: row.judgeModel,
                researchModel: row.researchModel,
                usage: part === "judge" ? { judge: row.usage.judge, research: null } : { judge: null, research: row.usage.research },
              },
            ]
          : [],
      );
  }

  /** Ob und wann für die Titel zuletzt recherchiert wurde, ohne die Texte zu laden (Kostenschätzung vor dem Einstufen). */
  researchDates(
    ids: readonly string[],
  ): Map<string, { research: boolean; researchModel: string | null; researchedAt: string | null; createdAt: string }> {
    if (ids.length === 0) return new Map();
    const rows = this.#db
      .select({
        stockId: t.judgements.stockId,
        research: sql<number>`${t.judgements.research} is not null`.mapWith(Number),
        researchModel: t.judgements.researchModel,
        researchedAt: t.judgements.researchedAt,
        createdAt: t.judgements.createdAt,
      })
      .from(t.judgements)
      .where(inArray(t.judgements.stockId, [...ids]))
      .all();
    return new Map(rows.map(({ stockId, research, ...rest }) => [stockId, { ...rest, research: research === 1 }]));
  }

  judgement(stockId: string): StoredJudgement | null {
    const row = this.#db.select().from(t.judgements).where(eq(t.judgements.stockId, stockId)).get();
    if (!row) return null;
    const { stockId: _, ...judgement } = row;
    return judgement;
  }

  /** Kennungen aller Aktien, zu denen eine Rohantwort dieser Art vorliegt. */
  stockIdsWithRawDocument(kind: string): Set<string> {
    const rows = this.#db.select({ id: t.rawDocuments.stockId }).from(t.rawDocuments).where(eq(t.rawDocuments.kind, kind)).all();
    return new Set(rows.map((r) => r.id));
  }

  /** Zeitpunkt des letzten Abrufs je Aktie für diese Art; Aktien ohne Rohantwort fehlen. */
  rawDocumentDates(kind: string): Map<string, string> {
    const rows = this.#db
      .select({ id: t.rawDocuments.stockId, fetchedAt: t.rawDocuments.fetchedAt })
      .from(t.rawDocuments)
      .where(eq(t.rawDocuments.kind, kind))
      .all();
    return new Map(rows.map((r) => [r.id, r.fetchedAt]));
  }

  /**
   * Titel, deren Abschlüsse wahrscheinlich ein neues Geschäftsjahr verpasst haben: Das jüngste Jahr liegt vor dem
   * Vorjahr von `today`, und der letzte Abruf, auch ein vergeblicher, ist älter als `minAgeDays` (sonst gibt es schlicht noch keinen neuen Bericht).
   */
  staleFundamentals(kind: string, today: string, minAgeDays = 90): string[] {
    // Abschlüsse kommen von März bis Mai; vorher fehlt das Vorjahr bei fast allen und ein Auffrischen brächte nichts.
    const cutoff = new Date(Date.parse(today) - minAgeDays * 86_400_000).toISOString();
    const rows = this.#client
      .prepare(
        `SELECT r.stock_id AS id FROM raw_documents r LEFT JOIN fundamentals f ON f.stock_id = r.stock_id
         WHERE r.kind = ? AND r.fetched_at < ?
           AND NOT EXISTS (SELECT 1 FROM history_loaded h WHERE h.stock_id = r.stock_id AND h.kind = ? AND h.fetched_at >= ?)
         GROUP BY r.stock_id HAVING COALESCE(MAX(f.fiscal_year), 0) < ?`,
      )
      .all(kind, cutoff, FUNDAMENTALS_TRIED_KIND, cutoff, expectedFiscalYear(today)) as { id: string }[];
    return rows.map((r) => r.id).sort();
  }

  /**
   * Gehaltene Titel, die nicht auf der Watchlist stehen, mit den Portfolios, die sie halten. Sie bleiben für ihr Portfolio
   * Kandidat (`loadPortfolio`), fehlen aber auf der Seite Watchlist; die nennt sie deshalb.
   */
  heldOutsideWatchlist(strategyId: string, user: number): { stock: Stock; portfolios: string[] }[] {
    const rows = this.#db
      .select({ stock: t.stocks, portfolio: t.portfolios.name })
      .from(t.holdings)
      .innerJoin(t.stocks, eq(t.stocks.id, t.holdings.stockId))
      .innerJoin(t.portfolios, eq(t.portfolios.id, t.holdings.portfolioId))
      .where(and(gt(t.holdings.shares, 0), eq(t.portfolios.userId, user), notInArray(t.stocks.id, this.#watchlistIds(strategyId, user))))
      .orderBy(t.stocks.name, t.portfolios.name)
      .all();
    const byStock = new Map<string, { stock: Stock; portfolios: string[] }>();
    for (const { stock, portfolio } of rows) {
      const entry = byStock.get(stock.id) ?? { stock: toStock(stock), portfolios: [] };
      entry.portfolios.push(portfolio);
      byStock.set(stock.id, entry);
    }
    return [...byStock.values()];
  }

  /** Titel, die in irgendeinem Portfolio (mit `user` in einem des Nutzers) mit Stückzahl über 0 stehen. */
  heldStockIds(user?: number): Set<string> {
    const rows = this.#db
      .selectDistinct({ id: t.holdings.stockId })
      .from(t.holdings)
      .innerJoin(t.portfolios, eq(t.portfolios.id, t.holdings.portfolioId))
      .where(and(gt(t.holdings.shares, 0), user === undefined ? undefined : eq(t.portfolios.userId, user)))
      .all();
    return new Set(rows.map((r) => r.id));
  }

  /** Titel mit berechenbarer innerer Rendite im Screening. */
  ratedStockIds(): Set<string> {
    const rows = this.#db.select({ id: t.screening.stockId }).from(t.screening).where(sql`${t.screening.innerReturn} IS NOT NULL`).all();
    return new Set(rows.map((r) => r.id));
  }

  /** Zeitpunkt des Abrufs einer Rohantwort, ohne sie zu lesen und zu entpacken; `null`, wenn keine gespeichert ist. */
  deleteRawDocument(stockId: string, kind: string): void {
    this.#db
      .delete(t.rawDocuments)
      .where(and(eq(t.rawDocuments.stockId, stockId), eq(t.rawDocuments.kind, kind)))
      .run();
  }

  rawDocumentFetchedAt(stockId: string, kind: string): string | null {
    const row = this.#client.prepare("SELECT fetched_at FROM raw_documents WHERE stock_id = ? AND kind = ?").get(stockId, kind) as
      | { fetched_at: string }
      | undefined;
    return row?.fetched_at ?? null;
  }

  rawDocument(stockId: string, kind: string): { fetchedAt: string; body: string } | null {
    // Roh gelesen: ältere Einträge liegen noch als ungepackter Text vor, neue gzip-gepackt.
    const row = this.#client.prepare("SELECT fetched_at, body FROM raw_documents WHERE stock_id = ? AND kind = ?").get(stockId, kind) as
      | { fetched_at: string; body: string | Uint8Array }
      | undefined;
    if (!row) return null;
    const body =
      typeof row.body === "string"
        ? row.body
        : isGzip(row.body)
          ? gunzipSync(row.body).toString("utf8")
          : Buffer.from(row.body).toString("utf8");
    return { fetchedAt: row.fetched_at, body };
  }

  /** Packt Rohantworten, die noch ungepackt gespeichert sind, und gibt den Platz frei. Liefert die Anzahl. */
  compressRawDocuments(): number {
    const pending = this.#client
      .prepare("SELECT stock_id, kind FROM raw_documents WHERE typeof(body) = 'text' OR substr(body, 1, 2) != x'1f8b'")
      .all() as { stock_id: string; kind: string }[];
    for (const { stock_id, kind } of pending) {
      const document = this.rawDocument(stock_id, kind);
      if (document) this.saveRawDocument(stock_id, kind, document.body);
    }
    // Immer: auch Migrationen, die Tabellen neu aufbauen, hinterlassen freie Seiten.
    this.#client.exec("VACUUM");
    return pending.length;
  }

  /** Setzt Land und Region für Titel im Datenvorrat; Stammdaten der Watchlist bleiben unberührt. */
  setSeatInStockpile(id: string, country: string, region: string): void {
    this.#db
      .update(t.stocks)
      .set({ country, region })
      .where(and(eq(t.stocks.id, id), notInArray(t.stocks.id, this.#watchlistIds())))
      .run();
  }

  /** Art des Wertpapiers laut Anbieter, z. B. "Common Stock". */
  setSecurityType(id: string, type: string): void {
    this.#db.update(t.stocks).set({ securityType: type }).where(eq(t.stocks.id, id)).run();
  }

  /** Ändert das Kürzel eines Titels von Yahoo (Aktienseite), z. B. nach einer falsch gefundenen Notiz. */
  setYahooSymbol(id: string, symbol: string): void {
    this.#db
      .update(t.stocks)
      .set({ yahooSymbol: symbol })
      .where(and(eq(t.stocks.id, id), eq(t.stocks.source, "yahoo")))
      .run();
  }

  /** ISIN einer Notiz (aus den Stammdaten des Anbieters oder der Aufnahme über die ISIN). */
  setIsin(id: string, isin: string): void {
    this.#db.update(t.stocks).set({ isin }).where(eq(t.stocks.id, id)).run();
  }

  /** Notizen je ISIN; eine ISIN kann an mehreren Börsen notieren. Unbekannte ISINs fehlen in der Antwort. */
  stockIdsByIsin(isins: readonly string[]): Map<string, string[]> {
    const found = new Map<string, string[]>();
    if (isins.length === 0) return found;
    const rows = this.#db
      .select({ id: t.stocks.id, isin: t.stocks.isin })
      .from(t.stocks)
      .where(inArray(t.stocks.isin, [...isins]))
      .orderBy(t.stocks.id)
      .all();
    for (const row of rows) found.set(row.isin!, [...(found.get(row.isin!) ?? []), row.id]);
    return found;
  }

  /** Die Aktien aus `ids`, für die noch keine ISIN gespeichert ist. */
  stockIdsWithoutIsin(ids: readonly string[]): string[] {
    if (ids.length === 0) return [];
    return this.#db
      .select({ id: t.stocks.id })
      .from(t.stocks)
      .where(and(inArray(t.stocks.id, [...new Set(ids)]), isNull(t.stocks.isin)))
      .orderBy(t.stocks.id)
      .all()
      .map((r) => r.id);
  }

  /** Wechselt Strategie und Profil; ab dem nächsten Lauf gilt das neue Zielportfolio, die Tagesstände davor bleiben. */
  setPortfolioStrategy(portfolioId: number, strategy: string, profile: string): void {
    this.#db.update(t.portfolios).set({ strategy, profile }).where(eq(t.portfolios.id, portfolioId)).run();
  }

  setSelection(portfolioId: number, selection: PortfolioSelection): void {
    this.#db.update(t.portfolios).set({ selection }).where(eq(t.portfolios.id, portfolioId)).run();
  }

  setComdirectDepot(portfolioId: number, depotId: string | null): void {
    this.#db.update(t.portfolios).set({ comdirectDepotId: depotId }).where(eq(t.portfolios.id, portfolioId)).run();
  }

  /**
   * Ersetzt den ganzen Bestand eines Portfolios in einem Schritt: Barbestand, sonstige Anlagen, Stückzahlen und die Positionen
   * ohne zugeordnete Aktie. Was nicht übergeben wird, fällt weg.
   */
  replaceHoldings(
    portfolioId: number,
    bestand: { cashEur: number; otherEur: number; shares: ReadonlyMap<string, number>; unmatched?: readonly UnmatchedPosition[] },
  ): void {
    this.#transaction((tx) => {
      tx.delete(t.unmatchedPositions).where(eq(t.unmatchedPositions.portfolioId, portfolioId)).run();
      // Dieselbe Kennung zweimal (zwei Lagerstellen einer Anleihe) wird zusammengezählt.
      const merged = new Map<string, UnmatchedPosition>();
      for (const position of bestand.unmatched ?? []) {
        const known = merged.get(position.isin);
        merged.set(position.isin, {
          ...position,
          quantity: (known?.quantity ?? 0) + position.quantity,
          valueEur:
            known && known.valueEur !== null && position.valueEur !== null
              ? known.valueEur + position.valueEur
              : (position.valueEur ?? known?.valueEur ?? null),
        });
      }
      for (const position of merged.values())
        tx.insert(t.unmatchedPositions)
          .values({ portfolioId, ...position })
          .run();
      tx.update(t.portfolios).set({ cashEur: bestand.cashEur, otherEur: bestand.otherEur }).where(eq(t.portfolios.id, portfolioId)).run();
      tx.delete(t.holdings).where(eq(t.holdings.portfolioId, portfolioId)).run();
      for (const [stockId, shares] of bestand.shares) {
        if (shares > 0) tx.insert(t.holdings).values({ portfolioId, stockId, shares }).run();
      }
    });
  }

  /** Sektor nach GICS laut Anbieter. */
  setGicSector(id: string, gicSector: string): void {
    this.#db.update(t.stocks).set({ gicSector }).where(eq(t.stocks.id, id)).run();
  }

  /**
   * Gegenprobe zur Aktienzahl und Stichtag des letzten Abschlusses (`parseListing`). Die Aktienzahl der Notiz ist der Börsenwert
   * durch den Kurs von `fetchedOn`, dem Tag, an dem der Anbieter ihn nannte; ohne Kurs in den Tagen danach gilt der jüngste.
   */
  setListing(
    id: string,
    listing: { marketCap: number | null; providerQuarter: string | null; lastReport: string | null },
    fetchedOn: string,
  ): void {
    const since = new Date(Date.parse(fetchedOn) - 7 * 86_400_000).toISOString().slice(0, 10);
    const close = (this.closesSince(id, since).findLast((price) => price.date <= fetchedOn) ?? this.latestPrice(id))?.close;
    this.#db
      .update(t.stocks)
      .set({
        providerShares: listing.marketCap !== null && close ? listing.marketCap / close : 0,
        providerQuarter: listing.providerQuarter ?? "",
        lastReport: listing.lastReport ?? "",
      })
      .where(eq(t.stocks.id, id))
      .run();
  }

  /** Titel mit gespeicherter Rohantwort, die noch nicht auf `setListing` hin gelesen wurde. */
  stockIdsWithoutListing(kind: string): string[] {
    return this.#db
      .select({ id: t.stocks.id })
      .from(t.stocks)
      .innerJoin(t.rawDocuments, and(eq(t.rawDocuments.stockId, t.stocks.id), eq(t.rawDocuments.kind, kind)))
      .where(isNull(t.stocks.lastReport))
      .all()
      .map((r) => r.id);
  }

  /** Prüfvermerke eines Titels nach Herkunft. */
  dataChecks(stockId: string): Partial<Record<DataCheckSource, DataCheck>> {
    const rows = this.#db.select().from(t.dataChecks).where(eq(t.dataChecks.stockId, stockId)).all();
    return Object.fromEntries(rows.map(({ stockId: _, source, ...check }) => [source, { ...check, state: check.state as DataCheckState }]));
  }

  /** Setzt den Prüfvermerk einer Herkunft; es gilt immer nur der jüngste. */
  saveDataCheck(stockId: string, source: DataCheckSource, check: DataCheck): void {
    this.#db
      .insert(t.dataChecks)
      .values({ stockId, source, ...check })
      .onConflictDoUpdate({ target: [t.dataChecks.stockId, t.dataChecks.source], set: check })
      .run();
  }

  deleteDataCheck(stockId: string, source: DataCheckSource): void {
    this.#db
      .delete(t.dataChecks)
      .where(and(eq(t.dataChecks.stockId, stockId), eq(t.dataChecks.source, source)))
      .run();
  }

  /** Trägt das Gründungsjahr nach, wenn noch keines gesetzt ist. */
  setFoundedYearIfMissing(id: string, year: number): void {
    this.#db
      .update(t.stocks)
      .set({ foundedYear: year })
      .where(and(eq(t.stocks.id, id), isNull(t.stocks.foundedYear)))
      .run();
  }

  /** Geschäftsjahre, die nicht vom Anbieter stammen, sondern aus einem Geschäftsbericht oder per CSV. */
  ownFiscalYears(stockId: string): Set<number> {
    const rows = this.#db
      .select({ year: t.fundamentals.fiscalYear })
      .from(t.fundamentals)
      .where(and(eq(t.fundamentals.stockId, stockId), ne(t.fundamentals.source, "eodhd")))
      .all();
    return new Set(rows.map((r) => r.year));
  }

  /** Jüngstes gespeichertes Geschäftsjahr einer Aktie. */
  latestFiscalYear(stockId: string): number | null {
    return (
      this.#db
        .select({ year: max(t.fundamentals.fiscalYear) })
        .from(t.fundamentals)
        .where(eq(t.fundamentals.stockId, stockId))
        .get()?.year ?? null
    );
  }

  /** Geschäftsjahre einer Aktie, ältestes zuerst. */
  fundamentals(stockId: string): FundamentalsYear[] {
    return this.#db
      .select()
      .from(t.fundamentals)
      .where(eq(t.fundamentals.stockId, stockId))
      .orderBy(t.fundamentals.fiscalYear)
      .all()
      .map((r) => {
        const year = { fiscalYear: r.fiscalYear } as FundamentalsYear;
        for (const field of FUNDAMENTAL_FIELDS) year[field] = r[field];
        return year;
      });
  }

  /**
   * Schreibt das Zielportfolio eines Tages in das Vorwärtsprotokoll; ein früherer Eintrag desselben Tages wird ersetzt.
   * `done` ist die Einstellung, die den Eintrag als erledigt markiert; sie wird in derselben Transaktion gesetzt.
   */
  saveForwardLog(
    date: string,
    arm: string,
    profile: string,
    stamp: ForwardStamp,
    rows: readonly ForwardLogRow[],
    done: { key: string; value: string },
  ): void {
    this.#transaction((tx) => {
      tx.delete(t.forwardLog)
        .where(
          and(
            eq(t.forwardLog.strategy, stamp.strategy),
            eq(t.forwardLog.date, date),
            eq(t.forwardLog.arm, arm),
            eq(t.forwardLog.profile, profile),
          ),
        )
        .run();
      for (const row of rows)
        tx.insert(t.forwardLog)
          .values({ date, arm, profile, ...stamp, ...row })
          .run();
      const updatedAt = new Date().toISOString();
      tx.insert(t.settings)
        .values({ key: done.key, value: done.value, updatedAt })
        .onConflictDoUpdate({ target: t.settings.key, set: { value: done.value, updatedAt } })
        .run();
    });
  }

  /** Schreibt die Rangliste eines Arms zu einem Tag (ein früherer Eintrag desselben Tages wird ersetzt); `done` wie bei `saveForwardLog`. */
  saveForwardRanking(
    date: string,
    arm: string,
    stamp: ForwardStamp,
    rows: readonly ForwardRankingRow[],
    done: { key: string; value: string },
  ): void {
    this.#transaction((tx) => {
      tx.delete(t.forwardRanking)
        .where(and(eq(t.forwardRanking.strategy, stamp.strategy), eq(t.forwardRanking.date, date), eq(t.forwardRanking.arm, arm)))
        .run();
      for (const row of rows)
        tx.insert(t.forwardRanking)
          .values({ date, arm, ...stamp, ...row })
          .run();
      const updatedAt = new Date().toISOString();
      tx.insert(t.settings)
        .values({ key: done.key, value: done.value, updatedAt })
        .onConflictDoUpdate({ target: t.settings.key, set: { value: done.value, updatedAt } })
        .run();
    });
  }

  /** Alle Ranglisten des Vorwärtsprotokolls, älteste zuerst, je Tag, Strategie und Arm nach Rang. */
  forwardRanking(): ForwardRankingEntry[] {
    return this.#db
      .select()
      .from(t.forwardRanking)
      .orderBy(t.forwardRanking.date, t.forwardRanking.strategy, t.forwardRanking.arm, t.forwardRanking.rank)
      .all();
  }

  /** Gewichte des jüngsten Eintrags einer Strategie, eines Arms und Profils vor `before` (ohne ihn); leer, wenn es keinen gibt. */
  forwardLogWeights(strategy: string, arm: string, profile: string, before: string): Map<string, number> {
    const same = and(eq(t.forwardLog.strategy, strategy), eq(t.forwardLog.arm, arm), eq(t.forwardLog.profile, profile));
    const latest = this.#db
      .select({ date: max(t.forwardLog.date) })
      .from(t.forwardLog)
      .where(and(same, sql`${t.forwardLog.date} < ${before}`))
      .get();
    if (!latest?.date) return new Map();
    const rows = this.#db
      .select({ stockId: t.forwardLog.stockId, weight: t.forwardLog.weight })
      .from(t.forwardLog)
      .where(and(same, eq(t.forwardLog.date, latest.date)))
      .all();
    return new Map(rows.map((r) => [r.stockId, r.weight]));
  }

  /** Das ganze Vorwärtsprotokoll, älteste Einträge zuerst. */
  forwardLog(): ForwardLogEntry[] {
    return this.#db
      .select()
      .from(t.forwardLog)
      .orderBy(t.forwardLog.date, t.forwardLog.strategy, t.forwardLog.arm, t.forwardLog.profile, desc(t.forwardLog.weight))
      .all();
  }
}
