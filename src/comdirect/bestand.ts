// Ordnet die Positionen eines comdirect-Depots dem Bestand eines Portfolios zu (Spezifikation 6.1). Rein rechnend:
// kein Abruf, keine Datenbank; die Vorschau zeigt, was die Übernahme ändern würde.

import { type Listing, pickListing } from "../data/listings.ts";

/** Eine Position im Depot, wie die Bank sie meldet, schon geprüft und auf das Nötige reduziert. */
export interface DepotPosition {
  isin: string | null;
  wkn: string;
  name: string;
  /** Aktie: kommt über die ISIN in den Bestand. Sonstiges: Fonds, ETF, Anleihe, Zertifikat und alles andere. */
  kind: "aktie" | "sonstiges";
  /** Stückzahl; bei Anleihen der Nennwert. */
  quantity: number;
  /** Kurswert laut Bank in Euro; `null`, wenn die Bank keinen in Euro nennt. */
  valueEur: number | null;
  /** Einstandswert laut Bank in Euro (was die Position gekostet hat); fehlt oder `null`, wenn die Bank keinen in Euro nennt. */
  costEur?: number | null;
}

/** Das Depot ist führend: Was dort nicht liegt, fällt weg. */
export type RowStatus = "neu" | "geändert" | "gleich" | "weg";

interface PreviewRow {
  stockId: string;
  name: string;
  isin: string | null;
  before: number;
  after: number;
  status: RowStatus;
}

/** Position, die als sonstige Anlage zählt: keine Aktie, oder eine Aktie, die noch nicht in der Datenbank steht. */
interface OtherRow {
  name: string;
  isin: string | null;
  wkn: string;
  quantity: number;
  valueEur: number | null;
  /** `true`: eine Aktie, die über die ISIN aufgenommen wird und beim nächsten Abruf in den Bestand geht. */
  pendingImport: boolean;
  /** `true`: eine Aktie, deren Aufnahme vor Kurzem schon versucht wurde und nicht gelang. */
  notFound: boolean;
}

export interface Preview {
  rows: PreviewRow[];
  others: OtherRow[];
  cash: { before: number; after: number };
  other: { before: number; after: number };
  /** Stückzahl je Aktie nach der Übernahme. */
  shares: Map<string, number>;
  /** Einstandswert je Aktie in Euro, nur wenn die Bank ihn für alle Positionen der Aktie in Euro nennt. */
  costs: Map<string, number>;
  /** Kurswert je Aktie laut Bank in Euro, nur wenn die Bank ihn für alle Positionen der Aktie in Euro nennt. */
  bankValues: Map<string, number>;
  /** ISINs von Aktien, die noch nicht in der Datenbank stehen. */
  missingIsins: string[];
  /** Hinweise, die der Nutzer vor der Übernahme sehen soll. */
  warnings: string[];
}

export interface CurrentBestand {
  cashEur: number;
  otherEur: number;
  shares: ReadonlyMap<string, number>;
  /** Anzeigenamen gehaltener Aktien, für weggefallene Positionen. */
  names: ReadonlyMap<string, string>;
}

const round = (value: number) => Math.round(value * 100) / 100;
/** Stückzahlen auf sechs Stellen: Bruchstücke aus Sparplänen in mehreren Lagerstellen addieren sich sonst ungenau. */
const roundShares = (value: number) => Math.round(value * 1e6) / 1e6;

/**
 * Vergleicht das Depot mit dem heutigen Bestand.
 * @param listings Notizen je ISIN, wie sie in der Datenbank stehen.
 * @param cashEur Saldo des Verrechnungskontos; `null`, wenn keins gefunden wurde (der Barbestand bleibt dann).
 * @param triedIsins ISINs, deren Aufnahme vor Kurzem scheiterte; sie werden nicht noch einmal angestoßen.
 */
