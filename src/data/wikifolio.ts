// Offizielle Trading-API von wikifolio (https://trading-api.wikifolio.com, ADR 0002). Zugang nur mit Schlüsseln, die
// wikifolio nach schriftlicher Zustimmung ausgibt. Schlüssel und Sitzung erscheinen nie in Fehlermeldungen.
// Antworten werden mit zod geprüft, bevor sie weiterverarbeitet werden.

import { z } from "zod";

type Fetch = typeof fetch;

/** Mit Version (`servers` in /swagger/v1/swagger.json): Ohne sie antwortet jeder Pfad mit 401 „Authentication required“. */
const WIKIFOLIO_API = "https://trading-api.wikifolio.com/v1";

export interface WikifolioCredentials {
  clientApiKey: string;
  userApiKey: string;
}

/** Schlüssel aus der Umgebung, wie sie vor den Nutzern dort standen; übernimmt der erste Nutzer (src/data/credentials.ts). */
export function wikifolioCredentials(env: Record<string, string | undefined>): WikifolioCredentials | null {
  const clientApiKey = env.WIKIFOLIO_CLIENT_API_KEY?.trim();
  const userApiKey = env.WIKIFOLIO_USER_API_KEY?.trim();
  return clientApiKey && userApiKey ? { clientApiKey, userApiKey } : null;
}

/**
 * Kommt der Bestand dieses Portfolios aus wikifolio? Nur mit Symbol und den Schlüsseln seines Nutzers; bis dahin wird ein
 * Wikifolio von Hand gepflegt.
 */
export function syncsFromWikifolio(portfolio: { source: string; wikifolio: string | null }, hasKeys: boolean): boolean {
  return portfolio.source === "wikifolio" && portfolio.wikifolio !== null && hasKeys;
}

/** Symbol eines Wikifolios, wie wikifolio es vergibt (z. B. WFSHYSEL); Groß- und Kleinschreibung egal. */
export const WikifolioSymbol = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^WF[A-Z0-9]{1,12}$/, "Symbol des Wikifolios, z. B. WF0SHYSEL");

export class WikifolioError extends Error {
  readonly status: number;
  constructor(status: number, what: string, detail?: string) {
    super(`wikifolio ${what}: HTTP ${status}${detail ? ` (${detail})` : ""}`);
    this.status = status;
  }
}

const Logon = z.object({ sessionToken: z.string().min(1) });
const ApiError = z.object({ errorCode: z.number().optional(), errorMessage: z.string().nullish() });

const Position = z.object({
  /** ISIN des Wertpapiers. */
  underlying: z.string().min(1),
  quantity: z.number().finite(),
  averagePurchasePrice: z.number().finite().nullish(),
});

const WikifolioAnswer = z.object({
  wikifolioSymbol: z.string().nullish(),
  wikifolioStatus: z.string(),
  cashAccountCurrentBalance: z.number().finite(),
  totalValue: z.number().finite(),
  baseCurrency: z.string().nullish(),
  positions: z.array(Position).nullish(),
});

const UnderlyingPage = z.object({
  results: z.array(z.object({ isin: z.string().nullish() })).nullish(),
  pageNumber: z.number().int(),
  totalPages: z.number().int(),
});

const PlacedOrder = z.object({ orderId: z.string().min(1) });

const LimitOrderAnswer = z.object({
  orderId: z.string().min(1),
  orderStatus: z.string(),
  amount: z.number().finite(),
  executionPrice: z.number().finite().nullish(),
  statusDate: z.string().nullish(),
});

/** Eine Limit-Order: Stückzahl ganzer Stücke, Limit je Stück in der Basiswährung, gültig bis einschließlich `validUntil`. */
export interface LimitOrderRequest {
  symbol: string;
  isin: string;
  side: "buy" | "sell";
  shares: number;
  limit: number;
  /** Letzter Tag der Gültigkeit (ISO). */
  validUntil: string;
}

/** Zustand einer Limit-Order bei wikifolio, auf das verdichtet, was die Anwendung unterscheidet. */
export type OrderOutcome = "offen" | "ausgeführt" | "beendet";

/** Zustände, in denen eine Order nicht mehr ausgeführt wird: gelöscht, abgelehnt, abgelaufen, zurückgenommen. */
const ENDED = new Set(["Deleted", "DeleteRequested", "Obsolete", "Error", "Rejected", "Undone", "Abandoned"]);

/** Liest den Zustand einer Order; unbekannte Zustände gelten als offen, damit kein Vorschlag doppelt aufgegeben wird. */
export function orderOutcome(status: string): OrderOutcome {
  if (status === "Executed" || status === "PartiallyExecutedExecuted") return "ausgeführt";
  return ENDED.has(status) ? "beendet" : "offen";
}

