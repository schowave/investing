// Verzeichnis der Strategien. Die erste ist der Standard. Eine neue Strategie kommt als Ordner neben die vorhandenen und mit
// einer Zeile in `STRATEGIES` dazu (Anleitung: docs/strategien/README.md); Rangliste, Portfolios, Musterportfolios, Vergleich
// und Rückblick finden sie dann von selbst.

import { BOND_KEY, type Database } from "../data/db.ts";
import type { Profile } from "../portfolio/target.ts";
import { withHurdle } from "../portfolio/target.ts";
import { DIVIDENDENRENDITE } from "./dividendenrendite/index.ts";
import { RUECKFLUSSRENDITE } from "./rueckflussrendite/index.ts";
import type { Strategy, StrategyProfile } from "./strategy.ts";

export type { ScoreCache, Strategy, StrategyProfile } from "./strategy.ts";

export const STRATEGIES: readonly Strategy[] = [RUECKFLUSSRENDITE, DIVIDENDENRENDITE];

/** Strategie zur Kennung; unbekannte Kennungen (etwa aus einer Adresse) ergeben die Standardstrategie. */
export function strategyById(id: string | null | undefined): Strategy {
  return STRATEGIES.find((s) => s.id === id) ?? STRATEGIES[0]!;
}

/** Strategie und Profil, gewählt als Paar. */
export interface StrategyChoice {
  strategy: Strategy;
  profile: StrategyProfile;
}

/** Strategie und Profil eines Portfolios; ein Profil, das nicht zur Strategie passt, wird ihr erstes. */
export function strategyOf(portfolio: { strategy: string; profile: string }): StrategyChoice {
  const strategy = strategyById(portfolio.strategy);
  const profile = strategy.profiles.find((p) => p.key === portfolio.profile) ?? strategy.profiles[0]!;
  return { strategy, profile };
}

/** Alle Paare aus Strategie und Profil, in der Reihenfolge des Verzeichnisses. */
export function allChoices(): StrategyChoice[] {
  return STRATEGIES.flatMap((strategy) => strategy.profiles.map((profile) => ({ strategy, profile })));
}

/** Schlüssel eines Paars in Formularen und Adressen: „strategie:profil“. */
export const choiceKey = (choice: StrategyChoice) => `${choice.strategy.id}:${choice.profile.key}`;

/** Name eines Paars für die Oberfläche; bei nur einem Profil der Name der Strategie. */
export const choiceLabel = (choice: StrategyChoice) =>
  choice.strategy.profiles.length > 1 ? `${choice.strategy.name} · ${choice.profile.label}` : choice.strategy.name;

/** Paar zu „strategie:profil“; `null`, wenn es das Paar nicht gibt. */
export function choiceByKey(value: unknown): StrategyChoice | null {
  // Aus einer Adresse kann auch eine Liste kommen (`?vorschau=a&vorschau=b`).
  if (typeof value !== "string" || value === "") return null;
  const [id, key] = value.split(":");
  const strategy = STRATEGIES.find((s) => s.id === id);
  const profile = strategy?.profiles.find((p) => p.key === (key ?? strategy.profiles[0]!.key));
  return strategy && profile ? { strategy, profile } : null;
}

/** Profil mit der Untergrenze des Tages: bei Strategien mit Hürde aus der Anleiherendite (`withHurdle`). */
export function profileFor(strategy: Strategy, profile: StrategyProfile, bondYield: number | null): Profile {
  return strategy.hurdle ? withHurdle(profile.values, bondYield) : profile.values;
}

/** Dasselbe mit der Anleiherendite aus der Datenbank. */
export function dailyProfile(db: Database, choice: StrategyChoice): Profile {
  return profileFor(choice.strategy, choice.profile, db.referenceRate(BOND_KEY));
}
