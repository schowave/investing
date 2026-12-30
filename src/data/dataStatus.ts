// Datenstand eines Titels (Spezifikation 4.3): bestätigt, unbestätigt oder widersprüchlich. Gekauft wird nur, was bestätigt ist;
// Bestand und Verkäufe berührt er nicht. Gilt für jede Strategie, weil alle aus denselben Anbieterdaten rechnen.
//
// Bestätigt wird auf zwei Wegen: durch den Abgleich mit den Meldungen bei der SEC (`sec.ts`) oder von Hand, indem jemand Aktienzahl
// und Dividende mit dem Geschäftsbericht vergleicht. Die Bestätigung bleibt gültig, solange beide Werte ungefähr bleiben.

import { germanNumber, isoToGerman } from "../numbers.ts";
import { inMajorUnit } from "./currency.ts";
import type { Database, DataCheck, Stock } from "./db.ts";
import { apart, dividendMismatch, openSplit, shareMismatch } from "./plausibility.ts";

/** Ändert sich die Aktienzahl um mehr als diesen Anteil … */
const SHARE_DRIFT = 0.25;
/** … oder die Dividende je Aktie um mehr als diesen Faktor, gilt eine Bestätigung nicht mehr. */
const DIVIDEND_DRIFT = 2;

type DataState = "bestätigt" | "unbestätigt" | "widersprüchlich";
type FindingKey = "split" | "aktienzahl" | "dividende" | "sec";

/** Die Werte, die beim Bestätigen verglichen werden, aus dem letzten Abschluss, in Berichtswährung. */
export interface DataBasis {
  fiscalYear: number | null;
  shares: number | null;
  earningsPerShare: number | null;
  dividendPerShare: number | null;
}

export interface DataStatus {
  state: DataState;
  /** Offene Widersprüche, als Sätze. */
  findings: { key: FindingKey; text: string }[];
  basis: DataBasis;
  /** Wodurch und wann bestätigt; `null` ohne gültige Bestätigung. */
  confirmed: { source: "sec" | "hand"; on: string } | null;
  /** Eine frühere Bestätigung von Hand gilt nicht mehr, weil sich Aktienzahl oder Dividende stark geändert haben. */
  lapsedOn: string | null;
}

/** Ob ein Prüfvermerk für die heutigen Werte noch gilt. */
function stillApplies(check: Pick<DataCheck, "shares" | "dividend">, basis: Pick<DataBasis, "shares" | "dividendPerShare">): boolean {
  const same = (before: number | null, now: number | null, factor: number) =>
    !before || !now ? !before && !now : (apart(before, now) ?? Infinity) <= factor;
  return same(check.shares, basis.shares, 1 + SHARE_DRIFT) && same(check.dividend, basis.dividendPerShare, DIVIDEND_DRIFT);
}

/** Widersprüche, die jemand beim Bestätigen gesehen und für die heutigen Werte noch gültig hingenommen hat. */
export function acceptedFindings(
  db: Database,
  stockId: string,
  basis: Pick<DataBasis, "shares" | "dividendPerShare">,
): ReadonlySet<string> {
  const hand = db.dataChecks(stockId).hand;
  return new Set(hand && stillApplies(hand, basis) ? (hand.note.accepted ?? []) : []);
}

/**
 * Gezahlte Dividenden je Kalenderjahr in Berichtswährung, mit Sonderdividenden: Der Abschluss weist aus, was gezahlt wurde, nicht
 * nur das Regelmäßige. Zum heutigen Wechselkurs, für einen Vergleich auf das Dreifache genau genug; `null`, wenn einer fehlt.
 */
export function paidByYear(
  db: Database,
  stock: Stock,
  payments: readonly { date: string; value: number; currency: string }[] | null,
  date: string,
): Map<number, number> | null {
  const result = new Map<number, number>();
  const target = db.latestFxRate(stock.reportingCurrency);
  for (const raw of payments ?? []) {
    if (raw.date > date) continue;
    const payment = inMajorUnit(raw, stock.priceCurrency);
    let value = payment.value;
    if (payment.currency !== stock.reportingCurrency.toUpperCase()) {
      const rate = db.latestFxRate(payment.currency);
      if (!rate || !target) return null;
      value = (value / rate) * target;
    }
    const year = Number(raw.date.slice(0, 4));
    result.set(year, (result.get(year) ?? 0) + value);
  }
  return result;
}

