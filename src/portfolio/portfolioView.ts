// Ist-Bestand gegen Zielportfolio, für jede Strategie gleich (Rückflussrendite 7, Dividendenrendite 2.2). Reine Rechnung.

import type { Strategy } from "../strategies/strategy.ts";
import type { Profile } from "./target.ts";
import { EXCLUSION_SCORE, isCandidate, proposals, targetPortfolio } from "./target.ts";

export interface PortfolioItem {
  id: string;
  sector: string;
  region: string;
  /** Kennzahl der Strategie; bei der Rückflussrendite die innere Rendite (daher der Name). */
  innerReturn: number | null;
  riskScore: number;
  complete: boolean;
  /** Gehaltene Stückzahl, 0 wenn nicht gehalten. */
  shares: number;
  /** Kurs je Aktie in Euro; `null`, wenn Kurs oder Wechselkurs fehlen. */
  priceEur: number | null;
  /** Zahlen und Kurs passen nicht zusammen (`doubtfulNumbers`); die Rendite zählt dann weder für die Auswahl noch im Schnitt. */
  doubtful?: boolean;
  /**
   * `false`: Das Portfolio kann den Titel nicht kaufen (nicht im Anlageuniversum des Wikifolios); er ist dann kein Kandidat
   * (Strategie 7.1). Fehlt der Wert, gilt der Titel als handelbar.
   */
  tradable?: boolean;
  /**
   * `false`: Die Daten sind nicht bestätigt (`dataStatus`): kein Kauf und kein Zukauf, Verkäufe unberührt (Strategie 7.1).
   * Fehlt der Wert, gibt es keine Einschränkung.
   */
  confirmed?: boolean;
}

interface PortfolioRow {
  id: string;
  shares: number;
  /** Wert in Euro; `null`, wenn gehalten, aber ohne Kurs. */
  valueEur: number | null;
  /** Kurs je Aktie in Euro; `null` ohne Kurs oder Wechselkurs. */
  priceEur: number | null;
  heldWeight: number;
  targetWeight: number;
  /**
   * "bewerten": gehalten, aber unvollständig bewertet; "prüfen": gehalten, aber mit zweifelhaften Zahlen. Beide bleiben stehen
   * und belegen ihren Anteil vorab (`Zielgewicht` 0, kein Vorschlag).
   */
  action: "kaufen" | "verkaufen" | "halten" | "bewerten" | "prüfen" | null;
  /** Gewichtsänderung des Vorschlags, 0 ohne Vorschlag. */
  change: number;
  changeEur: number;
  /** Warum der Titel nicht oder nur mit einem Teil seines Gewichts im Zielportfolio steht; sonst `null`. */
  reason: string | null;
}

export interface Share {
  name: string;
  held: number;
  target: number;
}

export interface PortfolioView {
  totalEur: number;
  cashWeight: number;
  /** Anteil der Anlagen außerhalb der Strategie. */
  otherWeight: number;
  targetCashWeight: number;
  /** Gehaltene Titel und Titel des Zielportfolios, Ziel absteigend. */
  rows: PortfolioRow[];
  sectors: Share[];
  regions: Share[];
  /** Gehaltene Titel ohne Kurs; ihr Wert fehlt in der Summe. */
  unpriced: string[];
  /**
   * Innere Rendite der gehaltenen Aktien im Schnitt, nach Wert gewichtet: was der Bestand bringt, wenn nicht mehr
   * umgeschichtet wird. Bargeld und sonstige Anlagen zählen nicht mit. `null`, wenn kein gehaltener Titel eine Rendite hat.
   */
  heldReturn: number | null;
  /** Dasselbe für die Titel des Zielportfolios. */
  targetReturn: number | null;
  /** Gehaltene Titel ohne berechenbare oder ohne belastbare Rendite; sie fehlen im Schnitt. */
  heldWithoutReturn: string[];
  /** Titel, die Kandidat wären, aber in diesem Portfolio nicht handelbar sind (Strategie 7.1). */
  untradable: string[];
  /** Titel, die ohne bestätigte Daten nicht gekauft oder aufgestockt werden (Strategie 7.1). */
  unconfirmed: string[];
}

