// Datenbankschema für Drizzle. Quelle der Wahrheit für Tabellen und Spalten: Änderungen hier, dann
// `mise run db:generate <name>` erzeugt die Migration in db/migrations. Nie Tabellen im Code anlegen.

import { blob, index, integer, primaryKey, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const stocks = sqliteTable(
  "stocks",
  {
    /** EODHD-Symbol, z. B. IMB.LSE. */
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    sector: text("sector").notNull(),
    region: text("region").notNull(),
    country: text("country").notNull(),
    reportingCurrency: text("reporting_currency").notNull(),
    priceCurrency: text("price_currency").notNull(),
    priceDivisor: real("price_divisor").notNull().default(1),
    foundedYear: integer("founded_year"),
    isFinancial: integer("is_financial", { mode: "boolean" }).notNull().default(false),
    /** Art des Wertpapiers laut Anbieter, z. B. "Common Stock". */
    securityType: text("security_type"),
    /** Sektor nach GICS laut Anbieter, z. B. "Real Estate". Strenger als `sector`, der Anleihen von Versorgern als REIT führt. */
    gicSector: text("gic_sector"),
    /** ISIN laut Anbieter oder aus der Aufnahme über die ISIN; ordnet Positionen aus dem Depot zu. Mehrere Notizen können sie teilen. */
    isin: text("isin"),
    /** Letzter Kurstag eines eingestellten Titels (Übernahme, Insolvenz, Rückzug). Nur der Rückblick lädt solche Titel; Abgleich und Bewertung überspringen sie. */
    delistedOn: text("delisted_on"),
    /**
     * Woher Kurse, Dividenden und Splits kommen: "eodhd" oder "yahoo" für Titel, die EODHD nicht führt (Spezifikation 4.1).
     * Ein Titel von Yahoo hat keine Abschlüsse vom Anbieter; seine Kennung endet auf `.YAHOO`.
     */
    source: text("source").notNull().default("eodhd"),
    /** Kürzel bei Yahoo Finance (z. B. 7203.T), nur bei `source` "yahoo"; auf der Aktienseite änderbar. */
    yahooSymbol: text("yahoo_symbol"),
    /**
     * Aktienzahl der Notiz: Börsenwert laut Anbieter durch den Kurs beim Abruf; 0, wenn eins davon fehlt. Gegenprobe zur
     * Aktienzahl aus dem Abschluss (Spezifikation 4.3).
     */
    providerShares: real("provider_shares"),
    /** Ende des jüngsten Quartals, das der Anbieter kennt; leer, wenn er keins nennt. */
    providerQuarter: text("provider_quarter"),
    /** Ende des letzten Geschäftsjahrs mit Abschluss; `null`, solange die Rohantwort nicht daraufhin gelesen ist. */
    lastReport: text("last_report"),
  },
  (t) => [index("stocks_isin").on(t.isin)],
);

const stockId = () =>
  text("stock_id")
    .notNull()
    .references(() => stocks.id);

/**
 * Nutzer (ADR 0003): angelegt beim ersten Besuch mit der Adresse aus dem Token von Cloudflare Access. Der erste Nutzer
 * (`FIRST_USER_ID`) besitzt die Daten aus der Zeit vor den Nutzern; seine Adresse ist leer, bis sich ein Verwalter anmeldet.
 */
export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  email: text("email").unique(),
  name: text("name").notNull(),
  createdAt: text("created_at").notNull(),
  lastSeenAt: text("last_seen_at"),
});

const userId = () => integer("user_id").notNull().default(1);

/** Protokoll: wann ein Verwalter einen Nutzer angesehen hat (Seite „Konto“ des Nutzers). */
export const userViews = sqliteTable(
  "user_views",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id").notNull(),
    viewerId: integer("viewer_id").notNull(),
    at: text("at").notNull(),
  },
  (t) => [index("user_views_user").on(t.userId)],
);

/**
 * Zugangsdaten eines Nutzers bei einem Broker (`comdirect`, `wikifolio`), verschlüsselt mit AES-256-GCM unter
 * `CREDENTIALS_KEY` (src/data/credentials.ts). Klartext steht nie in der Datenbank und nie in einer Sicherung; PIN und TAN
 * werden gar nicht gespeichert.
 */
export const userCredentials = sqliteTable(
  "user_credentials",
  {
    userId: integer("user_id").notNull(),
    broker: text("broker").notNull(),
    sealed: text("sealed").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.broker] })],
);

