// Was eine Strategie der Anwendung liefert (GLOSSARY: Strategie). Aus dem gemeinsamen Datenstamm leitet jede Strategie je Titel
// eine Kennzahl ab; mit einem ihrer Profile wird daraus das Zielportfolio (`targetPortfolio`). Vorschläge, Orderzettel,
// Musterportfolio und Rückblick danach sind für alle Strategien gleich.
//
// Eine neue Strategie: Ordner `src/strategies/<kennung>/` mit `index.ts` (diese Schnittstelle, `export const VERSION`), Dokument
// und Änderungsprotokoll unter `docs/strategien/<kennung>/`, Eintrag in `STRATEGIES` (index.ts). Anleitung:
// `docs/strategien/README.md`.

import type { Database, FundamentalsYear, Stock } from "../data/db.ts";
import type { Profile } from "../portfolio/target.ts";

/**
 * Zwischenspeicher für einen Lauf oder eine Seite: Eine Strategie legt darin ab, was sie je Titel teuer rechnet, unter einem
 * Schlüssel mit ihrer Kennung vorn (`<strategie>:<Aktie>`). Mehrere Portfolios und Strategien auf einer Seite teilen sich so
 * eine Rechnung je Titel; der Abgleich legt die Bewertungen seines Laufs vorab hinein.
 */
export type ScoreCache = Map<string, unknown>;

export interface StockScore {
  /** Kennzahl, nach der die Strategie reiht (Anteil, 0.05 = 5 %); `null`, wenn nicht berechenbar. */
  metric: number | null;
  /** Risikowert; er verkleinert die Position (`positionLimit`). 0, wenn die Strategie keinen kennt. */
  riskScore: number;
  /** Alle Eingaben gesetzt; ohne Vollständigkeit wird ein Titel weder Kandidat noch verkauft. */
  complete: boolean;
  /**
   * Warum die Kennzahl nicht ernst zu nehmen ist; `null`, wenn sie es ist. Ein zweifelhafter Titel wird weder gereiht noch
   * gekauft; ein gehaltener bleibt stehen, bis die Zahlen geprüft sind („Zahlen prüfen“). Wer ihn auch dann verkaufen will,
   * liefert `metric: null` (so die Dividendenrendite über ihrer Obergrenze).
   */
  doubtful: string | null;
}

interface Payment {
  date: string;
  value: number;
  currency: string;
  /** Art der Zahlung laut Datenquelle („Quarterly“, „Special“ …), oft leer. */
  period: string;
}

/**
 * Was zu einem früheren Stichtag über einen Titel bekannt war (Rückblick, Spezifikation 8.1). Kurse sind auf die heutige
 * Aktienzahl umgerechnet (spätere Splits herausgerechnet), passend zu Abschlüssen und Dividenden in heutiger Fassung.
 */
export interface PointInTime {
  stock: Stock;
  /** Stichtag "JJJJ-MM" und sein Kurstag. */
  month: string;
  date: string;
  /** Abschlüsse bis zum letzten am Stichtag veröffentlichten Jahr. */
  years: readonly FundamentalsYear[];
  dividends: readonly Payment[] | null;
  splits: readonly { date: string; ratio: number }[];
  /** Schlusskurs des Stichtags in Kurswährung (Hauptwährung, nicht Pence). */
  price: number;
  /** Derselbe Kurs in Berichtswährung. */
  reportingPrice: number;
  /** Einheiten der Berichtswährung je Euro am Stichtag. */
  reportingFx: number;
  /** Inflationsabstand der Berichtswährung zum Euro. */
  inflationGap: number;
}

/** Kennzahl zu einem Stichtag; ohne belastbare Kennzahl kein Kandidat. */
type HistoricalScore = { metric: number; riskScore: number } | { skipped: "unplausibel" };

/** Was die Aktienseite zu einem Titel zeigt, wenn die Strategie keine eigene Ansicht hat (Szenarien D der Aktienseite). */
export interface StockExplanation {
  /** Ein Satz zur Kennzahl: wie hoch und warum, oder warum es keine gibt. Den Rang ergänzt die Seite. */
  finding: string;
  /** Kacheln über den Reitern, schon formatiert. */
  figures: { label: string; value: string; sub: string }[];
  /** Herleitung der Kennzahl als Tabelle; `excluded` nennt, warum eine Zeile nicht zählt. Ohne sie zeigt die Seite keine. */
  derivation?: {
    title: string;
    note: string;
    columns: readonly string[];
    rows: { key: string; cells: string[]; excluded: string | null }[];
    total: string;
  };
  /** Kurs in Kurswährung, bei dem die Kennzahl `metric` erreicht; `null`, wenn sie nicht am Kurs hängt oder fehlt. */
  priceFor(metric: number): number | null;
}

