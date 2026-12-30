// Was die Seite Watchlist über jede Zeile wissen muss, für jede Strategie gleich: über der Untergrenze, ausgeschlossen,
// Kandidat, offen. Reine Rechnung auf der Rangliste (src/strategies/ranking.ts).

import { EXCLUSION_SCORE } from "../portfolio/target.ts";
import type { StrategyRankingRow } from "../strategies/ranking.ts";

export interface WatchlistRow extends StrategyRankingRow {
  /** Kennzahl mindestens auf der Untergrenze und belastbar; bestimmt die Schwelle in der Tabelle. */
  above: boolean;
  /** Über der Untergrenze und nicht ausgeschlossen; ohne Blick auf Vollständigkeit und Zweifel. */
  clears: boolean;
  /** Risiko schon über dem Ausschluss. */
  excluded: boolean;
}

/** @param judgementBonus So weit kann ein Urteil den Risikowert einer unvollständigen Bewertung noch senken (`Strategy.judgementBonus`). */
export function watchlistRows(rows: readonly StrategyRankingRow[], minimum: number, judgementBonus = 0): WatchlistRow[] {
  return rows.map((row) => {
    const reaches = row.score.metric !== null && row.score.metric >= minimum;
    const excluded = row.score.riskScore - (row.score.complete ? 0 : judgementBonus) >= EXCLUSION_SCORE;
    return { ...row, above: reaches && !row.score.doubtful, clears: reaches && !excluded, excluded };
  });
}

/** Kandidat: vollständig, über der Untergrenze, nicht ausgeschlossen, nicht zweifelhaft. */
export const isCandidateRow = (row: WatchlistRow): boolean => row.score.complete && row.clears && !row.score.doubtful;

/** Offen: noch nicht vollständig, aber nicht schon ausgeschlossen. */
export const isOpenRow = (row: WatchlistRow): boolean => !row.score.complete && !row.excluded;
