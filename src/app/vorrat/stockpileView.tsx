// Datenvorrat für jede Strategie: Was die Seite für alle gleich zeigt (Suche, Region, zweifelhafte Werte, nur außerhalb der
// Watchlist, „Aufnehmen?“, Liste nach der Kennzahl mit Kurs, Blättern), steht in page.tsx. Was eine Strategie mehr zeigt
// (Spalten, Filter, Einstufen, Listen ohne Kennzahl), trägt sie hier als Erweiterung ein; eine neue Strategie braucht keine.

import type { ReactNode } from "react";
import type { Database, ScreeningFilter, StockSearchHit } from "../../data/db.ts";
import { rueckflussStockpile } from "./rueckflussStockpile.tsx";
import type { StockpileRow } from "./source.ts";

type StockpileParams = Partial<Record<string, string>>;

export interface StockpileContext {
  db: Database;
  params: StockpileParams;
  filter: ScreeningFilter;
  strategyId: string;
  /** Adresse der Seite mit den Filtern; `extra` setzt Seite oder Lücke. */
  here(extra?: Record<string, string>): string;
  watched: ReadonlySet<string>;
  held: ReadonlySet<string>;
  /** Zeilen der Hauptliste auf dieser Seite; leer, wenn die Erweiterung die Liste ersetzt. */
  rows: readonly StockpileRow[];
}

export interface StockpileExtension {
  /** Ersetzt die Hauptliste durch eine eigene (etwa eine Liste ohne Kennzahl); dann rechnet die Seite keine Zeilen. */
  replacesList?(params: StockpileParams): boolean;
  build(context: StockpileContext): StockpileParts;
}

export interface StockpileParts {
  finding?: string;
  explain?: ReactNode;
  /** Wonach die Liste reiht, im Nominativ („vorläufige Rendite“); sonst die Kennzahl der Strategie. */
  ranked?: string;
  filters?: ReactNode;
  /** Wie viele der eigenen Filter gesetzt sind (öffnet den Filterbereich). */
  filterCount?: number;
  /** Kästchen je Zeile für ein eigenes Formular, mit dessen Knöpfen über der Tabelle. */
  selection?: { form: string; controls: ReactNode };
  columns?: { head: ReactNode; cells(row: StockpileRow): ReactNode };
  nameMark?(row: StockpileRow): ReactNode;
  /** Hinweis am Chip „Aufnehmen?“. */
  pickHint?: string;
  /** Statt der Hauptliste, wenn `replacesList` gilt. */
  list?: ReactNode;
  footnote?: ReactNode;
  /** Unter allem (etwa die Wege zu Titeln ohne Kennzahl). */
  after?: ReactNode;
  otherColumn?: { head: string; cell(hit: StockSearchHit): ReactNode };
}

const EXTENSIONS: Record<string, StockpileExtension> = { rueckflussrendite: rueckflussStockpile };

export const stockpileExtension = (strategyId: string): StockpileExtension => EXTENSIONS[strategyId] ?? { build: () => ({}) };
