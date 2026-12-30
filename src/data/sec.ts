// Zweite Quelle für die Abschlüsse: die Meldungen bei der SEC (`companyfacts`), kostenlos und ohne Schlüssel. Nur für Titel mit CIK
// (US-Werte und Hinterlegungsscheine mit 20-F). Verglichen werden Gewinn, Eigenkapital, Bilanzsumme, Aktienzahl und Dividenden der
// letzten drei Geschäftsjahre; das Ergebnis ist ein Prüfvermerk (`data_checks`), aus dem `dataStatus.ts` den Datenstand bildet.

import { z } from "zod";
import { germanNumber } from "../numbers.ts";
import { sameValues } from "./dataStatus.ts";
import type { Database, DataCheck, FundamentalsYear, Stock } from "./db.ts";
import { storedSnapshot } from "./eodhdSnapshot.ts";
import { minusYears } from "./payments.ts";
import { shareMismatch } from "./plausibility.ts";

const DAY = 86_400_000;
const YEARS_COMPARED = 3;
/** Bilanzstichtage schwanken bei Geschäftsjahren von 52 oder 53 Wochen um einige Tage. */
const END_TOLERANCE_DAYS = 8;
/** Kürzere Zeiträume sind Quartale oder Halbjahre. */
const MIN_YEAR_DAYS = 340;
/** Erlaubte Abweichung. Aktienzahl: Durchschnitt des Jahres gegen Stichtag. Dividenden: mit oder ohne Vorzugsaktien und Minderheiten. */
const AMOUNT_TOLERANCE = 1.1;
const DIVIDEND_TOLERANCE = 1.5;
/** Solange ein Titel nicht bestätigt ist, fragt der Abgleich nach so vielen Tagen wieder. */
const RETRY_DAYS = 7;
/** Höchstens so viele Titel je Abgleich; jeder ist eine Antwort von einigen Megabyte. */
const MAX_PER_RUN = 50;

/** Posten bei der SEC, je Kennzahl die gebräuchlichen Namen nach US-GAAP und IFRS; es genügt, dass einer passt. */
const TAGS = {
  profit: ["NetIncomeLoss", "ProfitLoss", "NetIncomeLossAvailableToCommonStockholdersBasic", "ProfitLossAttributableToOwnersOfParent"],
  equity: ["StockholdersEquity", "EquityAttributableToOwnersOfParent", "Equity"],
  assets: ["Assets"],
  shares: [
    "WeightedAverageNumberOfDilutedSharesOutstanding",
    "WeightedAverageNumberOfSharesOutstandingBasic",
    "AdjustedWeightedAverageShares",
    "WeightedAverageShares",
  ],
  dividends: ["PaymentsOfDividendsCommonStock", "PaymentsOfDividends", "DividendsPaidClassifiedAsFinancingActivities"],
} as const;

const Entry = z.looseObject({ start: z.string().optional(), end: z.string(), val: z.number() });
type Entry = z.infer<typeof Entry>;
const Concept = z.looseObject({ units: z.record(z.string(), z.array(z.unknown())) });
const Answer = z.looseObject({ facts: z.record(z.string(), z.record(z.string(), z.unknown())) });

/** Gemeldete Werte je Posten und Einheit (Währung oder `shares`). */
export type CompanyFacts = (tag: string, unit: string) => Entry[];

export function parseCompanyFacts(data: unknown): CompanyFacts {
  const parsed = Answer.safeParse(data);
  const taxonomies = parsed.success ? [parsed.data.facts["us-gaap"], parsed.data.facts["ifrs-full"]] : [];
  return (tag, unit) =>
    taxonomies.flatMap((taxonomy) => {
      const concept = Concept.safeParse(taxonomy?.[tag]);
      if (!concept.success) return [];
      return (concept.data.units[unit] ?? []).flatMap((row) => {
        const entry = Entry.safeParse(row);
        return entry.success ? [entry.data] : [];
      });
    });
}

type SecResult = { state: DataCheck["state"]; problems: string[] };

const millions = (value: number) => germanNumber(value / 1e6, Math.abs(value) < 1e8 ? 1 : 0);