export interface LimitOrderState {
  orderId: string;
  /** Zustand, wie wikifolio ihn nennt (`Active`, `Executed`, …). */
  status: string;
  shares: number;
  /** Kurs der Ausführung; `null`, solange nichts ausgeführt ist. */
  executionPrice: number | null;
}

export interface WikifolioPosition {
  isin: string;
  quantity: number;
  /** Durchschnittlicher Kaufkurs in der Basiswährung; `null`, wenn wikifolio keinen nennt. */
  averagePurchasePrice: number | null;
}

export interface WikifolioSnapshot {
  symbol: string;
  /** Test, Published, Investable … */
  status: string;
  baseCurrency: string;
  cash: number;
  totalValue: number;
  positions: WikifolioPosition[];
}

type Sleep = (ms: number) => Promise<void>;
const pause: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** wikifolio lässt fünf Anfragen je Sekunde zu; eine bleibt frei, falls gerade noch eine andere Sitzung fragt. */
const PER_WINDOW = 4;
const WINDOW_MS = 1100;
/** Abgewiesenes (429) geht so oft noch einmal hinaus, wenn wikifolio eine kurze Wartezeit nennt; ein Wochenlimit nicht. */
const RETRIES = 3;
const LONGEST_WAIT_S = 5;

/** Sekunden, nach denen wikifolio die Anfrage wieder annimmt („Retry after 1s“); `null` ohne Angabe. */
async function retryAfter(response: Response): Promise<number | null> {
  const seconds = response.headers.get("retry-after") ?? /retry after (\d+)\s*s/i.exec(await response.clone().text())?.[1];
  return seconds && /^\d+$/.test(seconds) ? Number(seconds) : null;
}

/** Hält das Limit je Sekunde ein. Eine mit 429 abgewiesene Anfrage hat wikifolio nicht bearbeitet, auch eine Order darf also noch einmal hinaus. */
function paced(fetchFn: Fetch, sleep: Sleep): Fetch {
  const sent: number[] = [];
  return async (input, init) => {
    for (let attempt = 0; ; attempt++) {
      const oldest = sent.length < PER_WINDOW ? null : sent.shift()!;
      const wait = oldest === null ? 0 : oldest + WINDOW_MS - Date.now();
      if (wait > 0) await sleep(wait);
      sent.push(Date.now());
      const response = await fetchFn(input, init);
      if (response.status !== 429 || attempt >= RETRIES) return response;
      const seconds = await retryAfter(response);
      if (seconds === null || seconds > LONGEST_WAIT_S) return response;
      await sleep(Math.max(1, seconds) * WINDOW_MS);
    }
  };
}

/** Eine angemeldete Sitzung. `close()` meldet ab; der Abgleich ruft es auch im Fehlerfall auf. */
export class WikifolioSession {
  readonly #token: string;
  readonly #fetch: Fetch;

  private constructor(token: string, fetchFn: Fetch) {
    this.#token = token;
    this.#fetch = fetchFn;
  }

  static async open(credentials: WikifolioCredentials, fetchFn: Fetch = fetch, sleep: Sleep = pause): Promise<WikifolioSession> {
    const send = paced(fetchFn, sleep);
    const response = await send(`${WIKIFOLIO_API}/sessions`, {
      method: "POST",
      headers: { clientApiKey: credentials.clientApiKey, userApiKey: credentials.userApiKey, accept: "application/json" },
    });
    if (!response.ok) throw await failure(response, "Anmeldung");
    const parsed = Logon.safeParse(await response.json());
    if (!parsed.success) throw new Error("wikifolio Anmeldung: unerwartete Antwort");
    return new WikifolioSession(parsed.data.sessionToken, send);
  }

  async close(): Promise<void> {
    await this.#fetch(`${WIKIFOLIO_API}/sessions`, { method: "DELETE", headers: { sessionToken: this.#token } }).catch(() => {});
  }

