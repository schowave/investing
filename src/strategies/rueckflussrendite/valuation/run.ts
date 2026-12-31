// Bewertet eine Aktie aus der Datenbank, speichert den Tagesstand und nimmt die Eingaben von Hand entgegen.
//
// Der Tagesstand ist zugleich der Prüfstand: „Bewertung prüfen“ vergleicht die Vorschläge von heute mit denen vom Tag
// der Bewertung. Sein Format steht deshalb nur hier, geschrieben in `valueStock`, gelesen in `computeValuation`.

import { z } from "zod";
import { priceInReportingCurrency } from "../../../data/basis.ts";
import { acceptedFindings, paidByYear } from "../../../data/dataStatus.ts";
import { type Database, type Stock, sourceOfNote } from "../../../data/db.ts";
import { storedEstimateTrend } from "../../../data/eodhdSnapshot.ts";
import { dividendMismatch, openSplit, shareMismatch } from "../../../data/plausibility.ts";
import { germanNumber } from "../../../numbers.ts";
import { RISK_FACTOR_IDS, RISK_FACTORS, ratingInRange } from "../calc/risk.ts";
import { currentProposals, judgeName } from "../judgement/factors.ts";
import { dataWarnings } from "./dataChecks.ts";
import { applyOwnInputs } from "./ownInputs.ts";
import type { Basis, Review } from "./review.ts";
import { basisOf, estimateShiftOf, profitShiftOf, reviewOf } from "./review.ts";
import type { InputKey, InputValues, Proposals, Valuation } from "./valuation.ts";
import { dividendsByYear, evaluate, INPUT_KEYS, proposeInputs, shareJump } from "./valuation.ts";

/**
 * Version der Rechnung. Erhöhen, wenn sich Vorschläge oder Bewertung für gespeicherte Daten ändern: Der Worker
 * rechnet dann alle gespeicherten Stände neu (`recomputeAll`), und „Bewertung prüfen“ sagt dazu, dass Verschiebungen
 * seit der Bewertung auch aus der neuen Rechnung kommen können. Ältere Tagesstände im Verlauf bleiben, wie sie gerechnet
 * wurden; an der Versionsgrenze kann der Verlauf deshalb springen.
 */
export const CALC_VERSION = 14;

/** Gespeicherter Tagesstand; nur `calcVersion` und die Vorschläge werden wieder gelesen. */
const StoredDetails = z.object({
  // Fehlt bei Tagesständen, die vor der Einführung der Version gespeichert wurden.
  calcVersion: z.number().int().default(1),
  proposals: z.object({
    values: z.record(z.string(), z.number()),
    details: z.object({ earningsLevel: z.number().nullable().optional() }),
  }),
});

/** Prüfstand aus einem gespeicherten Tagesstand; `null`, wenn er die Vorschläge nicht enthält. */
export function storedBaseline(details: unknown): { basis: Basis; calcVersion: number } | null {
  const parsed = StoredDetails.safeParse(details);
  return parsed.success ? { basis: basisOf(parsed.data.proposals), calcVersion: parsed.data.calcVersion } : null;
}

export interface StockValuation {
  stock: Stock;
  priceDate: string | null;
  proposals: Proposals;
  valuation: Valuation;
  /** Alter der Bewertung und was sich seither an den Vorschlägen verschoben hat. */
  review: Review;
  /** Nutzer, dessen eigene Werte in dieser Bewertung stecken; `undefined` bei der gemeinsamen. */
  ownedBy?: number | undefined;
}

/**
 * Erwartete Inflation der Berichtswährung minus die des Euro (IWF-Prognose, Strategie 5.3). Sie macht die Rendite mit
 * dem Euro vergleichbar und verschiebt die Wachstumsgrenzen (Strategie 4.6). Für den Euro und ohne Prognose 0; fehlt die
 * Prognose einer Fremdwährung, ist `missing` gesetzt.
 */
export function inflationGapOf(db: Database, stock: Stock): { gap: number; missing: boolean } {
  if (stock.reportingCurrency === "EUR") return { gap: 0, missing: false };
  const local = db.referenceRate(`inflation:${stock.reportingCurrency}`);
  const euro = db.referenceRate("inflation:EUR");
  return local !== null && euro !== null ? { gap: local - euro, missing: false } : { gap: 0, missing: true };
}