/**
 * Läufe, die ein Nutzer angestoßen hat (Spezifikation 6.2): eine Zeile je eingestuftem Titel, gezählt je Kalendermonat gegen
 * sein Kontingent. Läufe des Verwalters zählen nicht.
 */
export const runUsage = sqliteTable(
  "run_usage",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id").notNull(),
    stockId: text("stock_id").notNull(),
    at: text("at").notNull(),
  },
  (t) => [index("run_usage_user_at").on(t.userId, t.at)],
);

/**
 * Anfragen nach mehr Läufen (Spezifikation 6.2). `status`: offen, freigegeben, abgelehnt. Freigegeben heißt `granted` Läufe
 * mehr im Monat `month` der Entscheidung, oder mit `newLimit` ein dauerhaft anderes Kontingent des Nutzers.
 */
export const runRequests = sqliteTable(
  "run_requests",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id").notNull(),
    reason: text("reason").notNull().default(""),
    createdAt: text("created_at").notNull(),
    status: text("status").notNull().default("offen"),
    granted: integer("granted").notNull().default(0),
    newLimit: integer("new_limit"),
    month: text("month"),
    decidedAt: text("decided_at"),
  },
  (t) => [index("run_requests_user").on(t.userId), index("run_requests_status").on(t.status)],
);

/**
 * Titelwünsche (Spezifikation 6.3): Was ein Nutzer im Datenvorrat vermisst, als Suchtext (Name, Symbol oder ISIN). `status`:
 * offen, aufgenommen, abgelehnt; entscheiden kann nur der Verwalter, weil jeder neue Titel Abrufe kostet.
 */
export const stockRequests = sqliteTable(
  "stock_requests",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    userId: integer("user_id").notNull(),
    query: text("query").notNull(),
    createdAt: text("created_at").notNull(),
    status: text("status").notNull().default("offen"),
    decidedAt: text("decided_at"),
  },
  (t) => [index("stock_requests_user").on(t.userId), index("stock_requests_status").on(t.status)],
);

/**
 * Watchlist je Nutzer und Strategie: die Titel, aus denen die Strategie ihre Kandidaten nimmt (dazu kommt der Bestand eines
 * Portfolios). Jede Strategie kuratiert ihre eigene; ein Titel kann auf mehreren stehen. `strategy_id` ist die Kennung aus
 * `STRATEGY_IDS`.
 */
export const watchlist = sqliteTable(
  "watchlist",
  {
    userId: userId(),
    strategyId: text("strategy_id").notNull(),
    stockId: stockId(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.strategyId, t.stockId] }), index("watchlist_stock").on(t.stockId)],
);

export const prices = sqliteTable(
  "prices",
  {
    stockId: stockId(),
    date: text("date").notNull(),
    /** Rohkurs, wie der Anbieter ihn liefert (bei London in Pence). */
    close: real("close").notNull(),
  },
  (t) => [primaryKey({ columns: [t.stockId, t.date] })],
);

export const fxRates = sqliteTable(
  "fx_rates",
  {
    date: text("date").notNull(),
    currency: text("currency").notNull(),
    perEur: real("per_eur").notNull(),
  },
  // latestFxRate sucht je Währung den jüngsten Tag; der Primärschlüssel beginnt mit dem Datum.
  (t) => [primaryKey({ columns: [t.date, t.currency] }), index("fx_rates_currency_date").on(t.currency, t.date)],
);

/**
 * Tagesschlusskurse eines Vergleichsindex (thesaurierender Indexfonds in Euro, Standard SPYI.DE) für den Verlauf der Portfolios;
 * geladen im Abgleich von Yahoo, wie im Rückblick.
 */
export const benchmarkPrices = sqliteTable(
  "benchmark_prices",
  {
    symbol: text("symbol").notNull(),
    date: text("date").notNull(),
    close: real("close").notNull(),
  },
  (t) => [primaryKey({ columns: [t.symbol, t.date] })],
);

export const fundamentals = sqliteTable(
  "fundamentals",
  {
    stockId: stockId(),
    fiscalYear: integer("fiscal_year").notNull(),
    epsDiluted: real("eps_diluted"),
    dividendPerShare: real("dividend_per_share"),
    shares: real("shares"),
    repurchases: real("repurchases"),
    issuance: real("issuance"),
    stockBasedCompensation: real("stock_based_compensation"),
    revenue: real("revenue"),
    ebit: real("ebit"),
    totalAssets: real("total_assets"),
    equity: real("equity"),
    currentAssets: real("current_assets"),
    currentLiabilities: real("current_liabilities"),
    longTermDebt: real("long_term_debt"),
    cash: real("cash"),
    operatingCashFlow: real("operating_cash_flow"),
    freeCashFlow: real("free_cash_flow"),
    netDebt: real("net_debt"),
    interestExpense: real("interest_expense"),
    ebitda: real("ebitda"),
    source: text("source").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.stockId, t.fiscalYear] })],
);

