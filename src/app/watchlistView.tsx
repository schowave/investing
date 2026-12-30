// Die Watchlist einer Strategie, für jede Strategie gleich gerechnet (`strategyRanking`): Kennzahl, Ziel, Kandidaten, offene
// Bewertungen. Was eine Strategie darüber hinaus zeigt (Spalten, Knöpfe, Hinweise), liefert sie als Erweiterung; die
// Erweiterungen stehen hier in einer Liste nach Kennung, damit die Seite selbst keine Strategie beim Namen kennt.

import type { ReactNode } from "react";
import { cache } from "react";
import { dailyProfile, STRATEGIES, type Strategy } from "../strategies/index.ts";
import { strategyRanking } from "../strategies/ranking.ts";
import type { ScoreCache } from "../strategies/strategy.ts";
import { rueckflussWatchlist } from "./rueckflussWatchlist.tsx";
import { database, today } from "./server.ts";
import { userId } from "./session.ts";
import { isOpenRow, type WatchlistRow, watchlistRows } from "./watchlistRows.ts";

/** Was eine Strategie der Watchlist hinzufügt; alles ist optional. */
export interface WatchlistExtension {
  /** Bewertungen, die die Erweiterung ohnehin rechnet; die Rangliste nimmt sie, statt neu zu rechnen. */
  cache?: ScoreCache;
  /** Zahl für den Zähler in der Navigation, wenn sie mehr zählt als offene Bewertungen (etwa zu prüfende). */
  openCount?: number;
  /** Was bei einem Titel zu tun ist (Punkt vor dem Namen); ohne Erweiterung „Bewertung offen“ für offene. */
  todo?(row: WatchlistRow): string | null;
  /** Neben der Überschrift der Tabelle, statt des Satzes zur Kennzahl. */
  legend?: ReactNode;
  /** Über der Tabelle, im Formular (etwa „Einstufen“). */
  controls?: ReactNode;
  /** Zusätzliche Spalten zwischen Kennzahl und Ziel: Köpfe und je Titel die Zellen. */
  columns?: { count: number; head: ReactNode; cells(row: WatchlistRow): ReactNode };
  /** Zeichen hinter dem Namen (etwa ein Spinner, solange die KI einstuft). */
  nameMark?(row: WatchlistRow): ReactNode;
  /** Zusatz unter der Kennzahl, wenn sie nicht zweifelhaft ist. */
  metricNote?(row: WatchlistRow): ReactNode;
  /** Erläuterung unter der Kachel „Offene Bewertungen“. */
  openSub?: string;
  /** Satz unter der Tabelle. */
  footnote?: ReactNode;
}

/** Erweiterungen der Watchlist nach Kennung der Strategie; eine Strategie ohne Eintrag bekommt die gemeinsame Seite allein. */
const EXTENSIONS: Record<string, () => Promise<WatchlistExtension>> = {
  rueckflussrendite: rueckflussWatchlist,
};

export interface WatchlistView {
  strategy: Strategy;
  rows: WatchlistRow[];
  /** Untergrenze der Kennzahl im ersten Profil (bei einer Hürde aus der Anleiherendite). */
  minimum: number;
  extension: WatchlistExtension;
  /** Offene (und bei der Erweiterung zu prüfende) Bewertungen für den Zähler der Navigation. */
  open: number;
}

/** Die Watchlist einer Strategie für den Nutzer, einmal je Anfrage gerechnet: Navigation und Seite teilen sie sich. */
export const watchlistView = cache(async (strategyId: string): Promise<WatchlistView> => {
  const strategy = STRATEGIES.find((s) => s.id === strategyId) ?? STRATEGIES[0]!;
  const db = database();
  const user = await userId();
  const extension = (await EXTENSIONS[strategy.id]?.()) ?? {};
  // Untergrenze im ersten Profil, bei `hurdle` aus der Anleiherendite des Tages.
  const minimum = dailyProfile(db, { strategy, profile: strategy.profiles[0]! }).minReturn;
  const rows = watchlistRows(strategyRanking(db, strategy, today(), extension.cache, user), minimum, strategy.judgementBonus);
  return {
    strategy,
    rows,
    minimum,
    extension,
    open: extension.openCount ?? rows.filter(isOpenRow).length,
  };
});