/**
 * Rechnet die Bewertung, ohne etwas zu speichern. @param date ISO-Datum der Bewertung, z. B. 2026-11-19.
 * @param options.manual `false` lässt die Eingaben von Hand (und damit die übernommenen Jev-Urteile) weg: nur Zahlen.
 * @param options.user Nutzer, dessen eigene Werte die gemeinsamen übersteuern (Spezifikation 6); ohne ihn nur die gemeinsamen.
 */
export function computeValuation(
  db: Database,
  stock: Stock,
  date: string,
  options: { manual?: boolean; user?: number } = {},
): StockValuation {
  const reportingPerEur = db.latestFxRate(stock.reportingCurrency);
  const payments = db.dividends(stock.id);
  const history = {
    dividendsByYear: payments === null ? null : dividendsByYear(payments, stock.reportingCurrency, date),
    splits: db.splits(stock.id),
  };
  // Fremdwährung: Inflationsunterschied zum Euro verschiebt die Wachstumsgrenzen und wird von der Rendite abgezogen.
  const { gap: inflationGap, missing: noForecast } = inflationGapOf(db, stock);
  const fundamentals = db.fundamentals(stock.id);
  const proposals = proposeInputs(stock, fundamentals, reportingPerEur, Number(date.slice(0, 4)), history, inflationGap);
  // Split nach dem letzten Abschluss: Der Kurs gilt schon nach dem Split, ob die Abschlüsse bereinigt sind, zeigt erst der
  // nächste. Bis dahin passen Werte je Aktie und Kurs womöglich nicht zusammen (Sandisk 2026: Faktor 8). Der Rückblick
  // überspringt solche Monate selbst (src/backtest/candidates.ts).
  // Warnungen nur der Anwendung (Spezifikation 4.1), nicht für Rückblick und Vorwärtsprotokoll (`manual: false`), weil sie dort
  // das Ergebnis verschlechterten (Strategie 11.20). Zeitweise andere Stückelung der Aktienzahl:
  const appChecks = options.manual !== false;
  if (appChecks) {
    proposals.details.shareJump = shareJump(fundamentals.slice(-10));
    // Der Titel ist nur ein Bruchteil der Aktie aus den Abschlüssen (Partizipationsschein): Dividende im Abschluss gegen gezahlte.
    proposals.details.dividendMismatch = dividendMismatch(fundamentals, paidByYear(db, stock, payments, date));
    // Aktienzahl gegen die der Notiz (Hinterlegungsschein, Fusion, falsches Feld).
    proposals.details.shareMismatch = shareMismatch(fundamentals, stock.providerShares);
    // Wer die Zahlen mit dem Geschäftsbericht verglichen und bestätigt hat, hat diese beiden Widersprüche gesehen (Spezifikation 4.3).
    if (proposals.details.dividendMismatch || proposals.details.shareMismatch) {
      const last = fundamentals.at(-1)!;
      const accepted = acceptedFindings(db, stock.id, last);
      if (accepted.has("dividende")) proposals.details.dividendMismatch = null;
      if (accepted.has("aktienzahl")) proposals.details.shareMismatch = null;
    }
  }
  // Split ab dem Beginn des letzten Geschäftsjahrs, ohne Beleg, dass die Zahlen bereinigt sind.
  if (appChecks && !proposals.details.unadjustedSplit) {
    const later = openSplit(stock, fundamentals, history.splits, date);
    if (later) {
      proposals.details.unadjustedSplit = later;
      proposals.notes.push(
        `Aktiensplit vom ${later.date} liegt nach dem letzten Abschluss (${fundamentals.at(-1)!.fiscalYear}); ob dessen Zahlen je Aktie schon bereinigt sind, zeigt erst der nächste Bericht.`,
      );
    }
  }
  if (noForecast)
    proposals.notes.push(`Keine Inflationsprognose für ${stock.reportingCurrency}; die Rendite ist nicht mit Euro-Titeln vergleichbar.`);

  const manual: InputValues = {};
  // Tag der Bewertung (Strategie 7.5): der letzte Tag, an dem sie gespeichert wurde, auch unverändert, oder der jüngste Tag
  // eines geänderten Werts von Hand, falls der später liegt (Titel von vor `markAssessed`). Ohne Wert von Hand keine Bewertung.
  let assessedOn: string | null = null;
  // Tag der jüngsten Änderung an den Annahmen über den Gewinn; ein gespeichertes Urteil zählt dafür nicht.
  let assumedOn: string | null = null;
  for (const input of options.manual === false ? [] : db.manualInputs(stock.id)) {
    if (!(INPUT_KEYS as string[]).includes(input.key)) continue;
    manual[input.key as InputKey] = input.value;
    const setOn = input.updatedAt.slice(0, 10);
    if (assessedOn === null || setOn > assessedOn) assessedOn = setOn;
    if ((input.key === "payoutLevel" || input.key === "growth") && (assumedOn === null || setOn > assumedOn)) assumedOn = setOn;
    // Ein Betrag je Aktie, der vor einem Split gesetzt wurde, passt danach nicht mehr zum Kurs.
    if (input.key === "payoutLevel") manual.payoutLevel = afterSplits(input, history.splits, proposals.notes);
  }

  const confirmed = assessedOn === null ? null : db.assessedOn(stock.id);
  if (confirmed !== null && assessedOn !== null && confirmed > assessedOn) assessedOn = confirmed;
  // Eigene Werte des Nutzers gelten statt der gemeinsamen; den Tag der Bewertung und damit den Prüfstand setzt nur die gemeinsame.
  const ownedBy = applyOwnInputs(db, stock.id, options, manual, { afterSplits, splits: history.splits, notes: proposals.notes });
  // Ein Urteil außerhalb der heutigen Grenzen (Stufen geändert, Import) hielte sonst jede Seite an, auf der der Titel steht.
  for (const id of RISK_FACTOR_IDS) {
    const rating = manual[`risk.${id}`];
    if (rating === undefined || ratingInRange(id, rating)) continue;
    delete manual[`risk.${id}`];
    proposals.notes.push(`${RISK_FACTORS[id].label}: Das Urteil ${germanNumber(rating, 3, 0)} liegt außerhalb der Stufen und zählt nicht.`);
  }

  const latest = db.latestPrice(stock.id);
  const price = latest ? priceInReportingCurrency(latest.close, db.latestFxRate(stock.priceCurrency), reportingPerEur) : null;
  const valuation = evaluate(
    proposals.values,
    manual,
    price,
    inflationGap,
    proposals.details.earningsLevel,
    proposals.details.payoutEarningsLevel ?? null,
    proposals.standIns,
  );

  // Verdächtige Anbieterdaten als Hinweis, nur in der Anwendung (Spezifikation 4.1); sie ändern keine Rechnung.
  if (appChecks) {
    proposals.notes.push(
      ...dataWarnings({
        stock,
        years: fundamentals.slice(-10),
        payments,
        netBuybacksPerShare: proposals.details.netBuybacksPerShare,
        price,
        splits: history.splits,
      }),
    );
  }

  // Verglichen wird mit dem Tagesstand vom Tag der Bewertung. Ihn speichern der Abgleich und das Speichern der Bewertung.
  const before = assessedOn === null ? null : storedBaseline(db.valuationDetailsAsOf(stock.id, assessedOn));
  // Der Kurs von damals in heutiger Stückelung, sonst sähe ein Split wie ein Kurssturz aus.
  const storedPrice = assessedOn === null ? null : db.valuationPriceAsOf(stock.id, assessedOn);
  const priceBefore =
    storedPrice === null || assessedOn === null
      ? null
      : history.splits.filter((s) => s.date > assessedOn && s.ratio > 0).reduce((value, s) => value / s.ratio, storedPrice);
  // Nur für bewertete Titel: Die Rohantwort zu lesen kostet, und ohne Bewertung gibt es nichts zu prüfen.
  const estimates = assessedOn === null ? null : storedEstimateTrend(db, stock.id);
  const review = reviewOf({
    assessedOn,
    today: date,
    before: before?.basis ?? null,
    now: basisOf(proposals),
    inflationGap,
    calcChanged: before !== null && before.calcVersion !== CALC_VERSION,
    priceBefore,
    priceNow: price,
    estimateShift: estimates && assessedOn !== null ? estimateShiftOf({ assessedOn, ...estimates }) : null,
    profitShift: estimates?.recentProfit
      ? profitShiftOf({
          recent: estimates.recentProfit,
          assumedOn,
          acknowledged: db.dataChecks(stock.id).quartal?.period ?? null,
        })
      : null,
  });

  return { stock, priceDate: latest?.date ?? null, proposals, valuation, review, ownedBy };
}