export const manualInputs = sqliteTable(
  "manual_inputs",
  {
    stockId: stockId(),
    key: text("key").notNull(),
    value: real("value").notNull(),
    note: text("note").notNull().default(""),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.stockId, t.key] })],
);

/**
 * Eigene Werte eines Nutzers für Eingaben der Bewertung (Spezifikation 6): Sie übersteuern für ihn den gemeinsamen Wert aus
 * `manual_inputs`, nur in seiner Watchlist, auf seiner Aktienseite und in seinen Portfolios. Ohne Zeile gilt der gemeinsame Wert.
 */
export const inputOverrides = sqliteTable(
  "input_overrides",
  {
    userId: integer("user_id").notNull(),
    stockId: stockId(),
    key: text("key").notNull(),
    value: real("value").notNull(),
    note: text("note").notNull().default(""),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.stockId, t.key] })],
);

/**
 * Tag, an dem eine Bewertung zuletzt gespeichert wurde, auch unverändert: Speichern bestätigt sie (Strategie 7.5). Die Werte von
 * Hand tragen dagegen den Tag ihrer letzten Änderung. Titel von vor dieser Tabelle nehmen den jüngsten Tag ihrer Werte von Hand.
 */
export const assessments = sqliteTable("assessments", {
  stockId: text("stock_id")
    .primaryKey()
    .references(() => stocks.id),
  assessedOn: text("assessed_on").notNull(),
});

/**
 * Verlauf der Werte von Hand (Szenario C7 der Aktienseite): jede Änderung von Wert oder Notiz als Zeile, `value` leer heißt
 * gelöscht (danach galt wieder der Vorschlag). Ein Wert von vor dieser Tabelle kommt beim ersten Ändern mit seinem Tag hinein.
 */
export const manualInputHistory = sqliteTable(
  "manual_input_history",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    stockId: stockId(),
    key: text("key").notNull(),
    value: real("value"),
    note: text("note").notNull().default(""),
    setAt: text("set_at").notNull(),
  },
  (t) => [index("manual_input_history_stock_key").on(t.stockId, t.key)],
);

export const valuations = sqliteTable(
  "valuations",
  {
    stockId: stockId(),
    date: text("date").notNull(),
    complete: integer("complete", { mode: "boolean" }).notNull(),
    price: real("price"),
    riskScore: real("risk_score").notNull(),
    innerReturn: real("inner_return"),
    innerReturnCautious: real("inner_return_cautious"),
    innerReturnOptimistic: real("inner_return_optimistic"),
    details: text("details", { mode: "json" }).notNull().$type<unknown>(),
  },
  (t) => [primaryKey({ columns: [t.stockId, t.date] })],
);

export const portfolios = sqliteTable("portfolios", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  /** Besitzer (`users.id`); kein anderer Nutzer sieht das Portfolio. */
  userId: userId(),
  name: text("name").notNull(),
  /** Kennung der Strategie des Portfolios (`STRATEGIES` in src/strategies). */
  strategy: text("strategy").notNull().default("rueckflussrendite"),
  profile: text("profile").notNull(),
  cashEur: real("cash_eur").notNull().default(0),
  otherEur: real("other_eur").notNull().default(0),
  /**
   * Art des Portfolios: "hand" (Bestand von Hand), "comdirect" (Depot bei der comdirect), "wikifolio" (eigenes Wikifolio) oder
   * "muster" (Musterportfolio, folgt den Vorschlägen selbst; `PORTFOLIO_SOURCES` in db.ts).
   */
  source: text("source").notNull().default("hand"),
  /** Depot bei der comdirect (`depotId` der Bank), aus dem der Bestand übernommen wird; `null`, solange keines gewählt ist. */
  comdirectDepotId: text("comdirect_depot_id"),
  /** Symbol des eigenen Wikifolios (z. B. WFSHYSEL); gesetzt heißt Bestandsquelle wikifolio, sonst von Hand. */
  wikifolio: text("wikifolio"),
  /** Zeitpunkt des letzten erfolgreichen Abgleichs mit wikifolio (ISO). */
  syncedAt: text("synced_at"),
  /** Musterportfolio: Startkapital in Euro und Tag des Starts; bei anderen Arten `null`. */
  startEur: real("start_eur"),
  startedOn: text("started_on"),
  /** Kandidaten des Zielportfolios: "watchlist" (Strategie 7.1) oder "bestand" (nur gehaltene Titel, z. B. ein Wikifolio). */
  selection: text("selection").notNull().default("watchlist"),
  /**
   * Wann der Nutzer den Bestand zuletzt bestätigt hat (ISO): gespeichert, aus der comdirect übernommen oder einen Auftrag
   * gebucht. Bei wikifolio und Musterportfolio `null`; dort gilt `synced_at` bzw. der Abgleich.
   */
  confirmedAt: text("confirmed_at"),
  /**
   * So viele neue Kandidaten aus dem Datenvorrat stuft der Lauf „Kandidaten vorbereiten“ je Nacht ein und nimmt sie auf die
   * Watchlist (Spezifikation 6.7); 0 heißt aus.
   */
  autoCandidates: integer("auto_candidates").notNull().default(0),
});

