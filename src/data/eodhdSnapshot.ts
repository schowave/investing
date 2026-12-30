// Was außer den Jahresabschlüssen in der gespeicherten Fundamentals-Antwort von EODHD steht: Kennzahlen zum Kurs,
// Quartalsmeldungen, Insidergeschäfte, Unternehmensangaben. Alles, was diese Antwort liest, liest sie hier, geprüft mit zod.

import { z } from "zod";
import type { Database } from "./db.ts";

/** Art der gespeicherten Rohantwort in `raw_documents`. */
export const FUNDAMENTALS_KIND = "eodhd-fundamentals";

export interface EodhdSnapshot {
  /** CIK bei der SEC, wie der Anbieter sie nennt (nur US-Titel); ungeprüft, ob sie eine gültige CIK ist. */
  cik: string | null;
  /** 52-Wochen-Hoch in der Börseneinheit (z. B. Pence bei der LSE), nicht in der gespeicherten Kurseinheit. */
  week52High: number | null;
  /** Umsatz des letzten Quartals gegen das Vorjahresquartal, z. B. -0.18. */
  quarterlyRevenueGrowth: number | null;
  /** Gemeldete und geschätzte Quartalsgewinne, ungeordnet. */
  earnings: {
    date: string;
    reportDate: string | null;
    epsActual: number | null;
    epsEstimate: number | null;
    surprisePercent: number | null;
  }[];
  company: {
    industry: string | null;
    ipoDate: string | null;
    employees: number | null;
    description: string | null;
    /** "Name, Titel". */
    officers: string[];
  };
  insiderTransactions: {
    date: string | null;
    owner: string | null;
    /** "A" Erwerb, "D" Abgabe. */
    acquiredDisposed: string | null;
    code: string | null;
    amount: number | null;
    price: number | null;
    heldAfter: number | null;
  }[];
  analystRatings: { rating: number | null; targetPrice: number | null } | null;
  /** Gewinnschätzungen je Aktie mit ihrem Verlauf, je Zeitraum (`0y` laufendes, `+1y` nächstes Geschäftsjahr, `0q`, `+1q`). */
  estimateTrend: EstimateTrend[];
  /** Gewinn der letzten vier Quartale; `null`, wenn der Anbieter keine vier aufeinanderfolgenden Quartale führt. */
  recentProfit: RecentProfit | null;
}

/** Gewinn der letzten vier Quartale auf zwei Wegen: Nur wenn beide übereinstimmen, ist er belastbar (Halbjahresmelder, Lücken). */
export interface RecentProfit {
  /** Ende des jüngsten Quartals und Tag der Meldung, soweit bekannt. */
  quarter: string;
  reportedOn: string | null;
  /** Summe der Quartalsgewinne. */
  byQuarters: number;
  /** Umsatz über zwölf Monate mal Gewinnmarge. */
  byMargin: number;
  /** Gewinn des letzten Geschäftsjahrs und dessen Ende. */
  lastYear: number;
  lastReport: string;
}

export interface EstimateTrend {
  period: string | null;
  analysts: number | null;
  current: number | null;
  /** Stand der Schätzung vor so vielen Tagen, vom Abruf aus gerechnet. */
  daysAgo: { 7: number | null; 30: number | null; 60: number | null; 90: number | null };
}

/** Beträge kommen als Zahl oder Text; leer, fehlend oder nicht lesbar heißt `null`. */
const Num = z
  .unknown()
  .optional()
  .transform((value): number | null => {
    const n = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
    return typeof n === "number" && Number.isFinite(n) ? n : null;
  });
const Text = z
  .unknown()
  .optional()
  .transform((value): string | null => (typeof value === "string" && value.trim() !== "" ? value.trim() : null));
const Section = z.looseObject({}).catch({});

/** Einträge eines Objekts oder einer Liste; Einträge in fremder Form fallen weg, statt die ganze Antwort zu verwerfen. */
function listOf<T>(row: z.ZodType<T>) {
  return z
    .unknown()
    .optional()
    .transform((value): T[] => {
      if (value === null || typeof value !== "object") return [];
      return Object.values(value).flatMap((entry) => {
        const parsed = row.safeParse(entry);
        return parsed.success ? [parsed.data] : [];
      });
    });
}

