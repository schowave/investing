// Zielportfolio: das Verfahren, das alle Strategien teilen (Rückflussrendite 7.2, Dividendenrendite 2.2). Jede Strategie liefert
// je Titel Kennzahl, Risikowert und Vollständigkeit (`Stock`) und ein Profil; Kandidaten, Reihenfolge, Positionslimits, Tausch
// und Vorschläge folgen hier für alle gleich. Eine Strategie ohne Risikowert liefert 0 und bekommt so volle Positionen.
// Gewichte sind Anteile am Portfolio (0.08 = 8 %).

/**
 * Ab diesem Risikowert ist eine Aktie ausgeschlossen (Risikoklasse „Spekulation“ der Rückflussrendite, Strategie 6.5). Teil des
 * gemeinsamen Verfahrens, weil der Risikowert es ist; Strategien ohne Risikowert liefern 0 und sind nie betroffen.
 */
export const EXCLUSION_SCORE = 0.75;

export interface Profile {
  baseLimit: number;
  minPosition: number;
  /** Höchstzahl neuer Titel je Branche und Region; `null` schaltet die Regel ab. */
  maxPerSectorAndRegion: number | null;
  maxSectorShare: number | null;
  maxRegionShare: number | null;
  /**
   * Feste Zahl der Titel im Ziel; `null`: so viele, wie der freie Rest trägt. Mit fester Zahl steht die Auswahl vorab fest (die
   * ersten der Rangfolge), und was die gehaltenen unter ihnen wiegen, steht für Käufe nicht zur Verfügung.
   */
  maxPositions: number | null;
  /** Aufschlag in Prozentpunkten (als Anteil), den gehaltene Titel in der Sortierung erhalten. */
  swapThreshold: number;
  /**
   * Untergrenze der inneren Rendite. Fester Ersatzwert, falls keine Anleiherendite vorliegt; sonst gilt `hurdleRate`.
   * Sie ist kein Renditeziel: Ausgewählt wird nach Rangfolge, die Grenze hält nur fern, was Anleihen nicht schlägt.
   */
  minReturn: number;
}

export interface HurdleParams {
  /** Aufschlag auf die Rendite der zehnjährigen Euro-Staatsanleihe. */
  premium: number;
  /** Untergrenze, auch bei sehr niedrigen Zinsen. */
  floor: number;
}

const DEFAULT_HURDLE_PARAMS: HurdleParams = { premium: 0, floor: 0 };

/** Mindestrendite aus dem Zinsniveau: Anleiherendite plus Aufschlag, mindestens die Untergrenze. */
export function hurdleRate(bondYield: number, params: HurdleParams = DEFAULT_HURDLE_PARAMS): number {
  return Math.max(params.floor, bondYield + params.premium);
}

/** Profil mit der Mindestrendite zum aktuellen Zinsniveau; ohne Anleiherendite bleibt der feste Wert des Profils. */
export function withHurdle(profile: Profile, bondYield: number | null, params: HurdleParams = DEFAULT_HURDLE_PARAMS): Profile {
  return bondYield === null ? profile : { ...profile, minReturn: hurdleRate(bondYield, params) };
}

export interface Stock {
  id: string;
  /** Innere Rendite im Basisfall; `null`, wenn nicht berechenbar. */
  innerReturn: number | null;
  riskScore: number;
  /** Alle Eingaben und alle 15 Risikofaktoren sind gesetzt. */
  complete: boolean;
  sector: string;
  region: string;
  /** Aktuelles Gewicht im Portfolio, 0 wenn nicht gehalten. */
  heldWeight: number;
  /**
   * Gehalten, auch wenn das Gewicht unbekannt ist (Titel ohne Kurs). Fehlt der Wert, gilt gehalten, wer ein Gewicht hat. Gehaltene
   * Titel behalten Tauschaufschlag und Platz, auch ohne Kurs.
   */
  held?: boolean;
}

interface Position {
  id: string;
  weight: number;
}

export interface TargetPortfolio {
  positions: Position[];
  cash: number;
}

/** Positionslimit je Titel. */
export function positionLimit(baseLimit: number, riskScore: number): number {
  return Math.max(0, baseLimit * (1 - riskScore));
}

export function isCandidate(stock: Stock, profile: Profile): boolean {
  return stock.complete && stock.riskScore < EXCLUSION_SCORE && stock.innerReturn !== null && stock.innerReturn >= profile.minReturn;
}

const EPSILON = 1e-9;

const isHeld = (s: Stock) => s.held ?? s.heldWeight > 0;