  async #get(path: string, what: string): Promise<unknown> {
    const response = await this.#fetch(`${WIKIFOLIO_API}${path}`, {
      headers: { sessionToken: this.#token, accept: "application/json" },
    });
    if (!response.ok) throw await failure(response, what);
    return response.json();
  }

  /** Bargeld, Gesamtwert und Positionen eines Wikifolios. */
  async wikifolio(symbol: string): Promise<WikifolioSnapshot> {
    const what = `wikifolios/${symbol}`;
    const parsed = WikifolioAnswer.safeParse(await this.#get(`/wikifolios/${encodeURIComponent(symbol)}`, what));
    if (!parsed.success) throw new Error(`${what}: unerwartete Antwort`);
    const data = parsed.data;
    return {
      symbol: data.wikifolioSymbol ?? symbol,
      status: data.wikifolioStatus,
      baseCurrency: (data.baseCurrency ?? "EUR").toUpperCase(),
      cash: data.cashAccountCurrentBalance,
      totalValue: data.totalValue,
      positions: (data.positions ?? []).map((p) => ({
        isin: p.underlying.trim().toUpperCase(),
        quantity: p.quantity,
        averagePurchasePrice: p.averagePurchasePrice ?? null,
      })),
    };
  }

  async #send(method: "POST" | "DELETE", path: string, what: string, body?: unknown): Promise<Response> {
    const response = await this.#fetch(`${WIKIFOLIO_API}${path}`, {
      method,
      headers: { sessionToken: this.#token, accept: "application/json", ...(body ? { "content-type": "application/json" } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) throw await failure(response, what);
    return response;
  }

  /** Gibt eine Limit-Order auf und nennt ihre Kennung. wikifolio nimmt sie nur an (202); ausgeführt wird sie später oder nie. */
  async placeLimitOrder(order: LimitOrderRequest): Promise<string> {
    const what = `limitorders ${order.isin}`;
    const response = await this.#send("POST", "/limitorders", what, {
      wikifolioSymbol: order.symbol,
      underlying: order.isin,
      amount: order.shares,
      orderType: order.side === "buy" ? "BuyLimit" : "SellLimit",
      validUntilDate: order.validUntil,
      limitPrice: order.limit,
    });
    const parsed = PlacedOrder.safeParse(await response.json());
    if (!parsed.success) throw new Error(`wikifolio ${what}: unerwartete Antwort`);
    return parsed.data.orderId;
  }

  /** Zustand einer aufgegebenen Limit-Order. */
  async limitOrder(orderId: string): Promise<LimitOrderState> {
    const what = "limitorders";
    const parsed = LimitOrderAnswer.safeParse(await this.#get(`/limitorders/${encodeURIComponent(orderId)}`, what));
    if (!parsed.success) throw new Error(`wikifolio ${what}: unerwartete Antwort`);
    const { orderStatus, amount, executionPrice } = parsed.data;
    return { orderId: parsed.data.orderId, status: orderStatus, shares: amount, executionPrice: executionPrice ?? null };
  }

  /** Löscht eine offene Limit-Order. wikifolio nimmt den Wunsch nur an; ob sie noch ausgeführt wurde, zeigt `limitOrder`. */
  async deleteLimitOrder(orderId: string): Promise<void> {
    await this.#send("DELETE", `/limitorders/${encodeURIComponent(orderId)}`, "limitorders löschen");
  }

  /**
   * Alle ISINs im Anlageuniversum, seitenweise (höchstens 1000 je Abruf). Ein großes Universum kostet Hunderte Abrufe;
   * `maxPages` begrenzt das, damit ein Fehler nicht das Wochenlimit aufbraucht. `onPage` meldet den Fortschritt.
   */
  async underlyings(
    symbol: string,
    { maxPages = 2000, onPage }: { maxPages?: number; onPage?: (page: number, total: number) => void } = {},
  ): Promise<Set<string>> {
    const isins = new Set<string>();
    const what = `wikifolios/${symbol}/underlyings`;
    for (let page = 1; page <= maxPages; page++) {
      const parsed = UnderlyingPage.safeParse(
        await this.#get(`/wikifolios/${encodeURIComponent(symbol)}/underlyings?pageNumber=${page}`, what),
      );
      if (!parsed.success) throw new Error(`${what}: unerwartete Antwort auf Seite ${page}`);
      for (const row of parsed.data.results ?? []) if (row.isin) isins.add(row.isin.trim().toUpperCase());
      onPage?.(page, parsed.data.totalPages);
      if (page >= parsed.data.totalPages) return isins;
    }
    throw new Error(`${what}: mehr als ${maxPages} Seiten, abgebrochen`);
  }
}

async function failure(response: Response, what: string): Promise<WikifolioError> {
  let detail: string | undefined;
  try {
    const parsed = ApiError.safeParse(await response.json());
    if (parsed.success && parsed.data.errorMessage) detail = parsed.data.errorMessage.slice(0, 200);
  } catch {
    // Kein JSON im Fehlerfall: Dann genügt der Status.
  }
  return new WikifolioError(response.status, what, detail);
}