const Officer = z.looseObject({ Name: Text, Title: Text }).transform((o) => [o.Name, o.Title].filter(Boolean).join(", "));
const Quarter = z.looseObject({ date: z.string(), reportDate: Text, epsActual: Num, epsEstimate: Num, surprisePercent: Num });
const Trend = z
  .looseObject({
    period: Text,
    earningsEstimateNumberOfAnalysts: Num,
    epsTrendCurrent: Num,
    epsTrend7daysAgo: Num,
    epsTrend30daysAgo: Num,
    epsTrend60daysAgo: Num,
    epsTrend90daysAgo: Num,
  })
  .transform(
    (t): EstimateTrend => ({
      period: t.period,
      analysts: t.earningsEstimateNumberOfAnalysts,
      current: t.epsTrendCurrent,
      daysAgo: { 7: t.epsTrend7daysAgo, 30: t.epsTrend30daysAgo, 60: t.epsTrend60daysAgo, 90: t.epsTrend90daysAgo },
    }),
  );
const Insider = z
  .looseObject({
    transactionDate: Text,
    date: Text,
    ownerName: Text,
    transactionAcquiredDisposed: Text,
    transactionCode: Text,
    transactionAmount: Num,
    transactionPrice: Num,
    postTransactionAmount: Num,
  })
  .transform((t) => ({
    date: t.transactionDate ?? t.date,
    owner: t.ownerName,
    acquiredDisposed: t.transactionAcquiredDisposed,
    code: t.transactionCode,
    amount: t.transactionAmount,
    price: t.transactionPrice,
    heldAfter: t.postTransactionAmount,
  }));

/** Vier aufeinanderfolgende Quartalsenden liegen höchstens so viele Tage auseinander; Halbjahresmelder kommen auf 540. */
const FOUR_QUARTERS_DAYS = 300;
const Statement = z.looseObject({ quarterly: Section.optional(), yearly: Section.optional() }).catch({});

function recentProfitOf(root: z.infer<typeof Answer>): RecentProfit | null {
  const income = Statement.parse(root.Financials?.Income_Statement);
  const profits = (rows: Record<string, unknown> | undefined) =>
    Object.entries(rows ?? {})
      .map(([date, row]) => ({ date, profit: Num.parse(Section.parse(row).netIncome) }))
      .sort((a, b) => a.date.localeCompare(b.date));
  const last = profits(income.yearly).at(-1);
  const four = profits(income.quarterly).slice(-4);
  const revenue = Num.parse(root.Highlights?.RevenueTTM);
  const margin = Num.parse(root.Highlights?.ProfitMargin);
  const newest = four.at(-1);
  if (!last || last.profit === null || !newest || four.length < 4 || revenue === null || margin === null) return null;
  if (newest.date <= last.date || (Date.parse(newest.date) - Date.parse(four[0]!.date)) / 86_400_000 > FOUR_QUARTERS_DAYS) return null;
  let byQuarters = 0;
  for (const { profit } of four) {
    if (profit === null) return null;
    byQuarters += profit;
  }
  const reported = root.Earnings?.History.find((entry) => entry.date === newest.date)?.reportDate ?? null;
  return {
    quarter: newest.date,
    reportedOn: reported,
    byQuarters,
    byMargin: revenue * margin,
    lastYear: last.profit,
    lastReport: last.date,
  };
}

const Answer = z
  .looseObject({
    General: z
      .looseObject({
        CIK: z.union([z.string(), z.number()]).transform(String).nullish().catch(null),
        Industry: Text,
        GicIndustry: Text,
        IPODate: Text,
        FullTimeEmployees: Num,
        Description: Text,
        Officers: listOf(Officer),
      })
      .catch({ Industry: null, GicIndustry: null, IPODate: null, FullTimeEmployees: null, Description: null, Officers: [] })
      .optional(),
    Technicals: Section.optional(),
    Highlights: Section.optional(),
    Financials: Section.optional(),
    Earnings: z
      .looseObject({ History: listOf(Quarter), Trend: listOf(Trend) })
      .catch({ History: [], Trend: [] })
      .optional(),
    InsiderTransactions: listOf(Insider),
    AnalystRatings: z.looseObject({ Rating: Num, TargetPrice: Num }).nullish().catch(null),
  })
  .catch({ InsiderTransactions: [] });