/**
 * Vergleicht die letzten Geschäftsjahre mit den Meldungen. Bestätigt heißt: Nichts widerspricht, und im letzten Jahr stimmen Gewinn
 * und Aktienzahl. Fehlt das letzte Jahr bei der SEC, bleibt es offen.
 */
export function compareWithSec(
  stock: Pick<Stock, "lastReport" | "providerShares" | "reportingCurrency">,
  years: readonly FundamentalsYear[],
  facts: CompanyFacts,
): SecResult {
  const last = years.at(-1);
  const report = stock.lastReport;
  if (!last || !report?.startsWith(String(last.fiscalYear))) return { state: "offen", problems: [] };

  /** Alle Werte eines Geschäftsjahrs, auch spätere Berichtigungen; welcher gilt, sagt die Meldung nicht. */
  const reported = (tags: readonly string[], unit: string, year: number): number[] => {
    const end = Date.parse(minusYears(report, last.fiscalYear - year));
    return tags.flatMap((tag) =>
      facts(tag, unit)
        .filter((e) => Math.abs(Date.parse(e.end) - end) <= END_TOLERANCE_DAYS * DAY)
        .filter((e) => e.start === undefined || Date.parse(e.end) - Date.parse(e.start) >= MIN_YEAR_DAYS * DAY)
        .map((e) => e.val),
    );
  };
  const closest = (value: number, candidates: readonly number[]) =>
    candidates.reduce((best, c) => (Math.abs(c - value) < Math.abs(best - value) ? c : best));
  const fits = (value: number, other: number, tolerance: number) =>
    Math.abs(value - other) <= (1 - 1 / tolerance) * Math.max(Math.abs(value), Math.abs(other)) + 1e-9;

  const problems: string[] = [];
  const currency = stock.reportingCurrency.toUpperCase();
  /** `true`, wenn der Betrag bestätigt ist; `false` heißt abweichend oder nicht vergleichbar. */
  const amount = (label: string, year: number, value: number | null, tags: readonly string[], tolerance: number): boolean => {
    const candidates = value === null ? [] : reported(tags, currency, year);
    if (value === null || candidates.length === 0) return false;
    const other = closest(value, candidates);
    if (fits(value, other, tolerance)) return true;
    problems.push(`${label} ${year} ${millions(value)} statt ${millions(other)} Mio. ${currency}`);
    return false;
  };

  const compared = years.slice(-YEARS_COMPARED);
  let profitFits = false;
  const shareRatios: { year: number; ours: number; theirs: number }[] = [];
  for (const y of compared) {
    const total = (perShare: number | null) => (perShare !== null && y.shares ? perShare * y.shares : null);
    const profit = amount("Gewinn", y.fiscalYear, total(y.epsDiluted), TAGS.profit, AMOUNT_TOLERANCE);
    if (y === last) profitFits = profit;
    amount("Eigenkapital", y.fiscalYear, y.equity, TAGS.equity, AMOUNT_TOLERANCE);
    amount("Bilanzsumme", y.fiscalYear, y.totalAssets, TAGS.assets, AMOUNT_TOLERANCE);
    // Eine fehlende Dividende senkt die Rendite, statt sie zu überzeichnen, und Vorzugsdividenden stehen im selben Posten.
    const dividends = total(y.dividendPerShare);
    if (dividends) amount("Dividenden", y.fiscalYear, dividends, TAGS.dividends, DIVIDEND_TOLERANCE);
    const shares = reported(TAGS.shares, "shares", y.fiscalYear).filter((value) => value > 0);
    if (y.shares && y.shares > 0 && shares.length > 0) {
      shareRatios.push({ year: y.fiscalYear, ours: y.shares, theirs: closest(y.shares, shares) });
    }
  }

  // Ein Hinterlegungsschein steht für mehrere Aktien, und nach einem Split kennt die SEC die alten Jahre noch in alter Stückelung:
  // Dann ist das Verhältnis in allen Jahren gleich, und die Aktienzahl passt zur Notiz.
  const ratios = shareRatios.map((r) => r.ours / r.theirs);
  const otherUnit =
    ratios.length > 1 &&
    Math.max(...ratios) / Math.min(...ratios) <= AMOUNT_TOLERANCE &&
    Boolean(stock.providerShares) &&
    shareMismatch(years, stock.providerShares) === null;
  if (!otherUnit) {
    for (const { year, ours, theirs } of shareRatios) {
      if (!fits(ours, theirs, AMOUNT_TOLERANCE)) problems.push(`Aktienzahl ${year} ${millions(ours)} statt ${millions(theirs)} Mio.`);
    }
  }
  const lastShares = shareRatios.some((r) => r.year === last.fiscalYear);
  return { state: problems.length > 0 ? "widersprüchlich" : profitFits && lastShares ? "bestätigt" : "offen", problems };
}