/**
 * @param reserved Anteil des Portfolios, über den hier nicht entschieden wird (sonstige Anlagen, gehaltene Titel ohne vollständige
 *   oder mit zweifelhaften Zahlen); er steht für Aktien nicht zur Verfügung, sonst übersteigen die Käufe das Geld.
 */
export function targetPortfolio(stocks: readonly Stock[], profile: Profile, reserved = 0): TargetPortfolio {
  const sortKey = (s: Stock) => (s.innerReturn ?? 0) + (isHeld(s) ? profile.swapThreshold : 0);
  const candidates = stocks.filter((s) => isCandidate(s, profile)).sort((a, b) => sortKey(b) - sortKey(a) || a.id.localeCompare(b.id));

  const positions: Position[] = [];
  const sectorShare = new Map<string, number>();
  const regionShare = new Map<string, number>();
  const sectorRegionCount = new Map<string, number>();
  let remaining = Math.max(0, 1 - reserved);
  const selected = profile.maxPositions === null ? candidates : candidates.slice(0, profile.maxPositions);
  // Gewicht der gehaltenen Titel, die in der festen Auswahl noch folgen: Ihnen nimmt ein Kauf weiter vorn nichts weg.
  let heldBehind = profile.maxPositions === null ? 0 : selected.reduce((sum, s) => sum + (isHeld(s) ? s.heldWeight : 0), 0);

  for (const stock of selected) {
    if (remaining < EPSILON) break;
    const held = isHeld(stock);
    if (held && profile.maxPositions !== null) heldBehind -= stock.heldWeight;
    const free = Math.max(0, remaining - heldBehind);
    const sectorRegion = `${stock.sector}|${stock.region}`;

    // Die Zählregel gilt nur für Neuaufnahmen; gehaltene Titel bleiben.
    if (!held && profile.maxPerSectorAndRegion !== null && (sectorRegionCount.get(sectorRegion) ?? 0) >= profile.maxPerSectorAndRegion) {
      continue;
    }

    const sectorRoom = profile.maxSectorShare === null ? Infinity : profile.maxSectorShare - (sectorShare.get(stock.sector) ?? 0);
    const regionRoom = profile.maxRegionShare === null ? Infinity : profile.maxRegionShare - (regionShare.get(stock.region) ?? 0);
    let weight = Math.max(0, Math.min(positionLimit(profile.baseLimit, stock.riskScore), sectorRoom, regionRoom, free));
    // Limits gelten zum Kaufzeitpunkt: eine gewachsene Position wird nicht gekürzt.
    if (held) weight = Math.max(weight, stock.heldWeight);
    weight = Math.min(weight, remaining);
    if (!held && (weight < profile.minPosition - EPSILON || weight < EPSILON)) continue;

    positions.push({ id: stock.id, weight });
    remaining -= weight;
    sectorShare.set(stock.sector, (sectorShare.get(stock.sector) ?? 0) + weight);
    regionShare.set(stock.region, (regionShare.get(stock.region) ?? 0) + weight);
    sectorRegionCount.set(sectorRegion, (sectorRegionCount.get(sectorRegion) ?? 0) + 1);
  }

  return { positions, cash: Math.max(0, remaining) };
}

export interface Proposal {
  id: string;
  action: "kaufen" | "verkaufen";
  /** Gewichtsänderung, positiv bei Kauf, negativ bei Verkauf. */
  change: number;
}

/**
 * Kauf- und Verkaufsvorschläge aus Ist-Bestand und Zielportfolio (Strategie 7.4). Ein gehaltener Titel, dem das Ziel weniger gibt,
 * als er wiegt, bekam nur noch den freien Rest (7.2, Schritt 3): Der Teil darüber wird verkauft, sonst fehlte den Käufen das Geld.
 */
export function proposals(stocks: readonly Stock[], target: TargetPortfolio): Proposal[] {
  const targetWeight = new Map(target.positions.map((p) => [p.id, p.weight]));
  const result: Proposal[] = [];
  for (const stock of stocks) {
    const goal = targetWeight.get(stock.id);
    if (goal === undefined) {
      if (stock.heldWeight > 0) result.push({ id: stock.id, action: "verkaufen", change: -stock.heldWeight });
    } else if (goal > stock.heldWeight + EPSILON) {
      result.push({ id: stock.id, action: "kaufen", change: goal - stock.heldWeight });
    } else if (goal < stock.heldWeight - EPSILON) {
      result.push({ id: stock.id, action: "verkaufen", change: goal - stock.heldWeight });
    }
  }
  return result;
}