const portfolioId = () =>
  integer("portfolio_id")
    .notNull()
    .references(() => portfolios.id, { onDelete: "cascade" });

export const holdings = sqliteTable(
  "holdings",
  {
    portfolioId: portfolioId(),
    stockId: stockId(),
    shares: real("shares").notNull(),
  },
  (t) => [primaryKey({ columns: [t.portfolioId, t.stockId] })],
);

/**
 * Einstandswert einer Position in Euro (was die gehaltenen Stück gekostet haben), für Gewinn und Verlust seit dem Kauf: aus der
 * comdirect beim Abruf des Bestands oder von Hand beim Pflegen. Getrennt vom Bestand, weil ein neuer Bestand ihn nicht löschen
 * soll; ohne Zeile ist er unbekannt.
 */
export const holdingCosts = sqliteTable(
  "holding_costs",
  {
    portfolioId: portfolioId(),
    stockId: stockId(),
    costEur: real("cost_eur").notNull(),
  },
  (t) => [primaryKey({ columns: [t.portfolioId, t.stockId] })],
);

/**
 * Orderprotokoll (ADR 0002, Spezifikation 6.4): was der Nutzer mit einem Vorschlag gemacht hat. `status` "ausgeführt" bucht
 * Stückzahl, Barbestand und Einstand, "übergangen" blendet den Vorschlag aus, bis er sich deutlich ändert. Kennzahl, Rang und
 * Version halten fest, worauf die Entscheidung stand.
 */
export const orderLog = sqliteTable(
  "order_log",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    portfolioId: portfolioId(),
    stockId: stockId(),
    /** Zeitpunkt der Eingabe (ISO). */
    at: text("at").notNull(),
    action: text("action").notNull(),
    status: text("status").notNull(),
    /** Vorgeschlagener Betrag in Euro, immer positiv. */
    proposedEur: real("proposed_eur").notNull(),
    /** Nur bei "ausgeführt": Stückzahl, Kurs je Stück und Gebühr in Euro. */
    shares: real("shares"),
    priceEur: real("price_eur"),
    feeEur: real("fee_eur"),
    note: text("note").notNull().default(""),
    /** Kennzahl der Strategie und Rang unter den Titeln des Portfolios in diesem Moment. */
    metric: real("metric"),
    rank: integer("rank"),
    strategy: text("strategy").notNull(),
    strategyVersion: text("strategy_version").notNull(),
    /** Stand vor der Buchung für „Rückgängig“; `null`, wenn es nichts zurückzunehmen gibt oder der Bestand inzwischen ersetzt ist. */
    undo: text("undo", { mode: "json" }).$type<unknown>(),
    /** Nur Orders, die die Anwendung bei wikifolio aufgegeben hat: Limit je Stück in Euro, letzter Tag der Gültigkeit (ISO). */
    limitEur: real("limit_eur"),
    validUntil: text("valid_until"),
    /** Kennung der Order bei wikifolio und ihr Zustand dort beim letzten Nachsehen (`Active`, `Executed`, …). */
    brokerOrderId: text("broker_order_id"),
    brokerStatus: text("broker_status"),
  },
  (t) => [index("order_log_portfolio").on(t.portfolioId, t.stockId)],
);