/** Manueller Betrag je Aktie, um alle Splits nach seinem Setzen bereinigt; jede Bereinigung steht in den Hinweisen. */
function afterSplits(
  input: { value: number; updatedAt: string },
  splits: readonly { date: string; ratio: number }[],
  notes: string[],
): number {
  const setOn = input.updatedAt.slice(0, 10);
  let value = input.value;
  for (const split of splits.filter((s) => s.date > setOn && s.ratio > 0)) {
    value /= split.ratio;
    notes.push(
      `Rückflussniveau vom ${setOn} um den Split vom ${split.date} (Verhältnis ${germanNumber(split.ratio, 3, 0)}) bereinigt: ${germanNumber(input.value, 3, 0)} wird zu ${germanNumber(value, 4, 0)}.`,
    );
  }
  return value;
}

/** Rechnet die Bewertung und speichert sie als Tagesstand. */
export function valueStock(db: Database, stock: Stock, date: string): StockValuation {
  const result = computeValuation(db, stock, date);
  const { valuation, proposals, priceDate } = result;
  const details = {
    calcVersion: CALC_VERSION,
    priceDate,
    inputs: valuation.inputs,
    manual: valuation.manual,
    missing: valuation.missing,
    proposals,
  };
  // Schreiben und Lesen hängen am selben Format: Ein umbenanntes Feld in `Proposals` bricht hier beim Übersetzen.
  details satisfies z.input<typeof StoredDetails>;
  db.saveValuation(stock.id, date, {
    complete: valuation.complete,
    price: valuation.price,
    riskScore: valuation.riskScore,
    innerReturn: valuation.returns?.base ?? null,
    innerReturnCautious: valuation.returns?.cautious ?? null,
    innerReturnOptimistic: valuation.returns?.optimistic ?? null,
    details,
  });
  return result;
}