export interface StrategyProfile {
  key: string;
  label: string;
  /** Werte des Profils; die Untergrenze der Kennzahl setzt bei `hurdle` die Anleiherendite des Tages. */
  values: Profile;
}

export interface Strategy {
  /** Kennung in Adressen, Datenbank und Ordnernamen, z. B. "dividendenrendite". */
  id: string;
  name: string;
  /** Ein Satz, was die Strategie auswählt; erscheint beim Wählen und Vergleichen. */
  summary: string;
  /** Leitsatz über ihrem Dokument auf der Strategie-Seite; ohne ihn die Kurzbeschreibung `summary`. */
  claim?: string;
  /** Version des Strategiedokuments. */
  version: string;
  /**
   * Version des Rechenmodells: steigt auch bei Änderungen der Rechnung ohne neue Regel (Rückflussrendite: `CALC_VERSION`).
   * Der Rückblick hält sie fest und meldet beim Vergleich zweier Läufe, wenn sie sich unterscheidet.
   */
  calcVersion: number;
  /** Dokument und Änderungsprotokoll, Pfad unter `docs/`. */
  document: string;
  changelog: string;
  /** Bezeichnung der Kennzahl im Satz, z. B. „innere Rendite“ oder „Dividendenrendite“. */
  metricLabel: string;
  /** Wie die Kennzahl entsteht, als kurzer Satz über der Rangliste. */
  metricNote: string;
  /** Regel für Kandidaten als Satz (Portfolioseite), mit den Werten des Profils. */
  candidateRule(profile: Profile): string;
  /** Grund im Portfolio, wenn die Kennzahl unter der Untergrenze des Profils liegt. */
  belowMinimum: string;
  /** Was bei einem gehaltenen Titel ohne vollständige Eingaben zu tun ist und warum; ohne Angabe „erst bewerten“. */
  incomplete?: { todo: string; reason: string };
  /** Die Untergrenze der Kennzahl folgt der Anleiherendite (Hürde, `withHurdle`); sonst gilt der Wert des Profils. */
  hurdle: boolean;
  /** Abschnitt ihres Dokuments, der die Hürde regelt (z. B. "7.1"); die Tageswerte der Strategie-Seite verweisen darauf. */
  hurdleSection?: string;
  /** Profile der Strategie; das erste gilt, wenn ein Portfolio keines von ihnen nennt. */
  profiles: readonly StrategyProfile[];
  /**
   * So weit kann ein Urteil den Risikowert eines unvollständig bewerteten Titels höchstens senken; fehlt bei Strategien ohne
   * Urteil. Das Portfolio entscheidet damit, ob ein gehaltener Titel noch ein Urteil braucht oder schon ausgeschlossen ist.
   */
  judgementBonus?: number;
  /** Die Strategie verlangt je Titel ein Urteil; Watchlist und Portfolio zeigen dann offene Bewertungen und den Lauf dazu. */
  judged: boolean;
  /**
   * Kennzahl eines Titels heute; `cache` teilt teure Zwischenergebnisse zwischen Aufrufen (`ScoreCache`). Mit `user` rechnet sie
   * mit dessen eigenen Werten, wo er welche hat (Spezifikation 6); ohne ihn mit den gemeinsamen.
   */
  score(db: Database, stock: Stock, date: string, cache?: ScoreCache, user?: number): StockScore;
  /**
   * Titel auf der Watchlist von `user`, deren fertige Bewertung wieder anzusehen ist (Nachricht nach dem Abgleich); ohne sie
   * kennt die Strategie keine Prüfungen. Was sie dafür rechnet, legt sie in `cache`.
   */
  dueReviews?(db: Database, date: string, cache: ScoreCache, user: number): string[];
  /** Erklärung für die Aktienseite; ohne sie zeigt die Seite Kennzahl, Rang und Gründe aus `score`, ohne Herleitung. */
  explain?(db: Database, stock: Stock, date: string): StockExplanation;
  /** Kennzahl zu einem früheren Stichtag, nur aus dem, was damals bekannt war (Rückblick). Darf werfen; das zählt als Fehler. */
  scoreAt(input: PointInTime): HistoricalScore;
}