/**
 * Positionen eines Wikifolios oder comdirect-Depots, die keiner Aktie in der Datenbank zugeordnet sind (unbekannte ISIN, ETF,
 * Fonds, Anleihen). Ihr Wert (wikifolio: Einstand, comdirect: Kurswert) steht im Portfolio als sonstige Anlagen.
 */
export const unmatchedPositions = sqliteTable(
  "unmatched_positions",
  {
    portfolioId: portfolioId(),
    /** ISIN; bei einer Position ohne ISIN „WKN <wkn>“. */
    isin: text("isin").notNull(),
    /** Name laut Bank; `null` bei wikifolio, das nur die ISIN nennt. */
    name: text("name"),
    quantity: real("quantity").notNull(),
    /** Einstandswert in Euro (Stückzahl mal durchschnittlicher Kaufkurs); `null`, wenn wikifolio keinen Kaufkurs nennt. */
    valueEur: real("value_eur"),
  },
  (t) => [primaryKey({ columns: [t.portfolioId, t.isin] })],
);

/** Depots bei der comdirect, die ein Abruf eines Nutzers gesehen hat; zur Auswahl beim Anlegen eines Portfolios. Ohne Geheimnisse. */
export const comdirectDepots = sqliteTable(
  "comdirect_depots",
  {
    userId: userId(),
    depotId: text("depot_id").notNull(),
    /** Depotnummer, wie die Bank sie anzeigt. */
    displayId: text("display_id").notNull(),
    seenAt: text("seen_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.depotId] })],
);

/**
 * Das Anlageuniversum eines Wikifolios als ISINs (Strategie 7.1), vollständig und nicht nur, was die Datenbank beim Laden kannte:
 * Eine Aktie, deren ISIN erst später bekannt wird, ist damit sofort handelbar. Wann es geladen wurde, steht in `tradable_loaded`.
 */
export const tradableIsins = sqliteTable(
  "tradable_isins",
  {
    portfolioId: portfolioId(),
    isin: text("isin").notNull(),
  },
  (t) => [primaryKey({ columns: [t.portfolioId, t.isin] })],
);

/** Wann das Anlageuniversum eines Wikifolios zuletzt vollständig geladen wurde und wie viele ISINs es enthielt. */
export const tradableLoaded = sqliteTable("tradable_loaded", {
  portfolioId: integer("portfolio_id")
    .primaryKey()
    .references(() => portfolios.id, { onDelete: "cascade" }),
  loadedAt: text("loaded_at").notNull(),
  isins: integer("isins").notNull(),
});

export const portfolioSnapshots = sqliteTable(
  "portfolio_snapshots",
  {
    portfolioId: portfolioId(),
    date: text("date").notNull(),
    totalEur: real("total_eur").notNull(),
    details: text("details", { mode: "json" }).notNull().$type<unknown>(),
  },
  (t) => [primaryKey({ columns: [t.portfolioId, t.date] })],
);

export const syncRuns = sqliteTable("sync_runs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  finishedAt: text("finished_at").notNull(),
  ok: integer("ok", { mode: "boolean" }).notNull(),
  report: text("report", { mode: "json" }).notNull().$type<unknown>(),
});

export const screening = sqliteTable(
  "screening",
  {
    stockId: text("stock_id")
      .primaryKey()
      .references(() => stocks.id),
    date: text("date").notNull(),
    priceDate: text("price_date"),
    price: real("price"),
    payoutLevel: real("payout_level"),
    growth: real("growth"),
    riskScore: real("risk_score").notNull(),
    innerReturn: real("inner_return"),
    implausible: integer("implausible", { mode: "boolean" }).notNull().default(false),
  },
  // Die Rangliste im Datenvorrat sortiert nach innerer Rendite und braucht nur die ersten Treffer.
  (t) => [index("screening_inner_return").on(t.innerReturn)],
);

/**
 * Kennzahl jeder anderen Strategie für alle Titel, auch den Datenvorrat, vom letzten Abgleich: Danach reiht der Datenvorrat, wenn
 * diese Strategie gewählt ist. Die Rückflussrendite steht in `screening`, mit ihren Eingaben und Lücken.
 */
export const strategyScreening = sqliteTable(
  "strategy_screening",
  {
    strategy: text("strategy").notNull(),
    stockId: text("stock_id")
      .notNull()
      .references(() => stocks.id),
    date: text("date").notNull(),
    metric: real("metric"),
    /** Warum die Kennzahl nicht zählt (`StockScore.doubtful`); `null`, wenn sie zählt. */
    doubtful: text("doubtful"),
  },
  (t) => [primaryKey({ columns: [t.strategy, t.stockId] }), index("strategy_screening_metric").on(t.strategy, t.metric)],
);

export const referenceRates = sqliteTable("reference_rates", {
  key: text("key").primaryKey(),
  value: real("value").notNull(),
  date: text("date").notNull(),
});

export const dividends = sqliteTable(
  "dividends",
  {
    stockId: stockId(),
    date: text("date").notNull(),
    value: real("value").notNull(),
    currency: text("currency").notNull(),
    period: text("period").notNull().default(""),
  },
  (t) => [primaryKey({ columns: [t.stockId, t.date] })],
);

export const splits = sqliteTable(
  "splits",
  {
    stockId: stockId(),
    date: text("date").notNull(),
    ratio: real("ratio").notNull(),
  },
  (t) => [primaryKey({ columns: [t.stockId, t.date] })],
);

export const monthlyPrices = sqliteTable(
  "monthly_prices",
  {
    stockId: stockId(),
    month: text("month").notNull(),
    date: text("date").notNull(),
    close: real("close").notNull(),
    adjustedClose: real("adjusted_close").notNull(),
  },
  (t) => [primaryKey({ columns: [t.stockId, t.month] })],
);

/** Titel, deren Kurs sich nicht abrufen ließ (eingestellt, Symbol unbekannt). Der Abgleich versucht sie seltener erneut. */
export const priceFailures = sqliteTable("price_failures", {
  stockId: stockId().primaryKey(),
  failedAt: text("failed_at").notNull(),
  attempts: integer("attempts").notNull(),
  error: text("error").notNull(),
});

export const historyLoaded = sqliteTable(
  "history_loaded",
  {
    stockId: stockId(),
    kind: text("kind").notNull(),
    fetchedAt: text("fetched_at").notNull(),
  },
  // stockIdsWithHistory fragt nach der Art; der Primärschlüssel beginnt mit der Aktie.
  (t) => [primaryKey({ columns: [t.stockId, t.kind] }), index("history_loaded_kind").on(t.kind)],
);

export const rawDocuments = sqliteTable(
  "raw_documents",
  {
    stockId: stockId(),
    kind: text("kind").notNull(),
    fetchedAt: text("fetched_at").notNull(),
    /** gzip-gepackte Antwort des Anbieters. */
    body: blob("body", { mode: "buffer" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.stockId, t.kind] }), index("raw_documents_kind").on(t.kind)],
);