/** Lädt die Meldungen; `null`, wenn die SEC das Unternehmen nicht (mehr) führt. Kennung mit Kontaktangabe per `SEC_USER_AGENT`. */
async function fetchCompanyFacts(cik: string, fetchFn: typeof fetch): Promise<CompanyFacts | null> {
  const response = await fetchFn(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, {
    headers: { "User-Agent": process.env.SEC_USER_AGENT || "data-check-client/1.0", Accept: "application/json" },
    signal: AbortSignal.timeout(60_000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`SEC antwortet mit ${response.status}`);
  return parseCompanyFacts(await response.json());
}

function cikOf(db: Database, stockId: string): string | null {
  const cik = storedSnapshot(db, stockId)?.cik?.trim() ?? "";
  return /^\d{1,10}$/.test(cik) && Number(cik) > 0 ? cik.padStart(10, "0") : null;
}

/** Vergleicht einen Titel und speichert den Vermerk; ohne CIK oder Abschluss `null`. */
export async function checkWithSec(db: Database, stockId: string, now: Date, fetchFn: typeof fetch): Promise<DataCheck["state"] | null> {
  const stock = db.stock(stockId);
  const cik = cikOf(db, stockId);
  const years = db.fundamentals(stockId);
  const last = years.at(-1);
  if (!stock || cik === null || !last) return null;
  const facts = await fetchCompanyFacts(cik, fetchFn);
  const { state, problems } = facts ? compareWithSec(stock, years, facts) : { state: "offen" as const, problems: [] };
  db.saveDataCheck(stockId, "sec", {
    state,
    checkedAt: now.toISOString(),
    period: String(last.fiscalYear),
    shares: last.shares,
    dividend: last.dividendPerShare,
    note: { problems },
  });
  return state;
}

export interface SecReport {
  /** Verglichene Titel, davon bestätigt. */
  checked: number;
  confirmed: number;
  errors: { id: string; error: string }[];
}

/**
 * Vergleicht alle Titel, die nie verglichen wurden, deren Zahlen sich seither geändert haben oder die nicht bestätigt sind und
 * deren letzter Versuch `RETRY_DAYS` her ist. Nacheinander, weil die SEC höchstens zehn Abrufe je Sekunde erlaubt.
 */
export async function runSecChecks(db: Database, stocks: readonly Stock[], now: Date, fetchFn: typeof fetch): Promise<SecReport> {
  const report: SecReport = { checked: 0, confirmed: 0, errors: [] };
  const retryFrom = new Date(now.getTime() - RETRY_DAYS * DAY).toISOString();
  for (const stock of stocks) {
    if (report.checked + report.errors.length >= MAX_PER_RUN) break;
    const check = db.dataChecks(stock.id).sec;
    const last = db.fundamentals(stock.id).at(-1);
    if (!last) continue;
    const unchanged = check?.period === String(last.fiscalYear) && sameValues(check, last);
    if (check && unchanged && (check.state === "bestätigt" || check.checkedAt > retryFrom)) continue;
    try {
      const state = await checkWithSec(db, stock.id, now, fetchFn);
      if (state === null) continue;
      report.checked++;
      if (state === "bestätigt") report.confirmed++;
    } catch (error) {
      report.errors.push({ id: stock.id, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return report;
}
