// Was eine Strategie der Anwendung liefert (GLOSSARY: Strategie). Aus dem gemeinsamen Datenstamm leitet jede Strategie je Titel
// eine Kennzahl ab; mit einem ihrer Profile wird daraus das Zielportfolio (`targetPortfolio`). Vorschläge und Orderzettel
// danach sind für alle Strategien gleich.

import type { Profile } from "../calc/index.ts";
import type { Database, ProfileName, Stock, StrategyId } from "../data/db.ts";
import type { StockValuation } from "../valuation/run.ts";

export interface StockScore {
  /** Kennzahl, nach der die Strategie reiht (Anteil, 0.05 = 5 %); `null`, wenn nicht berechenbar. */
  metric: number | null;
  /** Risikowert; er verkleinert die Position (`positionLimit`). 0, wenn die Strategie keinen kennt. */
  riskScore: number;
  /** Alle Eingaben gesetzt; ohne Vollständigkeit wird ein Titel weder Kandidat noch verkauft. */
  complete: boolean;
  /** Warum die Kennzahl nicht ernst zu nehmen ist; `null`, wenn sie es ist. */
  doubtful: string | null;
}

export interface Strategy {
  id: StrategyId;
  name: string;
  /** Version des Strategiedokuments. */
  version: string;
  /** Datei unter `docs/`, die die Strategie beschreibt. */
  document: "STRATEGIE.md" | "STRATEGIE-DIVIDENDENRENDITE.md";
  /** Bezeichnung der Kennzahl im Satz, z. B. „innere Rendite“ oder „Dividendenrendite“. */
  metricLabel: string;
  /** Grund im Portfolio, wenn die Kennzahl unter der Untergrenze des Profils liegt. */
  belowMinimum: string;
  /** Profile der Strategie; das erste gilt, wenn ein Portfolio keines von ihnen nennt. */
  profiles: readonly { key: ProfileName; label: string }[];
  /** Profil mit den Werten des Tages (etwa der Hürde aus der Anleiherendite). */
  profile(db: Database, key: ProfileName): Profile;
  /**
   * @param valued Schon gerechnete Bewertungen der Rückflussrendite; der Abgleich reicht sie weiter, damit sie nicht je
   *   Portfolio neu gerechnet werden. Andere Strategien brauchen sie nicht.
   */
  score(db: Database, stock: Stock, date: string, valued?: ReadonlyMap<string, StockValuation>): StockScore;
}