/** Woran die Daten eines Titels geprüft sind (Spezifikation 4.3) und wofür der Vermerk gilt. */
export interface DataCheckNote {
  /** SEC und Gemini: was abweicht, als Sätze. */
  problems?: string[];
  /** Von Hand und Gemini: Widersprüche, die der Vergleich mit dem Geschäftsbericht geklärt hat; sie sperren nicht mehr. */
  accepted?: string[];
  /** Gemini: was sich nicht vergleichen ließ, als Sätze. */
  open?: string[];
  /** Gemini: der Bericht, aus dem die Zahlen stammen. */
  document?: string | null;
  url?: string | null;
}

/**
 * Prüfvermerke je Titel, für alle Nutzer gemeinsam wie die Abschlüsse. `source`: `sec` (Abgleich mit den Meldungen bei der SEC),
 * `hand` (mit dem Geschäftsbericht verglichen), `gemini` (dasselbe, Zahlen von Gemini herausgesucht), `quartal` (Annahmen nach dem Quartal `period` angesehen, Strategie 7.5).
 */
export const dataChecks = sqliteTable(
  "data_checks",
  {
    stockId: stockId(),
    source: text("source").notNull(),
    /** bestätigt, widersprüchlich, offen (Quelle hat nichts Vergleichbares). */
    state: text("state").notNull(),
    checkedAt: text("checked_at").notNull(),
    /** Geschäftsjahr (`2025`) oder Quartalsende (`2026-09-30`), für das der Vermerk gilt; leer ohne Abschluss. */
    period: text("period").notNull(),
    /** Aktienzahl und Dividende je Aktie, die verglichen wurden. */
    shares: real("shares"),
    dividend: real("dividend"),
    note: text("note", { mode: "json" }).$type<DataCheckNote>().notNull(),
  },
  (t) => [primaryKey({ columns: [t.stockId, t.source] })],
);

