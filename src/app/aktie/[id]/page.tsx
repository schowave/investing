import Link from "next/link";
import { notFound } from "next/navigation";
import { Fragment, type ReactNode } from "react";
import { type FundamentalsYear, sourceOfNote } from "../../../data/db.ts";
import { storedSnapshot } from "../../../data/eodhdSnapshot.ts";
import { runQuota } from "../../../data/runQuota.ts";
import { stockJobs } from "../../../jobs/stockJobs.ts";
import { loadPortfolio } from "../../../portfolio/portfolioRun.ts";
import { EXCLUSION_SCORE, positionLimit } from "../../../portfolio/target.ts";
import type { RiskFactorId } from "../../../strategies/rueckflussrendite/calc/index.ts";
import {
  MANUAL_FOR_FINANCIALS,
  PROFILE_FOCUSED,
  PROFILE_GLOBAL,
  RISK_FACTOR_IDS,
  RISK_FACTORS,
  returnParamsFor,
} from "../../../strategies/rueckflussrendite/calc/index.ts";
import { valuationCache } from "../../../strategies/rueckflussrendite/index.ts";
import {
  currentProposals,
  JUDGED_FACTORS,
  type JudgedFactor,
  judgeName,
  LEVELS_VERSION,
} from "../../../strategies/rueckflussrendite/judgement/factors.ts";
import {
  chosenJudgeName,
  judgeAvailable,
  judgeKeyName,
  RESEARCH_MAX_AGE_DAYS,
  reusableResearchDate,
} from "../../../strategies/rueckflussrendite/judgement/judge.ts";
import { researchAvailable, researchKeyName, researchModelLabel } from "../../../strategies/rueckflussrendite/judgement/research.ts";
import { situationSignals } from "../../../strategies/rueckflussrendite/judgement/situation.ts";
import { rankingHurdle } from "../../../strategies/rueckflussrendite/valuation/ranking.ts";
import { needsReview, REVIEW_MONTHS } from "../../../strategies/rueckflussrendite/valuation/review.ts";
import { computeValuation } from "../../../strategies/rueckflussrendite/valuation/run.ts";
import type { InputKey } from "../../../strategies/rueckflussrendite/valuation/valuation.ts";
import {
  doubtfulNumbers,
  growthInputBounds,
  growthRangeText,
  INPUT_KEYS,
  priceSensitivity,
  priceToEarnings,
  withSuggestions,
} from "../../../strategies/rueckflussrendite/valuation/valuation.ts";
import { refreshStockData, requestJudgement, saveInputs, saveManualPrice, setWatched } from "../../actions.ts";
import { nextToAssess } from "../../assessQueue.ts";
import { amount, isoDate, percent, SOURCE_LABEL } from "../../format.ts";
import { QuotaLine } from "../../judgeControls.tsx";
import { LinkPending } from "../../linkPending.tsx";
import { originLabel, safeOrigin, stockPath } from "../../origin.ts";
import { ReturnRange, scaleFor } from "../../parts.tsx";
import { PendingButton } from "../../pendingButton.tsx";
import { chosenStrategy, database, today, watchlistRanking } from "../../server.ts";
import { ownPortfolioName, session } from "../../session.ts";
import { stockpileNeighbours } from "../../vorrat/filter.ts";
import { periodOf, priceForReturn } from "../analysis.ts";
import { factorViews, riskDrivers } from "./assessment.ts";
import { guideFor } from "./guide.ts";
import { JudgementCards, RiskDrivers } from "./judgementCards.tsx";
import { LivePreview } from "./livePreview.tsx";
import { type Curve, DividendSection, marketData, NumbersSection, PriceSection } from "./sections.tsx";
import { busyWith, StockLive } from "./stockLive.tsx";
import { OtherStrategies, OWN_STOCK_PAGES, StrategyStockView, YahooSource } from "./strategyView.tsx";

export const dynamic = "force-dynamic";

const PRICE_STEPS = [-0.3, -0.2, -0.1, 0, 0.1, 0.2];

/** Reiter der Aktienseite; der Überblick ist der Normalfall und bleibt ohne Parameter. */
const TABS = [
  { key: "ueberblick", label: "Überblick" },
  { key: "bewertung", label: "Bewertung" },
  { key: "zahlen", label: "Zahlen" },
] as const;
type Tab = (typeof TABS)[number]["key"];
const tabOf = (raw: string | undefined): Tab => TABS.find((t) => t.key === raw)?.key ?? "ueberblick";

/** Was ein Faktor verlangt; 0 % heißt erfüllt. */
const REQUIREMENT: Record<RiskFactorId, string> = {
  earnings: "Gewinn und Umsatz weitgehend konstant, keine starken Einbrüche",
  financing: "Schulden im Verhältnis zur Ertragskraft tragbar, Zinsen gut gedeckt",
  size: "Bilanzsumme über 20 Mrd. Euro",
  age: "besteht seit über 20 Jahren",
  sector: "nicht subventioniert, nicht schnelllebig, von dir verstanden",
  country: "Sitz in Europa, Nordamerika oder Japan",
  moat: "mindestens durchschnittliche Wettbewerbsvorteile; Bonus bei starkem Burggraben",
  returnOnCapital: "Rendite auf das eingesetzte Kapital über 10 %",
  ebitMargin: "EBIT-Marge über 10 %",
  management: "keine Hinweise auf schlechtes oder unredliches Management; Bonus bei hervorragendem",
  forecast: "Prognosen des Unternehmens weitgehend zuverlässig",
  cashFlow: "erzielt freien Cashflow und schüttet verlässlich aus",
  dependencies: "nicht von einem Rohstoff, Lieferanten oder Kunden abhängig",
  currency: "berichtet in Euro, Dollar, Franken, Pfund oder Yen",
  situation: "keine Krise im Unternehmen",
};

type Series = { label: string; value: (year: FundamentalsYear) => number | null; asPercent?: boolean };
const perShare = (pick: (y: FundamentalsYear) => number | null) => (y: FundamentalsYear) => {
  const total = pick(y);
  return total === null || !y.shares ? null : total / y.shares;
};
const SERIES: Series[] = [
  { label: "Gewinn je Aktie", value: (y) => y.epsDiluted },
  { label: "Dividende je Aktie", value: (y) => y.dividendPerShare },
  { label: "Rückkäufe je Aktie", value: perShare((y) => y.repurchases) },
  { label: "Freier Cashflow je Aktie", value: perShare((y) => y.freeCashFlow) },
  { label: "Umsatz je Aktie", value: perShare((y) => y.revenue) },
  { label: "Eigenkapital je Aktie", value: perShare((y) => y.equity) },
  { label: "EBIT-Marge", value: (y) => (y.ebit === null || !y.revenue ? null : y.ebit / y.revenue), asPercent: true },
  { label: "Nettoschulden zum EBITDA", value: (y) => (y.netDebt === null || !y.ebitda || y.ebitda <= 0 ? null : y.netDebt / y.ebitda) },
  { label: "Aktien in Mio.", value: (y) => (y.shares === null ? null : y.shares / 1e6) },
];

/** Wert für ein Zahlenfeld: Punkt als Dezimalzeichen, höchstens zwei Nachkommastellen. */
const fieldNumber = (value: number | undefined, asPercent: boolean) =>
  value === undefined ? "" : String(Math.round((asPercent ? value * 100 : value) * 100) / 100);