/** Mit dem Gewicht gemittelte innere Rendite; Titel ohne Gewicht oder ohne Rendite bleiben außen vor. */
function averageReturn(entries: readonly { weight: number; innerReturn: number | null }[]): number | null {
  let weight = 0;
  let sum = 0;
  for (const entry of entries) {
    if (!(entry.weight > 0) || entry.innerReturn === null) continue;
    weight += entry.weight;
    sum += entry.weight * entry.innerReturn;
  }
  return weight > 0 ? sum / weight : null;
}

/** Was die Ansicht von der Strategie braucht: wie die Gründe die Kennzahl nennen und wie weit ein Urteil den Risikowert senkt. */
type Wording = Pick<Strategy, "metricLabel" | "belowMinimum" | "judgementBonus" | "incomplete">;

function reasonFor(item: PortfolioItem, profile: Profile, wording: Wording): string {
  if (item.riskScore - (item.complete ? 0 : (wording.judgementBonus ?? 0)) >= EXCLUSION_SCORE) return "Risikowert ab 75 %";
  if (!item.complete) return wording.incomplete?.reason ?? "Bewertung unvollständig";
  if (item.doubtful && item.innerReturn !== null) return "Zahlen zweifelhaft";
  if (item.innerReturn === null) return `${wording.metricLabel} nicht berechenbar`;
  if (item.innerReturn < profile.minReturn) return wording.belowMinimum;
  return "von Titeln mit höherer Rendite verdrängt oder Regelgrenze erreicht";
}

/**
 * Ob ein gehaltener Titel stehen bleibt, statt nach Kennzahl entschieden zu werden: Ein fehlendes Urteil oder zweifelhafte Zahlen
 * sind kein Grund zu verkaufen. Nicht, wenn schon der Risikowert ihn ausschließt oder die Strategie einem zweifelhaften
 * Titel gar keine Kennzahl gibt.
 */
function waitingFor(item: PortfolioItem, wording: Wording): "bewerten" | "prüfen" | null {
  if (!(item.shares > 0) || item.riskScore - (item.complete ? 0 : (wording.judgementBonus ?? 0)) >= EXCLUSION_SCORE) return null;
  if (!item.complete) return "bewerten";
  return item.doubtful && item.innerReturn !== null ? "prüfen" : null;
}

/** Grund eines Teilverkaufs: Der Titel bleibt im Ziel, bekam aber nur noch den freien Rest (Strategie 7.2, Schritt 3). */
const PARTIAL_SALE = "Titel mit höherer Rendite gehen vor; für das ganze Gewicht reicht der Rest nicht";

/** Grund, warum ein gehaltener Titel unter seinem Zielgewicht bleibt. */
const NO_TOP_UP = "Daten nicht bestätigt, kein Zukauf";

const isWaiting = (row: PortfolioRow) => row.action === "bewerten" || row.action === "prüfen";

function shares(rows: readonly PortfolioRow[], items: ReadonlyMap<string, PortfolioItem>, pick: (i: PortfolioItem) => string): Share[] {
  const result = new Map<string, Share>();
  for (const row of rows) {
    const name = pick(items.get(row.id)!);
    const share = result.get(name) ?? { name, held: 0, target: 0 };
    share.held += row.heldWeight;
    share.target += isWaiting(row) ? row.heldWeight : row.targetWeight;
    result.set(name, share);
  }
  return [...result.values()].sort((a, b) => b.target - a.target || b.held - a.held);
}

/**
 * @param otherEur Wert der Anlagen außerhalb der Strategie (Fonds, Anleihen, ETF). Er zählt zum Gesamtwert, damit die
 *   Gewichte der Aktien stimmen; das Zielportfolio verteilt nur den Rest.
 */