export function dataStatus(db: Database, stock: Stock, date: string): DataStatus {
  const years = db.fundamentals(stock.id);
  const last = years.at(-1);
  const basis: DataBasis = {
    fiscalYear: last?.fiscalYear ?? null,
    shares: last?.shares ?? null,
    earningsPerShare: last?.epsDiluted ?? null,
    dividendPerShare: last?.dividendPerShare ?? null,
  };
  const { hand, sec } = db.dataChecks(stock.id);

  const all: DataStatus["findings"] = [];
  const split = openSplit(stock, years, db.splits(stock.id), date);
  if (split) all.push({ key: "split", text: `Ob der Abschluss um den Split vom ${isoToGerman(split.date)} bereinigt ist, ist offen.` });
  const units = shareMismatch(years, stock.providerShares);
  if (units) {
    all.push({
      key: "aktienzahl",
      text: `Aktienzahl im Abschluss ${units.fiscalYear} weicht um den Faktor ${germanNumber(units.factor, 1)} von der Notiz ab.`,
    });
  }
  const paid = dividendMismatch(years, paidByYear(db, stock, db.dividends(stock.id), date));
  if (paid) {
    all.push({
      key: "dividende",
      text: `Dividende je Aktie im Abschluss ${paid.fiscalYear} ist das ${germanNumber(paid.factor, 1)}-Fache der gezahlten.`,
    });
  }
  // Der Vermerk der SEC gilt für die Werte, die verglichen wurden; geänderte vergleicht der nächste Abgleich neu.
  if (sec?.state === "widersprüchlich" && sec.period === String(basis.fiscalYear) && sameValues(sec, basis))
    all.push({ key: "sec", text: `Laut SEC anders: ${(sec.note.problems ?? []).join("; ").replace(/\.$/, "")}.` });

  const handValid = hand !== undefined && stillApplies(hand, basis);
  // Der Split bleibt immer stehen: Ein Vergleich mit dem Geschäftsbericht zeigt ihn nicht, der Bericht ist selbst von vorher.
  const accepted = new Set(handValid ? (hand.note.accepted ?? []) : []);
  const findings = all.filter((f) => f.key === "split" || !accepted.has(f.key));
  const confirmed: DataStatus["confirmed"] = handValid
    ? { source: "hand", on: hand.checkedAt.slice(0, 10) }
    : sec?.state === "bestätigt" && stillApplies(sec, basis)
      ? { source: "sec", on: sec.checkedAt.slice(0, 10) }
      : null;
  return {
    state: findings.length > 0 ? "widersprüchlich" : confirmed ? "bestätigt" : "unbestätigt",
    findings,
    basis,
    confirmed,
    lapsedOn: hand && !handValid ? hand.checkedAt.slice(0, 10) : null,
  };
}

/** Dieselben Werte wie beim Vergleich, bis auf Rundung. */
export function sameValues(check: Pick<DataCheck, "shares" | "dividend">, basis: Pick<DataBasis, "shares" | "dividendPerShare">): boolean {
  const same = (a: number | null, b: number | null) => (!a || !b ? !a && !b : Math.abs(a / b - 1) < 0.01);
  return same(check.shares, basis.shares) && same(check.dividend, basis.dividendPerShare);
}

/** Bestätigt die Werte des letzten Abschlusses von Hand; bekannte Widersprüche sperren danach nicht mehr, außer dem Split. */
export function confirmData(db: Database, stock: Stock, date: string, at: string = new Date().toISOString()): void {
  const { basis, findings } = dataStatus(db, stock, date);
  const before = acceptedFindings(db, stock.id, basis);
  db.saveDataCheck(stock.id, "hand", {
    state: "bestätigt",
    checkedAt: at,
    period: String(basis.fiscalYear ?? ""),
    shares: basis.shares,
    dividend: basis.dividendPerShare,
    note: { accepted: [...new Set([...before, ...findings.map((f) => f.key)])].filter((key) => key !== "split") },
  });
}
