// Die Strategie „Rückflussrendite“ (docs/strategien/rueckflussrendite/STRATEGIE.md) hinter der gemeinsamen Schnittstelle.
// Ihre Rechnung liegt in diesem Ordner: `calc/` (Rückfluss, Wachstum, innere Rendite, Risiko, Profile), `valuation/` (Bewertung
// einer Aktie aus der Datenbank, Rangliste, Prüfung, Vorwärtsprotokoll), `judgement/` (Vorschläge für die Urteilsfaktoren) und
// `imprints/` (Abdrücke je Version, `valuation/strategyImprint.test.ts`).

import { percent } from "../../app/format.ts";
import type { Database, Stock } from "../../data/db.ts";
import { EXCLUSION_SCORE } from "../../portfolio/target.ts";
import type { ScoreCache, Strategy } from "../strategy.ts";
import { PROFILE_FOCUSED, PROFILE_GLOBAL, RISK_FACTOR_IDS, RISK_FACTORS } from "./calc/index.ts";
import { CALC_VERSION, computeValuation, type StockValuation } from "./valuation/run.ts";
import { dividendsByYear, doubtfulNumbers, evaluate, proposeInputs } from "./valuation/valuation.ts";

/** Schlüssel im Zwischenspeicher; eine Bewertung mit eigenen Werten eines Nutzers liegt unter seinem eigenen. */
const cacheKey = (stockId: string, user?: number) => `rueckflussrendite:${stockId}${user === undefined ? "" : `@${user}`}`;

/**
 * Bewertung eines Titels aus dem Zwischenspeicher; fehlt sie, wird sie gerechnet und abgelegt. Scheitert sie (etwa an
 * unbrauchbaren gespeicherten Zahlen), liegt der Fehler im Zwischenspeicher, damit sie nicht für jedes Portfolio neu scheitert.
 */
function cachedValuation(db: Database, stock: Stock, date: string, cache: ScoreCache = new Map(), user?: number): StockValuation | Error {
  // Nur wer für diesen Titel eigene Werte hat, bekommt eine eigene Rechnung; alle anderen teilen die gemeinsame.
  const own = user !== undefined && db.inputOverrides(user, stock.id).length > 0 ? user : undefined;
  const key = cacheKey(stock.id, own);
  const known = cache.get(key) as StockValuation | Error | undefined;
  if (known) return known;
  let valued: StockValuation | Error;
  try {
    valued = computeValuation(db, stock, date, { user: own });
  } catch (error) {
    valued = error instanceof Error ? error : new Error(String(error));
  }
  cache.set(key, valued);
  return valued;
}

/** Schon gerechnete Bewertungen (Abgleich, Rangliste) in einen Zwischenspeicher legen. */
export function valuationCache(valuations: Iterable<StockValuation>, cache: ScoreCache = new Map()): ScoreCache {
  for (const valued of valuations) cache.set(cacheKey(valued.stock.id, valued.ownedBy), valued);
  return cache;
}

/**
 * Version der Strategie, wie sie im Kopf ihres Dokuments steht (ein Test vergleicht beide). Steigt bei jeder Änderung, die das
 * Zielportfolio verändern kann, im selben Commit wie das Dokument und der Eintrag in `AENDERUNGEN.md`; reine Textänderungen
 * lassen sie stehen. `CALC_VERSION` (valuation/run.ts) bleibt der technische Auslöser fürs Neurechnen.
 */
export const VERSION = "1.0";

export const RUECKFLUSSRENDITE: Strategy = {
  id: "rueckflussrendite",
  name: "Rückflussrendite",
  summary: "Titel mit der höchsten inneren Rendite aus Dividende, Rückkauf und Wachstum, nach Risiko gewichtet",
  claim: "Aktien nach dem ordnen, was sie ihren Eigentümern zurückgeben.",
  version: VERSION,
  calcVersion: CALC_VERSION,
  document: "strategien/rueckflussrendite/STRATEGIE.md",
  changelog: "strategien/rueckflussrendite/AENDERUNGEN.md",
  metricLabel: "innere Rendite",
  metricNote: "Rückfluss aus Dividende und Rückkauf plus Wachstum, bezogen auf den Kurs",
  candidateRule: (profile) =>
    `Kandidat wird ein Titel mit vollständiger Bewertung, Risikowert unter ${percent(EXCLUSION_SCORE, 0)} und mindestens ` +
    `${percent(profile.minReturn)} innerer Rendite (Hürde); aufgenommen werden die besten zuerst`,
  belowMinimum: "bringt weniger als die Anleihe",
  hurdle: true,
  hurdleSection: "7.1",
  // Boni der Urteilsfaktoren zusammen: So weit kann ein Urteil den Risikowert senken.
  judgementBonus: RISK_FACTOR_IDS.filter((id) => RISK_FACTORS[id].manual).reduce((sum, id) => sum + RISK_FACTORS[id].bonus, 0),
  profiles: [
    { key: "fokussiert", label: "fokussiert", values: PROFILE_FOCUSED },
    { key: "global", label: "global", values: PROFILE_GLOBAL },
  ],
  score(db, stock, date, cache, user) {
    const valued = cachedValuation(db, stock, date, cache, user);
    // Nicht bewertbar: weder Kandidat noch verkauft, sondern „erst bewerten“ mit dem Grund.
    if (valued instanceof Error) return { metric: null, riskScore: 0, complete: false, doubtful: `nicht bewertbar: ${valued.message}` };
    const { valuation, proposals } = valued;
    return {
      metric: valuation.returns?.base ?? null,
      // Ohne Ersatzabzüge: Ein Urteil kann sie wieder senken. Bei vollständiger Bewertung (Zielportfolio) derselbe Wert.
      riskScore: valuation.riskFloor,
      complete: valuation.complete,
      doubtful: doubtfulNumbers(valuation, proposals),
    };
  },
  // Dieselbe Rechnung wie in der Anwendung (`proposeInputs`, `evaluate`), ohne Urteile: Der Risikowert kommt nur aus den
  // Zahlenfaktoren mit Ersatzabzügen.
  scoreAt(input) {
    const { stock, years, date, reportingFx, inflationGap: gap } = input;
    const paid = input.dividends === null ? null : dividendsByYear(input.dividends, stock.reportingCurrency, date);
    const proposals = proposeInputs(
      stock,
      years,
      reportingFx,
      Number(input.month.slice(0, 4)),
      { dividendsByYear: paid, splits: input.splits },
      gap,
    );
    const valuation = evaluate(
      proposals.values,
      {},
      input.reportingPrice,
      gap,
      proposals.details.earningsLevel,
      proposals.details.payoutEarningsLevel ?? null,
      proposals.standIns,
    );
    const base = valuation.returns?.base;
    if (base == null || doubtfulNumbers(valuation, proposals) !== null) return { skipped: "unplausibel" };
    return { metric: base, riskScore: valuation.riskScore };
  },
};