/** Verbrauch einer Einstufung: Aufruf des Einstufers und, falls neu, die Recherche mit ihren Suchen. */
export interface JudgementUsage {
  /** `flex`: zum halben Preis (Googles Tarif „Flex“). */
  judge: { inputTokens: number; outputTokens: number; flex?: boolean } | null;
  research: { inputTokens: number; outputTokens: number; searches: number } | null;
}

/** Jüngste Vorschläge des Einstufers (Gemini oder Jev) für die Urteilsfaktoren einer Aktie, mit Recherche und Quellen. */
export const judgements = sqliteTable("judgements", {
  stockId: text("stock_id")
    .primaryKey()
    .references(() => stocks.id),
  createdAt: text("created_at").notNull(),
  /** Modell des Einstufers; die Spalte heißt noch nach Jev, dem ersten Einstufer. */
  judgeModel: text("jev_model").notNull(),
  researchModel: text("research_model"),
  research: text("research"),
  /** Tag der Recherche (YYYY-MM-DD); älter als `createdAt`, wenn eine gespeicherte Recherche wiederverwendet wurde. */
  researchedAt: text("researched_at"),
  sources: text("sources", { mode: "json" }).notNull().$type<{ url: string; title: string; pageAge: string | null; kind?: "sec" }[]>(),
  proposals: text("proposals", { mode: "json" }).notNull().$type<
    Record<
      string,
      {
        value: number;
        confidence: number;
        probabilities: Record<string, number>;
        reason?: string;
        evidence?: { fact: string; date: string | null; source: string | null }[];
      }
    >
  >(),
  /** Fassung der Stufen (`LEVELS_VERSION`), nach der eingestuft wurde; Vorschläge einer älteren Fassung gelten nicht mehr. */
  levelsVersion: integer("levels_version").notNull().default(1),
  /**
   * Gemessener Verbrauch der Einstufung (Tokens, Suchen), Grundlage der Kostenschätzung vor dem Lauf „Einstufen“. Die Recherche
   * nur, wenn sie neu war; leer bei Urteilen von vor dieser Spalte und beim Einstufer Jev.
   */
  usage: text("usage", { mode: "json" }).$type<JudgementUsage>(),
});

/** Jeder Aufruf von Gemini mit seinem Verbrauch, für die Kosten des Monats und die freien Suchen (Spezifikation 3). */
export const modelCalls = sqliteTable(
  "model_calls",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    at: text("at").notNull(),
    /** Wofür: Einstufung, Recherche dazu, Daten nachprüfen, Abschlüsse aus einem Bericht. */
    purpose: text("purpose").$type<"einstufen" | "recherche" | "daten" | "bericht">().notNull(),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull(),
    outputTokens: integer("output_tokens").notNull(),
    /** Suchen, soweit Gemini sie meldet; bei Antworten als JSON meldet es keine. */
    searches: integer("searches").notNull(),
    flex: integer("flex", { mode: "boolean" }).notNull(),
  },
  (t) => [index("model_calls_at").on(t.at)],
);
export type ModelCall = typeof modelCalls.$inferSelect;

/** Warteschlange der Hintergrundläufe (Abgleich, Importe). Der Worker arbeitet sie nacheinander ab. */
export const jobs = sqliteTable(
  "jobs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    kind: text("kind").notNull(),
    args: text("args", { mode: "json" }).notNull().$type<unknown>(),
    /** queued, running, done, failed, cancelled */
    status: text("status").notNull(),
    createdAt: text("created_at").notNull(),
    startedAt: text("started_at"),
    finishedAt: text("finished_at"),
    /** Gesetzt, wenn jemand den Lauf abbrechen will; der Lauf prüft das zwischen zwei Titeln. */
    cancelRequested: integer("cancel_requested", { mode: "boolean" }).notNull().default(false),
    progressDone: integer("progress_done"),
    progressTotal: integer("progress_total"),
    /** Die letzten Zeilen des Protokolls. */
    log: text("log").notNull().default(""),
    /** Kurze Zusammenfassung oder Fehlermeldung. */
    summary: text("summary"),
  },
  (t) => [index("jobs_status").on(t.status)],
);

/** Einstellungen der Anwendung als Schlüssel und Wert (z. B. ob der nächtliche Abgleich läuft). */
export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: text("updated_at").notNull(),
});