const allowed = (id: RiskFactorId) => {
  const factor = RISK_FACTORS[id];
  return {
    min: -factor.bonus * 100,
    max: factor.maxDeduction * 100,
    text: `${factor.bonus > 0 ? `−${factor.bonus * 100}` : "0"} bis ${factor.maxDeduction * 100} %`,
  };
};

export default async function StockPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{
    fehler?: string;
    gespeichert?: string;
    lauf?: string;
    von?: string;
    ansicht?: string;
    zeitraum?: string;
    kurve?: string;
    strategie?: string;
  }>;
}) {
  const id = decodeURIComponent((await props.params).id);
  const query = await props.searchParams;
  const db = database();
  const stock = db.stock(id);
  if (!stock) notFound();
  const jobs = stockJobs(db, stock.id);
  const busy = busyWith(jobs);
  const years = db.fundamentals(stock.id).slice(-10);
  const currency = stock.reportingCurrency;
  const yearsTable = (
    <details className="card more-table">
      <summary>
        Zehn Geschäftsjahre als Tabelle <span className="meta">Beträge in {currency}</span>
      </summary>
      {years.length === 0 ? (
        <p className="empty">Keine Abschlüsse gespeichert.</p>
      ) : (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Kennzahl</th>
                {years.map((y) => (
                  <th className="num" key={y.fiscalYear}>
                    {y.fiscalYear}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SERIES.map((series) => (
                <tr key={series.label}>
                  <td>{series.label}</td>
                  {years.map((y) => {
                    const value = series.value(y);
                    return (
                      <td key={y.fiscalYear} className={`num${value !== null && value < 0 ? " negative" : ""}`}>
                        {series.asPercent ? percent(value) : amount(value)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
  // Jede Strategie ohne eigene Seite bekommt die gemeinsame Ansicht (Szenarien D); die Rückflussrendite die folgende.
  const strategy = await chosenStrategy(query.strategie);
  if (!OWN_STOCK_PAGES[strategy.id]) return <StrategyStockView stock={stock} strategy={strategy} query={query} numbersTable={yearsTable} />;

  const { user, admin, viewing } = await session();
  // Bewertungen sind gemeinsam; der Verwalter pflegt sie, jeder andere übersteuert sie mit eigenen Werten (Spezifikation 6).
  const { proposals, valuation: v, priceDate, review } = computeValuation(db, stock, today(), { user: user.id });
  const canEdit = !viewing;
  const personal = !admin;
  const ownInputs = new Map(db.inputOverrides(user.id, stock.id).map((input) => [input.key, input]));
  const sharedInputs = new Map(db.manualInputs(stock.id).map((input) => [input.key, input.value]));
  const watched = db.watchlistIds(strategy.id, user.id).has(stock.id);
  const doubtful = doubtfulNumbers(v, proposals);
  const history = db.valuationHistory(stock.id, 12);
  const d = proposals.details;
  const pe = priceToEarnings(v.price, d.earningsLevel);
  const hurdle = rankingHurdle(db);
  const excluded = v.riskFloor >= EXCLUSION_SCORE;
  const { payoutLevel, growth } = v.inputs;
  const von = safeOrigin(query.von);
  const self = stockPath(stock.id, von);
  const backLabel = originLabel(von, (portfolioId) => ownPortfolioName(db, portfolioId, user.id));
  // Wer aus einer sortierten Liste kommt (Watchlist, Datenvorrat), kann sie Titel für Titel durchgehen, ohne zurückzuspringen.
  const ranked = von === "/" ? (await watchlistRanking()).rows.map((row) => row.stock) : [];
  const position = ranked.findIndex((entry) => entry.id === stock.id);
  const { previous, following } =
    von === "/"
      ? { previous: position > 0 ? ranked[position - 1] : undefined, following: position >= 0 ? ranked[position + 1] : undefined }
      : stockpileNeighbours(db, von, stock.id, user.id);
  const listName = von === "/" ? "in der Watchlist" : "im Datenvorrat";
  // Wer offene Bewertungen abarbeitet, springt nach dem Speichern gleich zur nächsten (Szenario B2 der Aktienseite).
  const work = await watchlistRanking();
  const isOpen = [...work.incomplete, ...work.toReview].some((row) => row.stock.id === stock.id);
  const nextOpen = isOpen ? nextToAssess(work, stock.id) : undefined;
  const savedBefore = query.gespeichert && query.gespeichert !== "1" ? db.stock(query.gespeichert) : undefined;
  const origin = <input type="hidden" name="von" value={von} />;
  const tab = tabOf(query.ansicht);
  const period = periodOf(query.zeitraum);
  const curve: Curve = query.kurve === "vergleich" ? "vergleich" : "kurs";
  /** Diese Seite mit Reiter, Zeitraum und Kurve; Standardwerte bleiben aus der Adresse. */
  const link = (extra: Record<string, string>) => {
    const state: Record<string, string> = { ansicht: tab, zeitraum: period.key, kurve: curve, ...extra };
    const params: Record<string, string> = {};
    if (state.ansicht !== "ueberblick") params.ansicht = state.ansicht!;
    if (state.zeitraum !== periodOf(undefined).key) params.zeitraum = state.zeitraum!;
    if (state.kurve !== "kurs") params.kurve = state.kurve!;
    return stockPath(stock.id, von, params);
  };
  const judgement = db.judgement(stock.id);
  // Woher jeder Wert von Hand stammt (Opus, Haiku, Gemini, Jev, Mensch), an der Notiz erkannt; nur Eingaben, die die Rechnung kennt.
  const manualSources = new Map(
    db
      .manualInputs(stock.id)
      .filter((input) => (INPUT_KEYS as readonly string[]).includes(input.key))
      .map((input) => [input.key, { source: sourceOfNote(input.note), note: input.note, date: input.updatedAt.slice(0, 10) }]),
  );
  const sourceSummary = (["opus", "haiku", "gemini", "jev", "hand"] as const)
    .map((source) => {
      const entries = [...manualSources.values()].filter((entry) => entry.source === source);
      const dates = entries.map((entry) => entry.date).sort();
      return { source, count: entries.length, date: dates.at(-1) ?? null };
    })
    .filter((entry) => entry.count > 0);
  // Eine Einstufung nach älteren Stufen bleibt mit Recherche und Quellen sichtbar, schlägt aber nichts mehr vor.
  const outdated = judgement !== null && judgement.levelsVersion !== LEVELS_VERSION;
  const jevProposals = currentProposals(judgement);
  const jevFor = (key: InputKey) => jevProposals[key.replace(/^risk\./, "")];
  const canResearch = researchAvailable();
  // Wer die gespeicherten Vorschläge gemacht hat; ohne Einstufung, wer sie heute machen würde.
  const judge = judgement ? judgeName(judgement.judgeModel) : chosenJudgeName();
  const canJudge = judgeAvailable();
  const secFilings = judgement?.sources.filter((source) => source.kind === "sec") ?? [];
  const reusableResearch = reusableResearchDate(judgement, today());
  const researchDate = judgement?.research ? (judgement.researchedAt ?? judgement.createdAt.slice(0, 10)) : null;
  const webSources = judgement?.sources.filter((source) => source.kind !== "sec") ?? [];
  // Das 52-Wochen-Hoch von EODHD steht in der Börseneinheit (z. B. Pence), der gespeicherte Kurs ist schon umgerechnet.
  const latestClose = db.latestPrice(stock.id)?.close ?? null;
  const signals = situationSignals({
    snapshot: storedSnapshot(db, stock.id),
    price: latestClose === null ? null : latestClose * stock.priceDivisor,
    isFinancial: stock.isFinancial,
  });

  // Urteil: Faktoren ohne Vorschlag aus Zahlen. Bei Finanzwerten gehören drei weitere dazu.
  const isJudgement = (factorId: RiskFactorId) =>
    RISK_FACTORS[factorId].manual || (stock.isFinancial && MANUAL_FOR_FINANCIALS.includes(factorId));
  const judged = RISK_FACTOR_IDS.filter(isJudgement);
  const computed = RISK_FACTOR_IDS.filter((factorId) => !isJudgement(factorId));
  const openJudgements = judged.filter((factorId) => v.inputs[`risk.${factorId}`] === undefined).length;
  // Offene Faktoren mit Ersatzabzug (Finanzwerte: 2, 8, 9) zählen schon im Risikowert; nur die übrigen machen ihn zur Untergrenze.
  const openWithoutStandIn = judged.filter(
    (factorId) => v.inputs[`risk.${factorId}`] === undefined && v.standIns[`risk.${factorId}`] === undefined,
  ).length;
  const standInSum = Object.values(v.standIns).reduce((sum, value) => sum + value, 0);
  const standInFactors = RISK_FACTOR_IDS.filter((factorId) => v.standIns[`risk.${factorId}`] !== undefined).map(
    (factorId) => RISK_FACTORS[factorId].label,
  );
  const openWithJev = judged.filter((factorId) => v.inputs[`risk.${factorId}`] === undefined && jevFor(`risk.${factorId}`)).length;
  const computedSum = computed.reduce((sum, factorId) => sum + (v.inputs[`risk.${factorId}`] ?? 0), 0);
  const computedNeedsAttention = computed.some(
    (factorId) => v.inputs[`risk.${factorId}`] === undefined || v.manual.includes(`risk.${factorId}`),
  );
  // Grenzen des Wachstums gelten in Euro-Kaufkraft und sind um den Inflationsabstand der Berichtswährung verschoben.
  const growthLimits = growthInputBounds(v.inflationGap);
  const terminalGrowthLimit = returnParamsFor(v.inflationGap).maxTerminalGrowth;
  const cautious = v.returns?.cautious ?? null;
  const base = v.returns?.base ?? null;
  // Vorschau beim Tippen: was Speichern ergäbe. Anfangs sind das die vorausgefüllten Vorschläge des Einstufers.
  const summary = (valuation: typeof v) => ({
    base: valuation.returns?.base ?? null,
    riskScore: valuation.riskScore,
    missing: valuation.missing.length,
  });
  const withJev = withSuggestions(v, Object.fromEntries(judged.map((factorId) => [`risk.${factorId}`, jevFor(`risk.${factorId}`)?.value])));
  const preview = {
    formId: "urteil",
    formHref: `${link({ ansicht: "bewertung" })}#urteil`,
    proposals: proposals.values,
    price: v.price,
    inflationGap: v.inflationGap,
    earningsLevel: d.earningsLevel,
    payoutEarningsLevel: d.payoutEarningsLevel ?? null,
    standIns: proposals.standIns,
    saved: summary(v),
    initial: summary(withJev ?? v),
  };

  const market = marketData(db, stock, today());
  // Kurs, bei dem die innere Rendite die Hürde erreicht; in der Rechnung in Berichtswährung, im Diagramm in der der Notiz.
  const hurdlePrice =
    v.price === null || excluded
      ? null
      : priceForReturn((p) => priceSensitivity(v, [p / v.price! - 1])[0]?.innerReturn ?? null, v.price, hurdle);
  const reference = hurdlePrice === null || v.price === null || market.price === null ? null : hurdlePrice * (market.price / v.price);
  // In welchen Portfolios der Titel liegt oder liegen soll; die Bewertungen der Watchlist sind schon gerechnet.
  const cache = valuationCache((await watchlistRanking()).rows);
  const held = db
    .portfolios(user.id)
    .map((portfolio) => ({ portfolio, row: loadPortfolio(db, portfolio, today(), cache).view.rows.find((r) => r.id === stock.id) }))
    .filter(
      (h): h is { portfolio: (typeof h)["portfolio"]; row: NonNullable<(typeof h)["row"]> } =>
        h.row !== undefined && (h.row.shares > 0 || h.row.targetWeight > 0),
    );

  let finding: ReactNode;
  if (excluded)
    finding = `Ausgeschlossen: Der Risikowert liegt bei ${percent(v.riskFloor, 0)}, ab ${percent(EXCLUSION_SCORE, 0)} gilt ein Titel als Spekulation.`;
  else if (base === null) {
    // Die Rendite braucht Kurs, einen Rückfluss über 0 und Wachstum; die Urteile (Risiko) sind dafür nicht nötig.
    const reasons: { key: string; text: string; anchor?: string }[] = [];
    if (v.price === null) reasons.push({ key: "price", text: "kein Kurs" });
    if (v.inputs.payoutLevel === undefined) {
      reasons.push({ key: "payout", text: "Rückflussniveau je Aktie fehlt", anchor: "#payoutLevel" });
    } else if (v.inputs.payoutLevel <= 0) {
      reasons.push({
        key: "payout",
        text: "Rückflussniveau je Aktie ist 0",
        anchor: "#payoutLevel",
      });
    }
    if (v.inputs.growth === undefined) reasons.push({ key: "growth", text: "Wachstum zu Beginn fehlt", anchor: "#growth" });
    finding = (
      <>
        Keine Rendite rechenbar:{" "}
        {reasons.map((reason, index) => (
          <Fragment key={reason.key}>
            {index > 0 && "; "}
            {reason.anchor ? <Link href={link({ ansicht: "bewertung" }) + reason.anchor}>{reason.text}</Link> : reason.text}
          </Fragment>
        ))}
        {reasons.length === 0 && "Eingaben ohne Lösung"}
      </>
    );
  } else if (!v.complete) {
    finding = `Vorläufig ${percent(base)}. ${v.missing.length === 1 ? "Eine Eingabe fehlt" : `${v.missing.length} Eingaben fehlen`}, bevor der Titel Kandidat fürs Portfolio werden kann.`;
  } else if (base >= hurdle)
    finding = `Kandidat mit ${percent(base)} innerer Rendite (vorsichtig ${percent(cautious)}). Ob er ins Portfolio kommt, entscheidet sein Rang.`;
  else finding = `Bringt mit ${percent(base)} weniger als die Anleihe (${percent(hurdle)}).`;

  const numberRow = (
    key: InputKey,
    label: string,
    hint: string,
    opts: { min: number; max: number; step: number; unit: string; asPercent: boolean; range: string },
  ) => {
    const show = opts.asPercent ? percent : amount;
    const isManual = v.manual.includes(key);
    const isOpen = v.inputs[key] === undefined;
    // Pflicht: ohne diesen Wert gibt es keine innere Rendite (Rückfluss über 0, Wachstum). Urteile sind keine Pflicht dafür.
    const required =
      base === null && ((key === "payoutLevel" && (isOpen || (v.inputs.payoutLevel ?? 0) <= 0)) || (key === "growth" && isOpen));
    // Vorschläge des Einstufers gibt es nur für Urteilsfaktoren; sie füllen das leere Feld vor, gelten aber erst nach dem Speichern.
    // Die Begründung (nur von Gemini) bleibt sichtbar, auch wenn der Wert schon gesetzt ist.
    const reason = jevFor(key)?.reason;
    // Der Vorschlag bleibt in seiner Spalte sichtbar, auch wenn ein Wert gesetzt ist (Szenario C6); vorausgefüllt wird nur ein offenes Feld.
    const jev = jevFor(key);
    const prefill = isManual ? fieldNumber(v.inputs[key], opts.asPercent) : isOpen && jev ? fieldNumber(jev.value, true) : "";
    const guide = guideFor(key, !key.startsWith("risk.") || isJudgement(key.slice("risk.".length) as RiskFactorId));
    const state = required ? "required" : isOpen ? "open" : isManual ? "manual" : "";
    return (
      <Fragment key={key}>
        <tr className={guide ? `${state} has-guide` : state}>
          <td>
            <label htmlFor={key} className="factor">
              {label}
            </label>
            <span className="hint">{hint}</span>
            {reason && (
              <span className="hint proposal-reason">
                <strong>{judge}:</strong> {reason}
              </span>
            )}
          </td>
          <td className="num wide-only">{opts.range}</td>
          <td className="num wide-only">
            {jev ? (
              <>
                {show(jev.value)}
                <small className={jev.confidence < 0.5 ? "unsure" : ""} title={`Vorschlag von ${judge} und wie sicher ${judge} sich ist`}>
                  {judge} · {percent(jev.confidence, 0)}
                </small>
              </>
            ) : proposals.values[key] === undefined ? (
              <span
                className="meta"
                title={isOpen && v.standIns[key] !== undefined ? "Ersatzabzug in der vorläufigen Rechnung, bis du urteilst" : undefined}
              >
                {isOpen && v.standIns[key] !== undefined ? `keiner, Ersatz ${percent(v.standIns[key], 1)}` : "keiner"}
              </span>
            ) : (
              show(proposals.values[key])
            )}
          </td>
          <td className="num">
            <span className="field">
              <input
                id={key}
                name={key}
                type="number"
                inputMode="decimal"
                min={opts.min}
                max={opts.max}
                step={opts.step}
                autoComplete="off"
                defaultValue={prefill}
                placeholder={isOpen ? "offen" : "Vorschlag"}
              />
              <span className="unit">{opts.unit}</span>
            </span>
          </td>
          <td className="num">
            {isOpen ? (
              <span className={`tag ${required ? "bad" : "warn"}`}>{required ? "Pflicht" : "offen"}</span>
            ) : (
              <>
                <strong>{show(v.inputs[key])}</strong>
                {required && <span className="tag bad">über 0 nötig</span>}
                {ownInputs.has(key) ? (
                  <>
                    <small className="own" title={ownInputs.get(key)?.note || undefined}>
                      eigener Wert
                    </small>
                    <small>gemeinsam {sharedInputs.has(key) ? show(sharedInputs.get(key)) : "Vorschlag"}</small>
                    {canEdit && (
                      <button type="submit" className="link" name="zuruecksetzen" value={key}>
                        zurücksetzen
                      </button>
                    )}
                  </>
                ) : isManual ? (
                  <small
                    title={`${manualSources.get(key)?.note || "von Hand gesetzt"}${manualSources.get(key) ? `, gespeichert am ${isoDate(manualSources.get(key)?.date ?? null)}` : ""}`}
                  >
                    {SOURCE_LABEL[manualSources.get(key)?.source ?? "hand"]}
                  </small>
                ) : (
                  <small>Zahlen</small>
                )}
              </>
            )}
          </td>
        </tr>
        {guide && (
          <tr className={`${state} guide-row`}>
            <td colSpan={5}>
              <details className="guide">
                <summary>Wo nachsehen?</summary>
                <ul>
                  {guide.sources.map((source) => (
                    <li key={source}>{source}</li>
                  ))}
                </ul>
                {guide.levels && (
                  <dl>
                    {guide.levels.map((level) => (
                      <div key={level.value}>
                        <dt>{percent(level.value, 0)}</dt>
                        <dd>{level.text}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </details>
            </td>
          </tr>
        )}
      </Fragment>
    );
  };
  const riskRow = (factorId: RiskFactorId) => {
    const range = allowed(factorId);
    return numberRow(`risk.${factorId}`, RISK_FACTORS[factorId].label, REQUIREMENT[factorId], {
      min: range.min,
      max: range.max,
      step: 0.5,
      unit: "%",
      asPercent: true,
      range: range.text,
    });
  };
  // „Dein Urteil“ als Karten je Faktor (Szenarien C1–C8, Vorgabe 20.12.2026).
  const inputHistory = db.manualInputHistory(stock.id);
  const judgedWithProposal = judged.filter((factorId): factorId is JudgedFactor =>
    (JUDGED_FACTORS as readonly string[]).includes(factorId),
  );
  const views = factorViews({
    factors: judgedWithProposal,
    values: Object.fromEntries(judgedWithProposal.map((factorId) => [factorId, v.inputs[`risk.${factorId}`]])),
    sources: Object.fromEntries(
      judgedWithProposal.flatMap((factorId) => {
        const own = ownInputs.get(`risk.${factorId}`);
        if (own) {
          const shared = sharedInputs.get(`risk.${factorId}`);
          const note = `Eigener Wert; gemeinsam ${shared === undefined ? "offen" : percent(shared, 1)}${own.note ? `. ${own.note}` : ""}`;
          return [[factorId, { origin: "eigener Wert", note, date: own.updatedAt.slice(0, 10) }]];
        }
        const source = manualSources.get(`risk.${factorId}`);
        return source ? [[factorId, { origin: SOURCE_LABEL[source.source], note: source.note, date: source.date }]] : [];
      }),
    ),
    proposals: jevProposals,
    levels: Object.fromEntries(
      judgedWithProposal.map((factorId) => [factorId, guideFor(`risk.${factorId}`, true)?.levels ?? []]),
    ) as Record<JudgedFactor, { value: number; text: string }[]>,
    research: judgement?.research ?? null,
    history: Object.fromEntries(
      judgedWithProposal.map((factorId) => [
        factorId,
        inputHistory
          .filter((entry) => entry.key === `risk.${factorId}`)
          .map((entry) => ({
            value: entry.value,
            origin: SOURCE_LABEL[sourceOfNote(entry.note)],
            note: entry.note,
            date: entry.setAt.slice(0, 10),
          })),
      ]),
    ),
  });
  const factorMeta = Object.fromEntries(
    judgedWithProposal.map((factorId) => [
      factorId,
      { label: RISK_FACTORS[factorId].label, requirement: REQUIREMENT[factorId], range: allowed(factorId) },
    ]),
  );
  const drivers = riskDrivers(
    RISK_FACTOR_IDS,
    Object.fromEntries(RISK_FACTOR_IDS.map((factorId) => [factorId, v.inputs[`risk.${factorId}`]])),
    Object.fromEntries(RISK_FACTOR_IDS.map((factorId) => [factorId, v.standIns[`risk.${factorId}`]])),
  ).map((driver) => ({
    ...driver,
    label: RISK_FACTORS[driver.id].label,
    anchor: (judgedWithProposal as string[]).includes(driver.id) ? `#faktor-${driver.id}` : null,
  }));
  const situationNotice =
    signals.length > 0 ? (
      <>
        <strong>Lage selbst prüfen.</strong> {signals.map((signal) => signal.text).join(" ")} Lies die jüngsten Meldungen, bevor du die
        aktuelle Situation einschätzt
        {judgement ? `; ${judge} sieht Nachrichten nur, soweit sie in den Unterlagen stehen` : ""}.
      </>
    ) : null;

  const head = (
    <thead>
      <tr>
        <th>Eingabe</th>
        <th className="num wide-only">Erlaubt</th>
        <th className="num wide-only">Vorschlag</th>
        <th className="num">Dein Wert</th>
        <th className="num">Es gilt</th>
      </tr>
    </thead>
  );

  // Am Telefon klebt die Speicherleiste unten über der Tab-Leiste, am Desktop oben unter der Kopfleiste: Dort schwebt die
  // Tab-Leiste schmal in der Mitte, und zwischen ihr und einer unteren Leiste schaute die Tabelle durch (Vorgabe 20.12.2026).
  const saveBar = (place: "top" | "bottom") => (
    <div className={`savebar savebar-${place}`}>
      {nextOpen ? (
        <>
          <button type="submit" name="weiter" value={nextOpen.stock.id}>
            Speichern, weiter zu {nextOpen.stock.name}
          </button>
          <button type="submit" className="quiet">
            Nur speichern
          </button>
        </>
      ) : (
        <button type="submit">{personal ? "Eigene Werte speichern" : "Bewertung speichern"}</button>
      )}
      <span className="meta">
        {openWithJev > 0
          ? `Speichern übernimmt ${openWithJev === 1 ? `den vorausgefüllten Vorschlag von ${judge}` : `${openWithJev} vorausgefüllte Vorschläge von ${judge}`}.`
          : openJudgements > 0
            ? `${openJudgements === 1 ? "Ein Urteil fehlt" : `${openJudgements} Urteile fehlen`} noch.`
            : "Leere Felder übernehmen den Vorschlag."}
        <LivePreview {...preview} variant="savebar" />
      </span>
    </div>
  );

  return (
    <>
      <div className="crumbs">
        <Link className="crumb" href={von}>
          ← {backLabel}
        </Link>
        {(previous || following) && (
          <span className="steps">
            {previous && (
              <Link
                className="crumb"
                href={stockPath(previous.id, von, tab === "ueberblick" ? {} : { ansicht: tab })}
                title={previous.name}
              >
                ← Vorheriger<span className="wide-only"> {listName}</span>
              </Link>
            )}
            {following && (
              <Link
                className="crumb"
                href={stockPath(following.id, von, tab === "ueberblick" ? {} : { ansicht: tab })}
                title={following.name}
              >
                Nächster<span className="wide-only"> {listName}</span> →
              </Link>
            )}
          </span>
        )}
      </div>
      <div className="title-row">
        <div>
          <h1>{stock.name}</h1>
          <p className="finding">{finding}</p>
          <p className="meta">
            {stock.id} · {stock.sector} · {stock.region} · berichtet in {currency}
            {stock.isFinancial ? " · Finanzwert" : ""}
            {watched ? "" : ` · nicht auf der Watchlist der ${strategy.name}`}
          </p>
          <OtherStrategies stockId={stock.id} shown={strategy.id} von={von} />
        </div>
        <div className="title-actions">
          {canEdit && isOpen && tab !== "bewertung" && (
            <Link className="button" href={`${link({ ansicht: "bewertung" })}#urteil`}>
              {review.assessedOn && v.complete ? "Bewertung prüfen" : "Jetzt bewerten"}
            </Link>
          )}
          {canEdit && admin && (
            <form action={refreshStockData.bind(null, stock.id)}>
              {origin}
              {busy.refreshing ? (
                <button type="button" className="quiet" disabled aria-busy="true">
                  Wird aktualisiert …
                </button>
              ) : (
                <PendingButton className="quiet" label="Daten aktualisieren" pendingLabel="Wird eingestellt …" />
              )}
            </form>
          )}
          {!viewing && (
            <form action={setWatched.bind(null, strategy.id, stock.id, !watched, self)}>
              <button className={watched ? "quiet" : ""} type="submit">
                {watched ? "Von der Watchlist nehmen" : "Auf die Watchlist"}
              </button>
            </form>
          )}
        </div>
      </div>

      {query.fehler && <div className="notice error">Nicht gespeichert: {query.fehler}</div>}
      <YahooSource stock={stock} von={von} editable={canEdit && admin} />
      {query.gespeichert && (
        <div className="notice ok" role="status">
          {savedBefore ? (
            <>
              <Link href={stockPath(savedBefore.id, von, { ansicht: "bewertung" }, "#urteil")}>{savedBefore.name}</Link> gespeichert. Weiter
              mit {stock.name}.
            </>
          ) : (
            "Gespeichert."
          )}
        </div>
      )}
      {doubtful && (
        <div className="notice error">
          <strong>Zahlen passen nicht zum Kurs.</strong> {doubtful} Meist bezieht sich ein Hinterlegungsschein auf eine andere Stückelung
          oder Währung. Die Rendite ist so nicht verwertbar; setze das Rückflussniveau von Hand passend zum Kurs.
        </div>
      )}
      {v.complete && needsReview(review) && (
        <div className="notice">
          <strong>Prüfung der Bewertung fällig.</strong>{" "}
          {review.overdue && `Sie ist vom ${isoDate(review.assessedOn)} und damit älter als ${REVIEW_MONTHS} Monate. `}
          {review.changes.length > 0 &&
            `Seit dem ${isoDate(review.assessedOn)} haben sich die Vorschläge aus den Zahlen verschoben: ${review.changes.join("; ")}. `}
          {review.priceDrop !== null &&
            `Der Kurs ist seit dem ${isoDate(review.assessedOn)} um ${Math.round(review.priceDrop * 100)} % gefallen; das ist kein Verkaufssignal, aber ein Anlass, die Annahmen zu hinterfragen. `}
          {review.estimateShift !== null &&
            `Die Analysten haben ihre Gewinnschätzung in den letzten ${review.estimateShift.days} Tagen um ${Math.round(Math.abs(review.estimateShift.shift) * 100)} % ${review.estimateShift.shift < 0 ? "gesenkt" : "angehoben"}; in die Rendite geht das nicht ein, es ist ein Anlass, Niveau und Wachstum anzusehen. `}
          {review.changes.length > 0 &&
            review.calcChanged &&
            "Die Rechnung hat sich seither geändert; ein Teil der Verschiebung kann daher kommen statt aus neuen Zahlen. "}
          Sieh dir Rückfluss, Wachstum und dein Urteil noch einmal an. Speichern bestätigt die Bewertung mit dem heutigen Datum.
        </div>
      )}
      <StockLive jobs={jobs} bewertung={`${link({ ansicht: "bewertung" })}#urteil`} />

      {held.length > 0 && (
        <p className="held">
          {held.map((h) => (
            <span key={h.portfolio.id}>
              <Link href={`/portfolio/${h.portfolio.id}`}>{h.portfolio.name}</Link>:{" "}
              {h.row.shares > 0 ? `${amount(h.row.shares, 0)} St. · Ist ${percent(h.row.heldWeight, 1)}` : "nicht gehalten"}
              {` · Ziel ${percent(h.row.targetWeight, 1)}`}
              {h.row.action ? ` · ${h.row.action}` : ""}
            </span>
          ))}
        </p>
      )}

      <dl className="card figures stock-figures">
        <div className="figure">
          <dt>Innere Rendite{v.complete ? "" : ", vorläufig"}</dt>
          <dd className={base !== null && base >= hurdle ? "lead" : ""}>{percent(base)}</dd>
          <span className="sub">
            {v.returns
              ? `${percent(cautious)} bis ${percent(v.returns.optimistic)}, Anleiherendite ${percent(hurdle)}`
              : "nicht berechenbar"}
          </span>
          <LivePreview {...preview} variant="figure" />
          {v.returns && (
            <ReturnRange
              cautious={cautious}
              base={base}
              optimistic={v.returns.optimistic}
              hurdle={hurdle}
              scaleMax={scaleFor([v.returns.optimistic], hurdle)}
            />
          )}
          {tab === "bewertung" && v.payoutRatio && (
            <span className="sub">
              Ausschüttungsquote steigt in der Rechnung von {percent(v.payoutRatio.now, 0)} auf {percent(v.payoutRatio.terminal, 0)}, wenn
              das Wachstum abflacht
              {v.payoutRatio.uncappedPayout !== null &&
                `. Die Quote bezieht sich auf das Ausschüttungsniveau ${amount(v.payoutRatio.uncappedPayout)} (Dividende plus Netto-Rückkäufe) gegen das Gewinnniveau ${amount(d.earningsLevel)}; das durch den Rückflussdeckel begrenzte Rückflussniveau ${amount(v.inputs.payoutLevel)} wächst im selben Verhältnis mit`}
            </span>
          )}
          {Math.abs(v.inflationGap) >= 0.005 && v.localReturn !== null && (
            <span className="sub">
              in {currency} {percent(v.localReturn)}, Inflationsabstand zum Euro {percent(v.inflationGap)}; die Wachstumsgrenzen sind um
              diesen Abstand verschoben
            </span>
          )}
        </div>
        <div className="figure">
          <dt>Kurs</dt>
          <dd className={v.price === null ? "muted-value" : ""}>{amount(v.price)}</dd>
          <span className="sub">
            {v.price === null ? "kein Kurs oder kein Wechselkurs" : `${currency}, ${isoDate(priceDate)}`}
            {pe !== null && `; KGV ${amount(pe, 1)} (Kurs zu Gewinnniveau)`}
          </span>
        </div>
        <div className="figure">
          <dt>Risikowert{openWithoutStandIn > 0 ? ", Untergrenze" : ""}</dt>
          <dd>{percent(v.riskScore, 0)}</dd>
          <span className="sub">
            {v.riskClass}, Ausfall {percent(v.defaultProbability)} pro Jahr
            {standInSum > 0 ? `; darin ${percent(standInSum, 1)} Ersatzabzug für ${standInFactors.join(", ")}, bis du sie beurteilst` : ""}
          </span>
        </div>
        <div className="figure">
          <dt>Positionslimit</dt>
          <dd className={excluded ? "muted-value" : ""}>
            {excluded ? "–" : percent(positionLimit(PROFILE_FOCUSED.baseLimit, v.riskScore))}
          </dd>
          <span className="sub">
            {excluded ? "ausgeschlossen" : `fokussiert; global ${percent(positionLimit(PROFILE_GLOBAL.baseLimit, v.riskScore))}`}
          </span>
        </div>
      </dl>

      <nav className="tabs" aria-label="Ansicht">
        {TABS.map((t) => (
          <Link key={t.key} href={link({ ansicht: t.key })} aria-current={t.key === tab ? "page" : undefined}>
            {t.label}
            {t.key === "bewertung" && v.missing.length > 0 ? ` (${v.missing.length} offen)` : ""}
            <LinkPending />
          </Link>
        ))}
      </nav>

      {tab === "ueberblick" && (
        <>
          <PriceSection
            stock={stock}
            market={market}
            period={period}
            curve={curve}
            link={link}
            reference={
              reference === null
                ? null
                : {
                    value: reference,
                    label: `Rendite ${percent(hurdle)} (Hürde) bei`,
                    note: "Grün: der Kurs, bei dem die innere Rendite genau die Hürde der Rangliste erreicht; darunter liegt sie höher.",
                  }
            }
          />
          <div className="halves">
            <DividendSection stock={stock} market={market} />
            {v.price !== null && payoutLevel !== undefined && growth !== undefined && (
              <section className="card">
                <div className="card-head">
                  <h2>Rendite bei anderen Kursen</h2>
                </div>
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th className="num">Kurs in {currency}</th>
                        <th className="num">Abstand</th>
                        <th className="num">Innere Rendite</th>
                      </tr>
                    </thead>
                    <tbody>
                      {priceSensitivity(v, PRICE_STEPS).map(({ step, price, innerReturn: value }) => (
                        <tr key={step}>
                          <td className="num">{amount(price)}</td>
                          <td className="num">{step === 0 ? "heute" : `${step > 0 ? "+" : ""}${percent(step, 0)}`}</td>
                          <td className="num">
                            <strong>{percent(value)}</strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
          <section className="card" style={{ marginTop: "var(--gap)" }}>
            <div className="card-head">
              <h2>Bewertung</h2>
              <Link className="crumb" href={link({ ansicht: "bewertung" })}>
                Eingaben und Herleitung →
              </Link>
            </div>
            <div className="card-body">
              <p>
                {v.missing.length === 0 ? "Alle Eingaben gesetzt" : `${v.missing.length} Eingaben offen`}
                {review.assessedOn ? `, zuletzt gespeichert am ${isoDate(review.assessedOn)}` : ", noch nicht gespeichert"}. Rückfluss{" "}
                {amount(payoutLevel)} {currency} je Aktie, Wachstum zu Beginn {percent(growth ?? null)}, Risikowert{" "}
                {percent(v.riskScore, 0)}.
              </p>
              {proposals.notes.length > 0 && (
                <ul className="notes" style={{ marginTop: 8 }}>
                  {proposals.notes.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </>
      )}

      {tab === "bewertung" && (
        <>
          {!canEdit && (
            <p className="notice">Bewertungen gelten für alle Nutzer und pflegt der Verwalter; hier stehen sie zum Nachlesen.</p>
          )}
          {canEdit && personal && (
            <p className="notice">
              Die Bewertung ist gemeinsam und wird vom Verwalter gepflegt. Was du hier änderst, gilt nur für dich, in deiner Watchlist und
              deinen Portfolios; eigene Werte sind markiert und lassen sich auf den gemeinsamen zurücksetzen.
            </p>
          )}
          <div className="columns">
            <form className="card" id="urteil" action={saveInputs.bind(null, stock.id)}>
              {origin}
              <fieldset className="plain" disabled={!canEdit}>
                <div className="card-head">
                  <h2>Bewertung</h2>
                  <span className="meta">
                    {v.missing.length === 0 ? "alle Eingaben gesetzt" : `${v.missing.length} offen`}
                    {review.assessedOn ? `, zuletzt gespeichert am ${isoDate(review.assessedOn)}` : ""}
                  </span>
                </div>

                {canEdit && saveBar("top")}

                <p className="section-label">Dein Urteil</p>
                <span className="hint">
                  Diese Faktoren lassen sich nicht aus Zahlen ablesen. 0 heißt: Anforderung erfüllt. Je schlechter, desto höher der Abzug;
                  ein Bonus ist negativ.
                  {openWithJev > 0 &&
                    ` Felder mit Vorschlag von ${judge} sind vorausgefüllt und gelten erst, wenn du speicherst. Ob du die Branche verstehst, kann ${judge} nicht beurteilen.`}
                </span>
                {situationNotice && !judgedWithProposal.includes("situation") && (
                  <div className="notice" style={{ marginTop: 12 }}>
                    {situationNotice}
                  </div>
                )}
                <JudgementCards
                  views={views}
                  meta={factorMeta}
                  judge={judge}
                  judgedOn={judgement ? judgement.createdAt.slice(0, 10) : null}
                  notices={situationNotice ? { situation: situationNotice } : {}}
                  extraRows={
                    judged.length > judgedWithProposal.length && (
                      <div className="scroll">
                        <table className="fits">
                          {head}
                          <tbody>{judged.filter((factorId) => !(judgedWithProposal as string[]).includes(factorId)).map(riskRow)}</tbody>
                        </table>
                      </div>
                    )
                  }
                />

                <p className="section-label">Rückfluss und Wachstum</p>
                <span className="hint">
                  Ein leeres Feld übernimmt den Vorschlag aus den Zahlen der letzten {d.fiscalYears.length || 10} Jahre.
                </span>
                <div className="scroll">
                  <table className="fits">
                    {head}
                    <tbody>
                      {numberRow(
                        "payoutLevel",
                        "Rückflussniveau je Aktie",
                        "Dividende plus Netto-Rückkäufe, wie du sie fürs kommende Jahr erwartest, höchstens der Rückflussdeckel",
                        {
                          min: 0,
                          max: 1e9,
                          step: 0.01,
                          unit: "",
                          asPercent: false,
                          range: currency,
                        },
                      )}
                      {numberRow(
                        "growth",
                        "Wachstum zu Beginn",
                        `schmilzt über 15 Jahre auf höchstens ${percent(terminalGrowthLimit, v.inflationGap === 0 ? 0 : 1)} ab`,
                        {
                          min: growthLimits.min,
                          max: growthLimits.max,
                          step: 0.1,
                          unit: "%",
                          asPercent: true,
                          range: growthRangeText(v.inflationGap),
                        },
                      )}
                    </tbody>
                  </table>
                </div>

                <details className="more" open={computedNeedsAttention}>
                  <summary>
                    Risikofaktoren aus Zahlen: zusammen {percent(computedSum, 0)}
                    {computed.some((factorId) => v.inputs[`risk.${factorId}`] === undefined) ? ", einer ohne Vorschlag" : ""}
                  </summary>
                  <div className="scroll">
                    <table className="fits">
                      {head}
                      <tbody>{computed.map(riskRow)}</tbody>
                    </table>
                  </div>
                </details>

                {canEdit && saveBar("bottom")}
              </fieldset>
            </form>

            <div className="stack">
              <RiskDrivers drivers={drivers} total={v.riskScore} />
              {ownInputs.size > 0 && (
                <section className="card">
                  <div className="card-head">
                    <h2>Deine eigenen Werte</h2>
                    <span className="meta">{ownInputs.size === 1 ? "1 Wert" : `${ownInputs.size} Werte`}</span>
                  </div>
                  <div className="card-body">
                    <ul className="notes">
                      {[...ownInputs.values()].map((input) => {
                        const asPercent = input.key !== "payoutLevel";
                        const show = (value: number | undefined) =>
                          value === undefined ? "Vorschlag" : asPercent ? percent(value, 1) : amount(value);
                        const label = input.key.startsWith("risk.")
                          ? RISK_FACTORS[input.key.slice("risk.".length) as RiskFactorId].label
                          : input.key === "payoutLevel"
                            ? "Rückflussniveau je Aktie"
                            : "Wachstum zu Beginn";
                        return (
                          <li key={input.key}>
                            {label}: <strong>{show(input.value)}</strong> statt gemeinsam {show(sharedInputs.get(input.key))}{" "}
                            {canEdit && (
                              <button type="submit" form="urteil" className="link" name="zuruecksetzen" value={input.key}>
                                zurücksetzen
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                    {canEdit && ownInputs.size > 1 && (
                      <button type="submit" form="urteil" className="quiet" name="zuruecksetzen" value="*" style={{ marginTop: 8 }}>
                        Alle auf die gemeinsamen zurücksetzen
                      </button>
                    )}
                  </div>
                </section>
              )}
              <section className="card">
                <div className="card-head">
                  <h2>Wer bewertet hat</h2>
                  {review.assessedOn && <span className="meta">{isoDate(review.assessedOn)}</span>}
                </div>
                <div className="card-body">
                  {sourceSummary.length === 0 ? (
                    <p className="meta">Noch keine Werte von Hand; es gelten die Vorschläge aus den Zahlen.</p>
                  ) : (
                    <ul className="notes">
                      {sourceSummary.map((entry) => (
                        <li key={entry.source}>
                          <span className={`tag ${entry.source === "opus" ? "ok" : ""}`}>{SOURCE_LABEL[entry.source]}</span>{" "}
                          {entry.count === 1 ? "1 Wert" : `${entry.count} Werte`}
                          {entry.date ? `, zuletzt am ${isoDate(entry.date)}` : ""}
                          {entry.source === "haiku" && <span className="meta"> · Vorfilter, Opus hat noch nicht bewertet</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="meta" style={{ marginTop: 8 }}>
                    Woher jeder einzelne Wert kommt, steht in der Spalte „Es gilt“ unter dem Wert.
                  </p>
                </div>
              </section>

              <section className="card">
                <div className="card-head">
                  <h2>Vorschläge von {judge}</h2>
                  {judgement && <span className="meta">{isoDate(judgement.createdAt.slice(0, 10))}</span>}
                </div>
                <div className="card-body">
                  <p className="meta">
                    {judgement
                      ? judgement.research
                        ? `Eingestuft von ${judgement.judgeModel} nach einer Recherche im Netz vom ${isoDate(researchDate)} (${judgement.researchModel}, ${webSources.length} Quellen)${secFilings.length > 0 ? ` und ${secFilings.length} Mitteilungen an die SEC` : ""}.`
                        : `Eingestuft von ${judgement.judgeModel} aus den gespeicherten Daten${secFilings.length > 0 ? ` und ${secFilings.length} Mitteilungen an die SEC` : ""}, ohne Recherche im Netz.`
                      : `${judge} stuft die sechs Urteilsfaktoren ein${judge === "Gemini" ? " und begründet jeden Vorschlag" : ""}.${canResearch ? ` Vorher sucht ${researchModelLabel()} im Netz nach Belegen zu Management, Prognosen und aktueller Lage.` : ""}`}
                    {outdated && " Die Stufen wurden seitdem neu gefasst; diese Vorschläge gelten nicht mehr. Bitte neu einstufen."}
                    {!canJudge && ` Zum Einstufen fehlt ${judgeKeyName()}.`}
                    {!canResearch && ` Für die Recherche fehlt ${researchKeyName()}.`}
                    {canResearch &&
                      reusableResearch &&
                      ` Neu einstufen verwendet die Recherche vom ${isoDate(reusableResearch)} wieder (bis ${RESEARCH_MAX_AGE_DAYS} Tage alt).`}
                  </p>
                  {canEdit && personal && (
                    <p style={{ marginTop: 8 }}>
                      <QuotaLine quota={runQuota(db, user.id)} />
                    </p>
                  )}
                  {canEdit && (
                    <form className="row" action={requestJudgement.bind(null, stock.id)} style={{ marginTop: 12 }}>
                      {origin}
                      {canResearch ? (
                        <input type="hidden" name="research" value="on" />
                      ) : (
                        <input type="hidden" name="research" value="off" />
                      )}
                      {canResearch && reusableResearch && (
                        <label className="meta">
                          <input type="checkbox" name="fresh" value="1" /> neu recherchieren
                        </label>
                      )}
                      {busy.judging ? (
                        <button type="button" disabled aria-busy="true">
                          Wird eingestuft …
                        </button>
                      ) : (
                        <PendingButton
                          className={judgement && !outdated ? "quiet" : ""}
                          label={judgement ? "Neu einstufen" : "Vorschläge holen"}
                          pendingLabel="Wird eingestellt …"
                        />
                      )}
                    </form>
                  )}
                  {judgement?.research && (
                    <details className="research-details">
                      <summary>Recherche lesen</summary>
                      <p className="research">{judgement.research}</p>
                      {webSources.length > 0 && (
                        <ul className="notes">
                          {webSources.map((source) => (
                            <li key={source.url}>
                              <a href={source.url} target="_blank" rel="noreferrer">
                                {source.title || source.url}
                              </a>
                              {source.pageAge && <span className="meta"> · {source.pageAge}</span>}
                            </li>
                          ))}
                        </ul>
                      )}
                    </details>
                  )}
                  {secFilings.length > 0 && (
                    <details className="research-details">
                      <summary>Mitteilungen an die SEC lesen</summary>
                      <ul className="notes">
                        {secFilings.map((filing) => (
                          <li key={filing.url}>
                            {filing.pageAge && <span className="meta">{isoDate(filing.pageAge)} · </span>}
                            <a href={filing.url} target="_blank" rel="noreferrer">
                              {filing.title}
                            </a>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              </section>

              <section className="card">
                <div className="card-head">
                  <h2>Herleitung der Vorschläge</h2>
                </div>
                <div className="scroll">
                  <table className="plain">
                    <tbody>
                      <tr>
                        <td>Gewinnniveau je Aktie</td>
                        <td className="num">{amount(d.earningsLevel)}</td>
                      </tr>
                      <tr>
                        <td>
                          Dividendenniveau, {d.dividendsFromHistory ? "aus der Dividendenhistorie" : "aus gezahlter Summe und Aktienzahl"}
                        </td>
                        <td className="num">{amount(d.dividendLevel)}</td>
                      </tr>
                      <tr>
                        <td>Netto-Rückkäufe je Aktie, fünf Jahre</td>
                        <td className="num">{amount(d.netBuybacksPerShare)}</td>
                      </tr>
                      <tr>
                        <td>Ausschüttungsniveau je Aktie (Summe der beiden)</td>
                        <td className="num">
                          {d.dividendLevel === null || d.netBuybacksPerShare === null
                            ? amount(null)
                            : amount(d.dividendLevel + d.netBuybacksPerShare)}
                        </td>
                      </tr>
                      <tr>
                        <td>Tilgung überhöhter Schulden je Aktie</td>
                        <td className="num">{amount(d.debtRepaymentPerShare)}</td>
                      </tr>
                      <tr>
                        <td>
                          Rückflussdeckel je Aktie
                          {d.sustainableFrom === "operatingCashFlow" && ", aus dem operativen Cashflow"}
                          {d.sustainableFrom === "earnings" && ", aus dem Gewinnniveau"}
                        </td>
                        <td className="num">{amount(d.sustainablePayout)}</td>
                      </tr>
                      {d.cashFlowWindow && (
                        <tr>
                          <td>
                            {d.sustainableFrom === "operatingCashFlow" ? "Operativer" : "Freier"} Cashflow je Aktie, vor Abzug von Vergütung
                            und Tilgung:{" "}
                            {d.cashFlowWindow.usedLong
                              ? `Median der letzten ${d.cashFlowWindow.years} Jahre statt des Mittels der letzten fünf (${amount(d.cashFlowWindow.fiveYearAverage)}), weil der Gewinn Verluste oder Einbrüche zeigt`
                              : "Mittel der letzten fünf Jahre"}
                          </td>
                          <td className="num">
                            {amount(d.cashFlowWindow.usedLong ? d.cashFlowWindow.longMedian : d.cashFlowWindow.fiveYearAverage)}
                          </td>
                        </tr>
                      )}
                      {d.compensationPerShare ? (
                        <tr>
                          <td>Aktienvergütung je Aktie, vom Cashflow abgezogen</td>
                          <td className="num">{amount(d.compensationPerShare)}</td>
                        </tr>
                      ) : null}
                      <tr>
                        <td>Wachstum Gewinn je Aktie</td>
                        <td className="num">{percent(d.earningsGrowthPerShare)}</td>
                      </tr>
                      <tr>
                        <td>Wachstum Gewinn des Unternehmens</td>
                        <td className="num">{percent(d.earningsGrowthTotal)}</td>
                      </tr>
                      <tr>
                        <td>Wachstum Umsatz, das niedrigere aus beiden</td>
                        <td className="num">{percent(d.revenueGrowth)}</td>
                      </tr>
                      <tr>
                        <td>Wachstumsgrenze aus Einbehaltung</td>
                        <td className="num">{percent(d.retentionCap)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              {canEdit && admin && (
                <section className="card">
                  <div className="card-head">
                    <h2>Kurs von Hand</h2>
                  </div>
                  <form className="card-body row" action={saveManualPrice.bind(null, stock.id)}>
                    {origin}
                    <label htmlFor="price" className="meta">
                      Schlusskurs in {stock.priceCurrency}
                    </label>
                    <input id="price" name="price" className="amount" type="text" inputMode="decimal" autoComplete="off" />
                    <button className="quiet" type="submit">
                      Eintragen
                    </button>
                  </form>
                </section>
              )}
            </div>
          </div>
          {history.length > 1 && (
            <section className="card">
              <div className="card-head">
                <h2>Verlauf der Bewertung</h2>
                <span className="meta">die letzten {history.length} Tagesstände</span>
              </div>
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Tag</th>
                      <th className="num">Kurs</th>
                      <th className="num">Risikowert</th>
                      <th className="num">Innere Rendite</th>
                      <th>Stand</th>
                    </tr>
                  </thead>
                  <tbody>
                    {history.map((h) => (
                      <tr key={h.date}>
                        <td>{isoDate(h.date)}</td>
                        <td className="num">{amount(h.price)}</td>
                        <td className="num">{percent(h.riskScore, 0)}</td>
                        <td className="num">{percent(h.innerReturn)}</td>
                        <td>{h.complete ? "vollständig" : "vorläufig"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}

      {tab === "zahlen" && (
        <>
          {canEdit && admin && (
            <p className="meta">
              Fehlen Jahre oder Zahlen?{" "}
              <Link href={`/aktie/${encodeURIComponent(stock.id)}/abschluesse`}>
                Abschlüsse aus dem Geschäftsbericht vorschlagen lassen
              </Link>
            </p>
          )}
          <NumbersSection stock={stock} market={market} table={yearsTable} />
        </>
      )}
    </>
  );
}