/** Neuer Wert von Hand für eine Eingabe; `null` löscht ihn, dann gilt wieder der Vorschlag. */
export interface InputUpdate {
  key: InputKey;
  value: number | null;
  /** Notiz zum Wert; ohne Angabe bleibt die bisherige, oder es wird ein übernommener Vorschlag des Einstufers vermerkt. */
  note?: string;
}

/**
 * Setzt Eingaben von Hand und speichert den Tagesstand dazu. Das Datum der Eingaben ist der Tag der Bewertung;
 * der Tagesstand hält fest, auf welchen Vorschlägen sie steht, und daran misst sich später, was sich verschoben hat.
 * Oberfläche und Skript gehen beide hier durch, damit kein Weg eine Bewertung ohne Prüfstand hinterlässt.
 */
export function assess(db: Database, stock: Stock, updates: readonly InputUpdate[], date: string): StockValuation {
  const previous = new Map(db.manualInputs(stock.id).map((input) => [input.key, input]));
  const jev = db.judgement(stock.id);
  for (const { key, value, note } of updates) {
    if (value === null) {
      db.clearManualInput(stock.id, key);
      continue;
    }
    const before = previous.get(key);
    // Ein unverändert übernommener Vorschlag des Einstufers (Gemini oder Jev) wird als solcher vermerkt.
    const proposal = currentProposals(jev)[key.replace(/^risk\./, "")];
    const fromJev = jev !== null && !before && proposal !== undefined && Math.abs(proposal.value - value) < 1e-9;
    const jevNote = fromJev ? `${judgeName(jev.judgeModel)}-Vorschlag vom ${jev.createdAt.slice(0, 10)} übernommen` : null;
    // Eine eigene Notiz bleibt beim Ändern des Werts. Eine automatische („Opus-Einschätzung“, „Haiku-Einschätzung“,
    // „Gemini-Vorschlag … übernommen“) gehörte zum alten Wert: Ändert ihn ein Mensch, ist er kein Modellwert mehr.
    const automatic = before !== undefined && sourceOfNote(before.note) !== "hand";
    const keptNote = before && (!automatic || Math.abs(before.value - value) < 1e-12) ? before.note : "";
    db.setManualInput(stock.id, key, value, note ?? jevNote ?? keptNote);
  }
  // Speichern bestätigt die Bewertung, auch wenn sich kein Wert ändert; die Werte behalten den Tag ihrer letzten Änderung.
  db.markAssessed(stock.id, date);
  return valueStock(db, stock, date);
}