/**
 * Vorwärtsprotokoll: Was die Anwendung zum Monatsanfang als Zielportfolio vorgeschlagen hätte, mit dem Kurs von damals.
 * Daran lässt sich später ohne Rückschaufehler messen, was eine Strategie und bei der Rückflussrendite die Urteile gebracht haben.
 * Je Strategie zwei Arme: der Datenvorrat und die Watchlist. Die Rückflussrendite nennt sie "zahlen" (Datenvorrat, nur
 * Zahlenfaktoren) und "urteil" (Watchlist mit allen Risikofaktoren), jede andere "vorrat" und "watchlist".
 * `innerReturn` ist die Kennzahl der Strategie (bei der Rückflussrendite die innere Rendite).
 */
export const forwardLog = sqliteTable(
  "forward_log",
  {
    /** Kennung der Strategie; Einträge aus der Zeit vor dieser Spalte gehören zur Rückflussrendite. */
    strategy: text("strategy").notNull().default("rueckflussrendite"),
    date: text("date").notNull(),
    arm: text("arm").notNull(),
    profile: text("profile").notNull(),
    stockId: stockId(),
    /** Anteil am Portfolio; der Rest zu 1 ist Bargeld. */
    weight: real("weight").notNull(),
    innerReturn: real("inner_return").notNull(),
    riskScore: real("risk_score").notNull(),
    /** Kurs in Euro am Tag des Eintrags. */
    priceEur: real("price_eur").notNull(),
    calcVersion: integer("calc_version").notNull(),
    /**
     * Version der Strategie (`docs/strategien/rueckflussrendite/STRATEGIE.md`), nach der das Zielportfolio entstand. Einträge aus der Zeit vor dieser Spalte
     * tragen "1.0" (Vorbehalt in `docs/strategien/rueckflussrendite/AENDERUNGEN.md`).
     */
    strategyVersion: text("strategy_version").notNull().default("1.0"),
  },
  (t) => [primaryKey({ columns: [t.strategy, t.date, t.arm, t.profile, t.stockId] })],
);

/**
 * Vorwärtsprotokoll, Rangliste: die besten Kandidaten eines Arms zum Monatsanfang nach der Kennzahl der Strategie (Rang 1 ist der beste), mit
 * den Werten von damals. Anders als `forward_log` nicht nur das Portfolio, sondern auch die Titel dahinter; so lässt sich später das
 * Ranking messen, nicht nur die Auswahl. Gilt für alle Profile (die Rangfolge der Strategie hängt nicht vom Profil ab).
 */
export const forwardRanking = sqliteTable(
  "forward_ranking",
  {
    /** Kennung der Strategie, wie in `forward_log`. */
    strategy: text("strategy").notNull().default("rueckflussrendite"),
    date: text("date").notNull(),
    arm: text("arm").notNull(),
    rank: integer("rank").notNull(),
    stockId: stockId(),
    innerReturn: real("inner_return").notNull(),
    riskScore: real("risk_score").notNull(),
    sector: text("sector").notNull(),
    region: text("region").notNull(),
    /** Kurs in Euro am Tag des Eintrags. */
    priceEur: real("price_eur").notNull(),
    calcVersion: integer("calc_version").notNull(),
    strategyVersion: text("strategy_version").notNull(),
  },
  (t) => [primaryKey({ columns: [t.strategy, t.date, t.arm, t.stockId] })],
);

/**
 * Rückmeldungen zu den Szenarien einer Strategie (Seite „Szenarien“): ob ein Szenario so stimmt, wie es sich die Strategie
 * vorstellt, oder ein Szenario fehlt. Der Skill `szenario-rueckmeldungen` arbeitet offene Rückmeldungen ein und beantwortet sie.
 * `scenario` ist der Name des Szenarios, `null` für eine Rückmeldung zum ganzen Thema (etwa ein fehlendes Szenario).
 * `verdict`: passt, passt-nicht, fehlt. `status`: offen, uebernommen, abgelehnt, beantwortet.
 */
export const scenarioFeedback = sqliteTable(
  "scenario_feedback",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    strategy: text("strategy").notNull(),
    feature: text("feature").notNull(),
    scenario: text("scenario"),
    /** Version der Strategie, die der Leser gesehen hat. */
    version: text("version").notNull(),
    author: text("author").notNull(),
    verdict: text("verdict").notNull(),
    text: text("text").notNull(),
    createdAt: text("created_at").notNull(),
    status: text("status").notNull().default("offen"),
    /** Antwort beim Einarbeiten: was geändert wurde (mit Commit) oder warum nicht. */
    answer: text("answer"),
    answeredAt: text("answered_at"),
  },
  (t) => [index("scenario_feedback_strategy").on(t.strategy, t.feature), index("scenario_feedback_status").on(t.status)],
);