/** Liest die Rohantwort; eine kaputte oder fremde Antwort ergibt eine leere Momentaufnahme, keinen Fehler. */
export function parseEodhdSnapshot(json: string): EodhdSnapshot {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    data = {};
  }
  const root = Answer.parse(data);
  const general = root.General;
  return {
    cik: general?.CIK ?? null,
    week52High: Num.parse(root.Technicals?.["52WeekHigh"]),
    quarterlyRevenueGrowth: Num.parse(root.Highlights?.QuarterlyRevenueGrowthYOY),
    earnings: root.Earnings?.History ?? [],
    company: {
      industry: general?.Industry ?? general?.GicIndustry ?? null,
      ipoDate: general?.IPODate ?? null,
      employees: general?.FullTimeEmployees ?? null,
      description: general?.Description ?? null,
      officers: (general?.Officers ?? []).filter((o) => o !== ""),
    },
    insiderTransactions: root.InsiderTransactions,
    analystRatings: root.AnalystRatings ? { rating: root.AnalystRatings.Rating, targetPrice: root.AnalystRatings.TargetPrice } : null,
    estimateTrend: root.Earnings?.Trend ?? [],
    recentProfit: recentProfitOf(root),
  };
}

// Gelesene Momentaufnahmen je Datenbank und Titel mit dem Zeitpunkt ihres Abrufs. Die Rangliste bewertet bei jeder Anfrage alle
// Titel; die Rohantwort zu entpacken und zu prüfen war dabei mehr als die Hälfte der Zeit. Ein neuer Abruf ändert `fetchedAt`
// und damit den Eintrag.
const parsed = new WeakMap<Database, Map<string, { fetchedAt: string; snapshot: EodhdSnapshot }>>();

/** Höchstzahl gemerkter Momentaufnahmen je Datenbank; die Watchlist hat heute rund 200 Titel. */
export const SNAPSHOT_CACHE_MAX = 400;

function stored(db: Database, stockId: string): { fetchedAt: string; snapshot: EodhdSnapshot } | null {
  const fetchedAt = db.rawDocumentFetchedAt(stockId, FUNDAMENTALS_KIND);
  if (fetchedAt === null) return null;
  let byStock = parsed.get(db);
  if (!byStock) {
    byStock = new Map();
    parsed.set(db, byStock);
  }
  const known = byStock.get(stockId);
  byStock.delete(stockId);
  if (known?.fetchedAt === fetchedAt) {
    byStock.set(stockId, known);
    return known;
  }
  const document = db.rawDocument(stockId, FUNDAMENTALS_KIND);
  if (!document) return null;
  const entry = { fetchedAt: document.fetchedAt, snapshot: parseEodhdSnapshot(document.body) };
  byStock.set(stockId, entry);
  // Zuletzt gelesene zuerst behalten (Map hält die Reihenfolge des Einfügens): Watchlist und Bestand passen hinein, ein
  // Einstufungslauf über den Datenvorrat bläht den Speicher des Servers nicht auf.
  if (byStock.size > SNAPSHOT_CACHE_MAX) byStock.delete(byStock.keys().next().value!);
  return entry;
}

/** Momentaufnahme aus der gespeicherten Rohantwort; `null`, wenn keine gespeichert ist. */
export function storedSnapshot(db: Database, stockId: string): EodhdSnapshot | null {
  return stored(db, stockId)?.snapshot ?? null;
}

/** Verlauf der Gewinnschätzungen und Gewinn der letzten vier Quartale mit dem Tag des Abrufs, auf den sich „vor 30 Tagen“ bezieht; `null` ohne Rohantwort. */
export function storedEstimateTrend(
  db: Database,
  stockId: string,
): { fetchedOn: string; trend: EstimateTrend[]; recentProfit: RecentProfit | null } | null {
  const entry = stored(db, stockId);
  return entry
    ? { fetchedOn: entry.fetchedAt.slice(0, 10), trend: entry.snapshot.estimateTrend, recentProfit: entry.snapshot.recentProfit }
    : null;
}