export function buildPortfolioView(
  profile: Profile,
  cashEur: number,
  items: readonly PortfolioItem[],
  wording: Wording,
  otherEur = 0,
): PortfolioView {
  const value = (item: PortfolioItem) => (item.shares > 0 && item.priceEur !== null ? item.shares * item.priceEur : 0);
  const totalEur = cashEur + otherEur + items.reduce((sum, item) => sum + value(item), 0);
  const otherWeight = totalEur > 0 ? otherEur / totalEur : 0;
  const weight = (item: PortfolioItem) => (totalEur > 0 ? value(item) / totalEur : 0);

  const usable = (item: PortfolioItem) => (item.doubtful ? null : item.innerReturn);
  const stocks = items.map((item) => ({
    id: item.id,
    innerReturn: usable(item),
    riskScore: item.riskScore,
    complete: item.complete,
    sector: item.sector,
    region: item.region,
    heldWeight: weight(item),
    held: item.shares > 0,
  }));
  // Nicht handelbare Titel sind keine Kandidaten; gehaltene bleiben es, denn was im Portfolio liegt, lässt sich auch verkaufen.
  // Ebenso Titel ohne bestätigte Daten.
  const buyable = (item: PortfolioItem) => (item.tradable !== false && item.confirmed !== false) || item.shares > 0;
  // Was stehen bleibt, belegt seinen Anteil vorab wie die sonstigen Anlagen; sonst verlangte das Ziel mehr Käufe, als Geld da ist.
  const waitingWeight = items.reduce((sum, item) => sum + (waitingFor(item, wording) ? weight(item) : 0), 0);
  const target = targetPortfolio(
    stocks.filter((_, index) => buyable(items[index]!)),
    profile,
    otherWeight + waitingWeight,
  );
  const targetWeight = new Map(target.positions.map((p) => [p.id, p.weight]));
  const proposal = new Map(proposals(stocks, target).map((p) => [p.id, p]));
  const noTopUp = (item: PortfolioItem) => item.confirmed === false && item.shares > 0 && proposal.get(item.id)?.action === "kaufen";

  const rows = items
    .filter((item) => item.shares > 0 || targetWeight.has(item.id))
    .map((item): PortfolioRow => {
      const waiting = waitingFor(item, wording);
      // Ohne Kurs ist das Gewicht unbekannt: kein Kauf über das volle Ziel, kein Verkauf ohne Betrag.
      const unpriced = item.shares > 0 && item.priceEur === null;
      const suggested = waiting || unpriced || noTopUp(item) ? undefined : proposal.get(item.id);
      const inTarget = targetWeight.has(item.id);
      return {
        id: item.id,
        shares: item.shares,
        valueEur: item.shares > 0 && item.priceEur === null ? null : value(item),
        priceEur: item.priceEur,
        heldWeight: weight(item),
        targetWeight: targetWeight.get(item.id) ?? 0,
        action: waiting ?? suggested?.action ?? (inTarget ? "halten" : null),
        change: suggested?.change ?? 0,
        changeEur: (suggested?.change ?? 0) * totalEur,
        reason: !inTarget
          ? reasonFor(item, profile, wording)
          : suggested?.action === "verkaufen"
            ? PARTIAL_SALE
            : noTopUp(item)
              ? NO_TOP_UP
              : null,
      };
    })
    .sort((a, b) => b.targetWeight - a.targetWeight || b.heldWeight - a.heldWeight || a.id.localeCompare(b.id));

  const byId = new Map(items.map((item) => [item.id, item]));
  /** Titel, die Kandidat wären, aber aus diesem Grund nicht gekauft werden. */
  const blocked = (why: (item: PortfolioItem) => boolean) =>
    stocks.filter((stock, index) => items[index]!.shares <= 0 && why(items[index]!) && isCandidate(stock, profile)).map((s) => s.id);
  return {
    totalEur,
    cashWeight: totalEur > 0 ? cashEur / totalEur : 0,
    otherWeight,
    targetCashWeight: target.cash,
    rows,
    sectors: shares(rows, byId, (i) => i.sector),
    regions: shares(rows, byId, (i) => i.region),
    unpriced: items.filter((item) => item.shares > 0 && item.priceEur === null).map((item) => item.id),
    heldReturn: averageReturn(items.map((item) => ({ weight: weight(item), innerReturn: usable(item) }))),
    targetReturn: averageReturn(items.map((item) => ({ weight: targetWeight.get(item.id) ?? 0, innerReturn: usable(item) }))),
    heldWithoutReturn: items.filter((item) => weight(item) > 0 && usable(item) === null).map((item) => item.id),
    untradable: blocked((item) => item.tradable === false),
    // Was das Wikifolio ohnehin nicht handelt, muss niemand prüfen.
    unconfirmed: [
      ...blocked((item) => item.tradable !== false && item.confirmed === false),
      ...items.filter((item) => noTopUp(item) && !waitingFor(item, wording)).map((item) => item.id),
    ],
  };
}
