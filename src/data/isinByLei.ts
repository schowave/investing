// ISIN eines Titels, dessen Notiz beim Anbieter keine nennt (US-Titel: die Lizenz für CUSIP fehlt). Drei Schritte: Der Anbieter
// kennt zur Notiz die LEI des Unternehmens, das öffentliche LEI-Register (GLEIF, ohne Schlüssel) dessen Wertpapiere, und die Suche
// des Anbieters nach einer ISIN trifft genau die Notiz, zu der sie gehört. Nur was dieser letzte Schritt belegt, gilt (Spezifikation 4).

import { z } from "zod";
import { EodhdError } from "./eodhd.ts";
import { isinOf, searchEodhd } from "./eodhdFundamentals.ts";

const Mapping = z.object({ data: z.array(z.object({ symbol: z.string(), lei: z.string().nullable() })) });
const Securities = z.object({
  data: z.array(z.object({ attributes: z.object({ isin: z.string() }) })),
  meta: z.object({ pagination: z.object({ lastPage: z.number() }) }),
});

const LEI = /^[A-Z0-9]{20}$/;
const TIMEOUT_MS = 20_000;
/** Große Unternehmen haben Hunderte Anleihen; so viele Seiten zu je 100 ISINs liest die Suche. */
const MAX_PAGES = 10;
/** So viele ISINs prüft sie höchstens nach, je ein Abruf beim Anbieter. */
const MAX_CHECKED = 8;

const timed = (fetchFn: typeof fetch): typeof fetch =>
  ((url: string | URL | Request, init?: RequestInit) => fetchFn(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) })) as typeof fetch;

/** LEI des Unternehmens hinter einer Notiz laut Anbieter, sonst `null`. */
async function leiOf(symbol: string, token: string, fetchFn: typeof fetch): Promise<string | null> {
  const url = new URL("https://eodhd.com/api/id-mapping");
  for (const [key, value] of Object.entries({ "filter[symbol]": symbol, "page[limit]": "5", fmt: "json", api_token: token }))
    url.searchParams.set(key, value);
  const response = await fetchFn(url);
  if (!response.ok) throw new EodhdError(response.status, `id-mapping/${symbol}`);
  const parsed = Mapping.safeParse(await response.json());
  const lei = parsed.success ? parsed.data.data.find((row) => row.symbol === symbol)?.lei : null;
  return lei && LEI.test(lei) ? lei : null;
}

/** Alle ISINs eines Unternehmens im LEI-Register, auch die seiner Anleihen. */
async function isinsOf(lei: string, fetchFn: typeof fetch): Promise<string[]> {
  const isins: string[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const response = await fetchFn(`https://api.gleif.org/api/v1/lei-records/${lei}/isins?page[size]=100&page[number]=${page}`);
    if (!response.ok) throw new Error(`LEI-Register antwortet mit ${response.status}`);
    const parsed = Securities.safeParse(await response.json());
    if (!parsed.success) break;
    isins.push(...parsed.data.data.flatMap((row) => isinOf(row.attributes.isin) ?? []));
    if (page >= parsed.data.meta.pagination.lastPage) break;
  }
  return isins;
}

/** Bei Aktien aus den USA und Kanada sind die beiden Stellen vor der Prüfziffer Ziffern, bei Anleihen fast immer Buchstaben. */
const mayBeShare = (isin: string) => !/^(US|CA)/.test(isin) || /^\d\d$/.test(isin.slice(8, 10));

/** ISIN einer Notiz (`BBWI.US`), belegt durch die Suche des Anbieters; `null`, wenn sich keine belegen lässt. */
export async function findIsin(symbol: string, token: string, fetchFn: typeof fetch): Promise<string | null> {
  const limited = timed(fetchFn);
  const lei = await leiOf(symbol, token, limited);
  if (lei === null) return null;
  const home = symbol.endsWith(".US") ? "US" : "";
  // Die der Heimat zuerst: Eine Zweitnotiz trägt oft eine fremde ISIN desselben Unternehmens.
  const candidates = [...new Set(await isinsOf(lei, limited))]
    .filter(mayBeShare)
    .sort((a, b) => Number(b.startsWith(home)) - Number(a.startsWith(home)));
  for (const isin of candidates.slice(0, MAX_CHECKED)) {
    // Außerhalb der USA nur die Hauptnotiz: Unter den übrigen sind Zertifikate mit eigenem Bezugsverhältnis (CEDEAR, `isinMatch.ts`).
    const hits = await searchEodhd(isin, token, limited);
    if (hits.some((hit) => hit.symbol === symbol && (home !== "" || hit.isPrimary))) return isin;
  }
  return null;
}
