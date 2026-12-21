// Vorwärtsprotokoll jeder Strategie (Spezifikation 8.2): hält zum Monatsanfang fest, welches Zielportfolio sie vorgeschlagen hätte,
// damit sich später ohne Rückschaufehler messen lässt, was daraus wurde. Je Strategie zwei Arme und je Profil ein Eintrag:
// - "vorrat": der ganze Datenvorrat (Stammaktien ab dem Mindestwert, Doppelnotierungen einmal), wie der Rückblick,
// - "watchlist": die Watchlist der Strategie, so wie die Anwendung sie vorschlägt.
// Dazu je Arm die Rangliste der besten Kandidaten (`forward_ranking`), damit sich das Ranking messen lässt und nicht nur die
// Auswahl. Gehaltene Titel (Aufschlag der Tauschschwelle) sind die des letzten Eintrags derselben Strategie, desselben Arms und
// Profils. Die Rückflussrendite schreibt ihr eigenes Protokoll mit den Armen "zahlen" und "urteil" (ihr Ordner, forwardLog.ts).

import type { Database, Stock as StoredStock } from "../data/db.ts";
import { BOND_KEY, FIRST_USER_ID } from "../data/db.ts";
import { profileFor, type Strategy } from "../strategies/index.ts";
import type { StockScore } from "../strategies/strategy.ts";
import { isCandidate, type Stock, targetPortfolio } from "./target.ts";
import { fingerprint, isCommonShare, MIN_MARKET_CAP_EUR } from "./universe.ts";

/** Wie viele Rangplätze je Arm und Monat protokolliert werden: deutlich mehr als gehalten werden, damit Rang 11 bis 100 mitgemessen wird. */
export const RANKING_SIZE = 100;

const ARMS = ["vorrat", "watchlist"] as const;
type Arm = (typeof ARMS)[number];

/** Kennzahl eines Titels heute, wie der Abgleich sie für den Datenvorrat rechnet. */
export interface ForwardScore {
  stock: StoredStock;
  score: StockScore;
}

interface Candidate extends Stock {
  innerReturn: number;
  priceEur: number;
}

/** Kurs in Euro aus dem letzten Schlusskurs; `null` ohne Kurs oder Wechselkurs. */
function priceEurOf(db: Database, stock: StoredStock): number | null {
  const price = db.latestPrice(stock.id);
  const perEur = db.latestFxRate(stock.priceCurrency);
  return price && perEur ? price.close / perEur : null;
}

/** Marktwert in Euro und Fingerabdruck der Zahlen (Doppelnotierungen, siehe `fingerprint`); `null` ohne Aktienzahl oder Kurs. */
function marketCapAndFingerprint(db: Database, stock: StoredStock, priceEur: number): { capEur: number; fingerprint: string } | null {
  const last = db.fundamentals(stock.id).at(-1);
  if (!last?.shares || last.shares <= 0) return null;
  return { capEur: last.shares * priceEur, fingerprint: fingerprint(stock.id, stock.reportingCurrency, last.epsDiluted, last.shares) };
}

/** Kandidaten eines Arms: vollständig, belastbar, mit Kennzahl und Kurs in Euro; im Arm „vorrat“ nur zählende Stammaktien. */
function candidatesOf(db: Database, strategy: Strategy, arm: Arm, scored: readonly ForwardScore[]): Candidate[] {
  // Gemessen wird die Watchlist des ersten Nutzers (ADR 0003).
  const watched = db.watchlistIds(strategy.id, FIRST_USER_ID);
  const best = new Map<string, { capEur: number; candidate: Candidate }>();
  for (const { stock, score } of scored) {
    if (!score.complete || score.doubtful !== null || score.metric === null) continue;
    if (arm === "watchlist" && !watched.has(stock.id)) continue;
    if (arm === "vorrat" && !isCommonShare(stock)) continue;
    const priceEur = priceEurOf(db, stock);
    if (priceEur === null) continue;
    const candidate: Candidate = {
      id: stock.id,
      innerReturn: score.metric,
      riskScore: score.riskScore,
      complete: true,
      sector: stock.sector,
      region: stock.region,
      heldWeight: 0,
      priceEur,
    };
    const info = arm === "vorrat" ? marketCapAndFingerprint(db, stock, priceEur) : { capEur: 0, fingerprint: stock.id };
    if (!info || (arm === "vorrat" && info.capEur < MIN_MARKET_CAP_EUR)) continue;
    const known = best.get(info.fingerprint);
    if (!known || info.capEur > known.capEur) best.set(info.fingerprint, { capEur: info.capEur, candidate });
  }
  return [...best.values()].map((b) => b.candidate);
}

/**
 * Schreibt, wo im Monat noch nichts steht, die Rangliste je Arm und das Zielportfolio je Arm und Profil einer Strategie (der erste
 * Abgleich des Monats zählt). Billig, wenn der Monat schon steht.
 * @param scored Kennzahl jedes Titels im Datenvorrat heute (der Abgleich rechnet sie ohnehin für `strategy_screening`).
 * @returns Anzahl der Positionen, die neu protokolliert wurden.
 */
export function logStrategyForward(db: Database, strategy: Strategy, date: string, scored: readonly ForwardScore[]): number {
  const month = date.slice(0, 7);
  const bond = db.referenceRate(BOND_KEY);
  const stamp = { strategy: strategy.id, calcVersion: strategy.calcVersion, strategyVersion: strategy.version };
  const cached = new Map<Arm, Candidate[]>();
  const candidates = (arm: Arm) => cached.get(arm) ?? cached.set(arm, candidatesOf(db, strategy, arm, scored)).get(arm)!;
  let logged = 0;
  for (const arm of ARMS) {
    const rankingKey = `forward-ranking:${strategy.id}:${arm}`;
    if (db.setting(rankingKey) !== month) {
      // Die Rangfolge hängt nicht vom Profil ab; wer Kandidat ist, entscheidet das erste Profil.
      const eligibility = profileFor(strategy, strategy.profiles[0]!, bond);
      const ranked = candidates(arm)
        .filter((c) => isCandidate(c, eligibility))
        .sort((a, b) => b.innerReturn - a.innerReturn || a.id.localeCompare(b.id))
        .slice(0, RANKING_SIZE)
        .map((c, i) => ({
          rank: i + 1,
          stockId: c.id,
          innerReturn: c.innerReturn,
          riskScore: c.riskScore,
          sector: c.sector,
          region: c.region,
          priceEur: c.priceEur,
        }));
      db.saveForwardRanking(date, arm, stamp, ranked, { key: rankingKey, value: month });
    }
    for (const profile of strategy.profiles) {
      const key = `forward-log:${strategy.id}:${arm}:${profile.key}`;
      if (db.setting(key) === month) continue;
      const held = db.forwardLogWeights(strategy.id, arm, profile.key, date);
      const pool = candidates(arm).map((c) => ({ ...c, heldWeight: held.get(c.id) ?? 0 }));
      const byId = new Map(pool.map((c) => [c.id, c]));
      const rows = targetPortfolio(pool, profileFor(strategy, profile, bond)).positions.map((position) => {
        const candidate = byId.get(position.id)!;
        return {
          stockId: position.id,
          weight: position.weight,
          innerReturn: candidate.innerReturn,
          riskScore: candidate.riskScore,
          priceEur: candidate.priceEur,
        };
      });
      db.saveForwardLog(date, arm, profile.key, stamp, rows, { key, value: month });
      logged += rows.length;
    }
  }
  return logged;
}