export function previewBestand(
  positions: readonly DepotPosition[],
  cashEur: number | null,
  listings: ReadonlyMap<string, readonly Listing[]>,
  current: CurrentBestand,
  triedIsins: ReadonlySet<string> = new Set(),
): Preview {
  const shares = new Map<string, number>();
  const names = new Map(current.names);
  const isins = new Map<string, string | null>();
  const others: OtherRow[] = [];
  const missing = new Set<string>();
  const warnings: string[] = [];
  /** Stückzahlen je Notiz aus den einzelnen Positionen der Bank, um Zusammengezähltes sichtbar zu machen. */
  const parts = new Map<string, number[]>();
  /** Einstandswerte je Notiz; `null`, sobald einer Position der Wert fehlt. */
  const costs = new Map<string, number | null>();
  const bankValues = new Map<string, number | null>();

  for (const position of positions) {
    if (position.quantity <= 0) continue;
    const found = position.kind === "aktie" && position.isin ? listings.get(position.isin) : undefined;
    if (found && found.length > 0) {
      const id = pickListing(found, current.shares);
      shares.set(id, roundShares((shares.get(id) ?? 0) + position.quantity));
      parts.set(id, [...(parts.get(id) ?? []), position.quantity]);
      const cost = position.costEur ?? null;
      costs.set(id, costs.has(id) && costs.get(id) === null ? null : cost === null ? null : (costs.get(id) ?? 0) + cost);
      const value = position.valueEur;
      bankValues.set(
        id,
        bankValues.has(id) && bankValues.get(id) === null ? null : value === null ? null : (bankValues.get(id) ?? 0) + value,
      );
      if (!names.has(id)) names.set(id, position.name);
      isins.set(id, position.isin);
      continue;
    }
    const unknownStock = position.kind === "aktie" && position.isin !== null;
    const notFound = unknownStock && triedIsins.has(position.isin!);
    const pendingImport = unknownStock && !notFound;
    if (pendingImport) missing.add(position.isin!);
    if (notFound && !warnings.some((w) => w.includes(position.isin!)))
      warnings.push(
        `${position.name} (${position.isin}): Die Aufnahme über die ISIN ist in den letzten 30 Tagen gescheitert (der Anbieter führt keine Notiz mit Abschlüssen); zählt als sonstige Anlage.`,
      );
    if (position.kind === "aktie" && position.isin === null)
      warnings.push(`${position.name} (WKN ${position.wkn}): Aktie ohne ISIN, zählt als sonstige Anlage.`);
    if (position.valueEur === null) warnings.push(`${position.name} (WKN ${position.wkn}): kein Kurswert in Euro, zählt mit 0.`);
    others.push({
      name: position.name,
      isin: position.isin,
      wkn: position.wkn,
      quantity: position.quantity,
      valueEur: position.valueEur,
      pendingImport,
      notFound,
    });
  }

  const ids = new Set([...current.shares.keys(), ...shares.keys()]);
  const rows: PreviewRow[] = [...ids].map((stockId) => {
    const before = current.shares.get(stockId) ?? 0;
    const after = shares.get(stockId) ?? 0;
    const status: RowStatus = before === 0 ? "neu" : after === 0 ? "weg" : roundShares(before) === after ? "gleich" : "geändert";
    return { stockId, name: names.get(stockId) ?? stockId, isin: isins.get(stockId) ?? null, before, after, status };
  });
  const order: Record<RowStatus, number> = { neu: 0, geändert: 1, weg: 2, gleich: 3 };
  rows.sort((a, b) => order[a.status] - order[b.status] || a.name.localeCompare(b.name, "de"));

  // Mehrere Positionen derselben Aktie (Lagerstellen) werden addiert; liefert die Bank eine doppelt, stimmt die Summe nicht.
  for (const [stockId, quantities] of parts) {
    if (quantities.length < 2) continue;
    warnings.push(
      `${stockId}: ${quantities.length} Positionen im Depot (${quantities.map((q) => String(q).replace(".", ",")).join(" und ")} Stück), zusammen ${String(shares.get(stockId)).replace(".", ",")} Stück. Bitte mit dem Depot vergleichen, falls eine Position doppelt geliefert wurde.`,
    );
  }

  if (cashEur === null) warnings.push("Kein Verrechnungskonto zum Depot gefunden; der Barbestand bleibt, wie er ist.");
  if (cashEur !== null && cashEur < 0) warnings.push("Das Verrechnungskonto ist im Minus; der Barbestand wird 0.");
  return {
    rows,
    others,
    cash: { before: current.cashEur, after: cashEur === null ? current.cashEur : Math.max(0, round(cashEur)) },
    other: { before: current.otherEur, after: round(others.reduce((sum, o) => sum + (o.valueEur ?? 0), 0)) },
    shares,
    costs: new Map([...costs].flatMap(([id, cost]) => (cost === null ? [] : [[id, round(cost)] as const]))),
    bankValues: new Map([...bankValues].flatMap(([id, value]) => (value === null ? [] : [[id, round(value)] as const]))),
    missingIsins: [...missing],
    warnings,
  };
}

/** Ab dieser Abweichung zwischen dem Kurswert laut Bank und dem Wert mit dem Kurs der Anwendung gibt es einen Hinweis. */
const VALUE_TOLERANCE = 0.2;

/**
 * Hinweise auf Aktien, deren Wert in der Anwendung (Stückzahl mal letzter Kurs) mehr als 20 % vom Kurswert laut Bank abweicht:
 * meist ein falscher oder veralteter Kurs, eine falsche Notiz oder ein Split, den die Kurse noch nicht kennen.
 */
export function valueWarnings(
  bankValues: ReadonlyMap<string, number>,
  ownValues: ReadonlyMap<string, number>,
  names: ReadonlyMap<string, string>,
  format: (eur: number) => string,
): string[] {
  return [...bankValues].flatMap(([id, bank]) => {
    const own = ownValues.get(id);
    if (own === undefined || !(bank > 0) || !(own > 0) || Math.abs(own / bank - 1) <= VALUE_TOLERANCE) return [];
    return [`${names.get(id) ?? id}: Kurswert laut Bank ${format(bank)}, mit dem Kurs hier ${format(own)}; Kurs oder Notiz prüfen.`];
  });
}
