"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { confirmData } from "../data/dataStatus.ts";
import { FEEDBACK_VERDICTS, PORTFOLIO_SOURCES } from "../data/db.ts";
import { REPORT_CHECKS_MAX, reportCheckBlocker } from "../data/reportCheck.ts";
import { chargeRuns } from "../data/runQuota.ts";
import { syncsFromWikifolio, WikifolioSymbol } from "../data/wikifolio.ts";
import { fetchYahooChart, YahooSymbol } from "../data/yahoo.ts";
import { CANDIDATES_MAX } from "../jobs/candidates.ts";
import { DATA_CHECK_JOB } from "../jobs/dataCheck.ts";
import { JUDGE_MAX, judgeBlocker, withoutProposals } from "../jobs/judge.ts";
import { CONFIRM_CALLS, estimateHistory, estimateRefresh, JOB_KINDS, type JobKind } from "../jobs/registry.ts";
import { stockJobs } from "../jobs/stockJobs.ts";
import { isinsIn } from "../jobs/stockpile.ts";
import { DEFAULT_START_EUR } from "../portfolio/musterportfolio.ts";
import { allScenarios, scenarioAnchor } from "../scenarios/gherkin.ts";
import { STRATEGY_IDS } from "../strategies/ids.ts";
import { allChoices, choiceByKey, choiceKey, choiceLabel, STRATEGIES, strategyById, strategyOf } from "../strategies/index.ts";
import { assess, type InputUpdate, inflationGapOf } from "../strategies/rueckflussrendite/valuation/run.ts";
import { INPUT_KEYS, type InputKey, parseManualInput } from "../strategies/rueckflussrendite/valuation/valuation.ts";
import { snapshotPortfolio } from "../sync/recompute.ts";
import { readScenarios } from "./documents.ts";
import { orderReturn, safeOrigin, stockPath } from "./origin.ts";
import { UNDO_MAX } from "./pruneGroups.ts";
import { chosenStrategy, credentials, database, today, watchlistRanking } from "./server.ts";
import { administrator, ownPortfolio, writer } from "./session.ts";
import { knownStrategy } from "./strategyChoice.ts";

/**
 * Speichert alle Eingabefelder einer Aktie. Beim Verwalter sind das die gemeinsamen Werte: Ein leeres Feld löscht den manuellen
 * Wert, dann gilt der Vorschlag. Jeder andere Nutzer speichert eigene Werte (Spezifikation 6): Sie gelten nur für ihn; ein leeres
 * oder dem gemeinsamen gleiches Feld nimmt seinen eigenen Wert zurück.
 */
export async function saveInputs(stockId: string, form: FormData): Promise<void> {
  const { admin, user } = await writer();
  const db = database();
  const stock = db.stock(stockId);
  if (!stock) redirect("/");
  if (!admin) return saveOwnInputs(stock.id, user.id, form);

  const updates: InputUpdate[] = [];
  const { gap } = inflationGapOf(db, stock);
  // „Alle sicheren übernehmen“ (Szenario C4) speichert nur die genannten Eingaben; die übrigen bleiben, wie sie sind.
  const only = new Set(field(form.get("nur")).split(",").filter(Boolean));
  for (const key of INPUT_KEYS) {
    if (only.size > 0 && !only.has(key)) continue;
    const text = field(form.get(key));
    if (text === "") {
      updates.push({ key, value: null });
      continue;
    }
    const parsed = parseManualInput(key, text, gap);
    if ("error" in parsed) redirect(stockPage(stockId, form, { ansicht: "bewertung", fehler: parsed.error }));
    // Eine Begründung zum Wert (Szenario C5) ersetzt die Notiz; ohne sie bleibt die bisherige oder die des Einstufers.
    const note = field(form.get(`notiz.${key}`));
    updates.push(note ? { key, value: parsed.value, note } : { key, value: parsed.value });
  }
  assess(db, stock, updates, today());
  afterSaving(stockId, form);
}

/**
 * Nach dem Speichern: „Speichern und weiter“ öffnet gleich den nächsten Titel, und die Seite nennt dort, was gespeichert wurde.
 * Sonst bleibt es beim Titel. `weiterVon` ist die Rückkehradresse des nächsten (im Datenvorrat kann er auf der nächsten Seite stehen).
 */
function afterSaving(stockId: string, form: FormData): never {
  revalidatePath("/");
  revalidatePath(`/aktie/${encodeURIComponent(stockId)}`);
  const following = database().stock(field(form.get("weiter")));
  if (following && following.id !== stockId) {
    const von = form.get("weiterVon") ?? form.get("von");
    redirect(stockPage(following.id, form, { ansicht: "bewertung", gespeichert: stockId }, "#urteil", von));
  }
  redirect(stockPage(stockId, form, { ansicht: "bewertung", gespeichert: "1" }));
}

/** Eigene Werte eines Nutzers speichern oder (Feld `zuruecksetzen`: eine Eingabe oder `*` für alle) zurücknehmen. */
function saveOwnInputs(stockId: string, userId: number, form: FormData): never {
  const db = database();
  const stock = db.stock(stockId)!;
  const own = db.inputOverrides(userId, stockId);
  const reset = field(form.get("zuruecksetzen"));
  if (reset !== "") {
    for (const input of own) if (reset === "*" || reset === input.key) db.clearInputOverride(userId, stockId, input.key);
  } else {
    const shared = new Map(db.manualInputs(stockId).map((input) => [input.key, input.value]));
    const { gap } = inflationGapOf(db, stock);
    const only = new Set(field(form.get("nur")).split(",").filter(Boolean));
    const updates: { key: InputKey; value: number | null; note: string }[] = [];
    for (const key of INPUT_KEYS) {
      if (only.size > 0 && !only.has(key)) continue;
      const text = field(form.get(key));
      if (text === "") {
        updates.push({ key, value: null, note: "" });
        continue;
      }
      const parsed = parseManualInput(key, text, gap);
      if ("error" in parsed) redirect(stockPage(stockId, form, { ansicht: "bewertung", fehler: parsed.error }));
      const sharedValue = shared.get(key);
      const same = sharedValue !== undefined && Math.abs(sharedValue - parsed.value) < 1e-9;
      updates.push({ key, value: same ? null : parsed.value, note: field(form.get(`notiz.${key}`)) });
    }
    for (const { key, value, note } of updates) {
      if (value === null) db.clearInputOverride(userId, stockId, key);
      else db.setInputOverride(userId, stockId, key, value, note || (own.find((input) => input.key === key)?.note ?? ""));
    }
  }
  afterSaving(stockId, form);
}

/**
 * Stellt das Einstufen eines Titels ein, auf Wunsch mit Recherche im Netz. Die Vorschläge sind gemeinsam; wer nicht Verwalter
 * ist, zahlt dafür einen Lauf aus seinem Kontingent (Spezifikation 6.2). Der Lauf geht im Hintergrund (mit Recherche bis zu drei
 * Minuten, länger als Cloudflare eine Anfrage offen hält); die Seite bleibt, wo sie ist, und zeigt die Vorschläge, sobald sie da
 * sind (Spezifikation 6, Läufe im Hintergrund).
 */
export async function requestJudgement(stockId: string, form: FormData): Promise<void> {
  const { admin, user } = await writer();
  const db = database();
  const stock = db.stock(stockId);
  if (!stock) redirect("/");
  const fail = (message: string): never => redirect(stockPage(stockId, form, { ansicht: "bewertung", fehler: message }));
  const research = form.get("research") !== "off";
  const blocker = judgeBlocker(research);
  if (blocker) fail(blocker);
  // Ein zweiter Klick, während der Titel schon eingestuft wird, kostet nichts und stellt nichts ein.
  if (!stockJobs(db, stock.id).active.some((job) => job.kind === "judge")) {
    const charged = chargeRuns(db, { userId: user.id, admin }, [stock.id]);
    if (!charged.ok) fail(charged.message);
    db.enqueueJob("judge", {
      ids: [stock.id],
      research,
      ...(form.get("fresh") === "1" ? { fresh: true } : {}),
      ...(admin ? {} : { user: user.id }),
    });
    revalidatePath("/abgleich");
  }
  refresh();
}

/** Formularfelder: Text, deutsches Dezimalkomma erlaubt. Ein leeres Feld ist `null`. */
const field = (value: FormDataEntryValue | null) => (typeof value === "string" ? value.trim() : "");

/** Aktienseite, von der ein Formular kommt: mit ihrem Ursprung (`von`) und der Strategie, deren Ansicht sie zeigte. */
function stockPage(
  stockId: string,
  form: FormData,
  extra: Record<string, string> = {},
  hash = "",
  von: FormDataEntryValue | null = form.get("von"),
): string {
  const strategie = knownStrategy(field(form.get("strategie")));
  return stockPath(stockId, safeOrigin(von), { ...(strategie ? { strategie } : {}), ...extra }, hash);
}
const Decimal = z
  .string()
  .regex(/^-?\d+(?:[.,]\d+)?$/)
  .transform((text) => Number(text.replace(",", ".")))
  .pipe(z.number().finite());
const Amount = Decimal.pipe(z.number().min(0));
const Price = Decimal.pipe(z.number().positive());
const PortfolioForm = z.object({ name: z.string().trim().min(1) });
/**
 * Strategie und Profil als „strategie:profil“, wie `StrategySelect` sie sendet; ohne Feld die Standardstrategie mit ihrem
 * ersten Profil, `null`, wenn es das Paar nicht gibt.
 */
function strategyChoice(value: FormDataEntryValue | null) {
  if (value === null) return { strategy: STRATEGIES[0]!.id, profile: STRATEGIES[0]!.profiles[0]!.key };
  const parsed = z.string().max(64).safeParse(value);
  const choice = parsed.success ? choiceByKey(parsed.data) : null;
  return choice ? { strategy: choice.strategy.id, profile: choice.profile.key } : null;
}
/** Art eines Portfolios mit seiner Verbindung: Depot bei der comdirect (leer: beim ersten Abruf wählen), Symbol des Wikifolios. */
const SourceForm = z.object({
  art: z.enum(PORTFOLIO_SOURCES).catch("hand"),
  depot: z.string().trim().max(64),
  wikifolio: z.union([z.literal(""), WikifolioSymbol]),
});

/**
 * Liest Art, Depot und Symbol; ein Depot muss eines der bekannten des Nutzers sein. Depot und Symbol zählen nur bei ihrer Art: Das
 * Formular blendet die Felder der anderen Arten aus, sendet sie aber mit (sourceFields.tsx). Abgerufen wird mit den Zugangsdaten des
 * Nutzers (Seite „Konto“, Spezifikation 6.1); ohne sie pflegt er den Bestand von Hand.
 */
function sourceOf(form: FormData, back: string, who: { user: { id: number } }) {
  const chosen = form.get("art");
  const parsed = SourceForm.safeParse({
    art: chosen,
    depot: chosen === "comdirect" ? field(form.get("depot")) : "",
    wikifolio: chosen === "wikifolio" ? field(form.get("wikifolio")) : "",
  });
  if (!parsed.success) redirect(`${back}?fehler=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Ungültige Angaben.")}`);
  const { art, depot, wikifolio } = parsed.data;
  if (
    depot !== "" &&
    !database()
      .comdirectDepots(who.user.id)
      .some((d) => d.id === depot)
  )
    redirect(`${back}?fehler=${encodeURIComponent("Unbekanntes Depot.")}`);
  return { art, link: { comdirectDepotId: depot || null, wikifolio: wikifolio || null } };
}
/** Kommt der Bestand aus wikifolio? Mit den Schlüsseln des Nutzers, dem das Portfolio gehört. */
const fromWikifolio = (portfolio: { source: string; wikifolio: string | null; userId: number }) =>
  syncsFromWikifolio(portfolio, credentials().wikifolio(portfolio.userId) !== null);

/** Nur Rücksprünge innerhalb der Anwendung, nie auf fremde Seiten. */
const LocalPath = z.string().regex(/^\/(?![/\\])/);

/** Kennung einer Strategie aus einem Formular oder gebundenen Argument; unbekannte gibt es nicht. */
const StrategyId = z.enum(STRATEGY_IDS as [string, ...string[]]);

/** Nimmt eine Aktie auf die Watchlist einer Strategie oder legt sie dort zurück in den Datenvorrat. */
export async function setWatched(strategyId: string, stockId: string, watched: boolean, returnTo: string): Promise<void> {
  const { user } = await writer();
  database().setWatched(StrategyId.parse(strategyId), stockId, watched, user.id);
  revalidatePath("/");
  redirect(LocalPath.safeParse(returnTo).success ? returnTo : "/");
}

const StockIds = z.array(z.string().min(1).max(40)).max(1000);

/**
 * Legt die ausgewählten Titel der Watchlist zurück in den Datenvorrat; Bewertungen und Werte von Hand bleiben erhalten.
 * Die Watchlist meldet danach, wie viele es waren, und bietet „Rückgängig“ an (Szenario R7). Ohne Auswahl ändert sich nichts.
 */
export async function unwatchStocks(form: FormData): Promise<void> {
  const { user } = await writer();
  const ids = StockIds.safeParse(form.getAll("ids"));
  const strategyId = StrategyId.parse(form.get("strategie"));
  const db = database();
  const watched = db.watchlistIds(strategyId, user.id);
  const removed = ids.success ? [...new Set(ids.data)].filter((id) => watched.has(id)) : [];
  for (const id of removed) db.setWatched(strategyId, id, false, user.id);
  revalidatePath("/");
  if (removed.length === 0) redirect("/");
  const params = new URLSearchParams({ entfernt: removed.length <= UNDO_MAX ? removed.join(",") : String(removed.length) });
  redirect(`/?${params}`);
}

/** Nimmt gerade entfernte Titel wieder auf die Watchlist („Rückgängig“ auf der Seite Watchlist). */
export async function rewatchStocks(form: FormData): Promise<void> {
  const { user } = await writer();
  const ids = StockIds.safeParse(form.getAll("ids"));
  const strategyId = StrategyId.parse(form.get("strategie"));
  const db = database();
  if (ids.success) for (const id of new Set(ids.data)) if (db.stock(id)) db.setWatched(strategyId, id, true, user.id);
  revalidatePath("/");
  redirect("/");
}

/** Trägt einen Kurs von Hand ein (Hauptwährung, Datum heute). */
export async function saveManualPrice(stockId: string, form: FormData): Promise<void> {
  await administrator();
  const price = Price.safeParse(field(form.get("price")));
  if (!price.success) redirect(stockPage(stockId, form, { ansicht: "bewertung", fehler: "Der Kurs muss eine Zahl über 0 sein." }));
  database().saveManualPrice(stockId, today(), price.data);
  revalidatePath("/");
  redirect(stockPage(stockId, form, { ansicht: "bewertung", gespeichert: "1" }));
}

export async function createPortfolio(form: FormData): Promise<void> {
  const who = await writer();
  const parsed = PortfolioForm.safeParse({ name: field(form.get("name")) });
  if (!parsed.success) redirect(`/portfolio?fehler=${encodeURIComponent("Bitte einen Namen angeben.")}`);
  const choice = strategyChoice(form.get("strategie"));
  if (!choice) redirect(`/portfolio?fehler=${encodeURIComponent("Unbekannte Strategie.")}`);
  const { art, link } = sourceOf(form, "/portfolio", who);
  let start = 0;
  if (art === "muster") {
    const text = field(form.get("start"));
    const capital = text === "" ? { success: true as const, data: DEFAULT_START_EUR } : Price.safeParse(text);
    if (!capital.success) redirect(`/portfolio?fehler=${encodeURIComponent("Startkapital: bitte einen Betrag über 0 eintragen.")}`);
    start = capital.data;
  }
  const db = database();
  const id = db.createPortfolio(
    parsed.data.name,
    choice.profile,
    art,
    link,
    choice.strategy,
    start,
    art === "muster" ? today() : null,
    who.user.id,
  );
  // Ein Musterportfolio legt sein Startkapital gleich an.
  if (art === "muster") snapshotPortfolio(db, db.portfolio(id)!, today(), new Map(), { follow: true });
  redirect(`/portfolio/${id}`);
}

/** Legt für jedes Paar aus Strategie und Profil ohne Musterportfolio eines mit dem Standard-Startkapital an. */
export async function createModelPortfolios(): Promise<void> {
  const { user } = await writer();
  const db = database();
  const existing = new Set(
    db
      .portfolios(user.id)
      .filter((p) => p.source === "muster")
      // Wie die Übersicht: ein veraltetes Profil zählt als das, nach dem das Portfolio rechnet.
      .map((p) => choiceKey(strategyOf(p))),
  );
  // Eine Rechnung je Titel für alle neuen Musterportfolios.
  const valued = new Map();
  for (const choice of allChoices()) {
    if (existing.has(choiceKey(choice))) continue;
    const name = `Muster ${choiceLabel(choice)}`;
    const id = db.createPortfolio(name, choice.profile.key, "muster", {}, choice.strategy.id, DEFAULT_START_EUR, today(), user.id);
    snapshotPortfolio(db, db.portfolio(id)!, today(), valued, { follow: true });
  }
  revalidatePath("/portfolio");
  redirect("/portfolio");
}

/** Wechselt Strategie und Profil eines Portfolios; ein Musterportfolio behält seine, sonst mischte „seit Start“ zwei Strategien. */
export async function setPortfolioStrategy(id: number, form: FormData): Promise<void> {
  await writer();
  const page = `/portfolio/${id}`;
  const portfolio = await ownPortfolio(id);
  if (!portfolio) redirect("/portfolio");
  if (portfolio.source === "muster")
    redirect(`${page}?fehler=${encodeURIComponent("Ein Musterportfolio behält seine Strategie; leg für eine andere ein neues an.")}`);
  const choice = strategyChoice(form.get("strategie"));
  if (!choice) redirect(`${page}?fehler=${encodeURIComponent("Unbekannte Strategie.")}`);
  database().setPortfolioStrategy(id, choice.strategy, choice.profile);
  revalidatePath(page);
  revalidatePath("/portfolio");
  redirect(page);
}

const SelectionForm = z.enum(["watchlist", "bestand"]);

/** Kandidaten des Zielportfolios: die Watchlist oder nur der eigene Bestand (etwa ein Wikifolio). */
export async function setPortfolioSelection(id: number, form: FormData): Promise<void> {
  await writer();
  const page = `/portfolio/${id}`;
  const portfolio = await ownPortfolio(id);
  if (!portfolio) redirect("/portfolio");
  // Ein Musterportfolio folgt seiner Strategie über die ganze Watchlist; „nur Bestand“ machte „seit Start“ unvergleichbar.
  if (portfolio.source === "muster")
    redirect(`${page}?fehler=${encodeURIComponent("Ein Musterportfolio wählt immer aus der ganzen Watchlist.")}`);
  const parsed = SelectionForm.safeParse(form.get("auswahl"));
  if (!parsed.success) redirect(`${page}?fehler=${encodeURIComponent("Unbekannte Auswahl.")}`);
  database().setSelection(id, parsed.data);
  revalidatePath(page);
  revalidatePath("/portfolio");
  redirect(page);
}

const CandidateCount = z.coerce.number().int().min(0).max(CANDIDATES_MAX);

/**
 * „Kandidaten vorbereiten“ (Spezifikation 6.7), nur für den Verwalter: Der Lauf speichert gemeinsame Bewertungen und kostet
 * Abrufe und Einstufungen. `nachts` stellt ein, wie viele neue Titel er jede Nacht vor dem Abgleich aufnimmt (0 schaltet es aus);
 * sonst startet er sofort mit dieser Zahl.
 */
export async function prepareCandidatesFor(id: number, form: FormData): Promise<void> {
  await administrator();
  const page = `/portfolio/${id}`;
  const portfolio = await ownPortfolio(id);
  if (!portfolio) redirect("/portfolio");
  // Von „Heute“ aus gestartet, steht auch der Fehler dort.
  const fail = (message: string): never => redirect(orderReturn(id, form.get("zurueck"), { fehler: message }));
  const count = CandidateCount.safeParse(form.get("anzahl"));
  if (!count.success) return fail(`Bitte eine Zahl von 0 bis ${CANDIDATES_MAX} eintragen.`);
  if (form.get("nachts") !== null) {
    database().setAutoCandidates(id, count.data);
    revalidatePath(page);
    redirect(`${page}?gespeichert=1`);
  }
  const blocker = judgeBlocker(true);
  if (blocker) fail(blocker);
  enqueueHere("candidates", { portfolioId: id, count: count.data, research: true }, page);
}

export async function deletePortfolio(id: number): Promise<void> {
  await writer();
  const portfolio = await ownPortfolio(id);
  if (!portfolio) redirect("/portfolio");
  database().deletePortfolio(id);
  revalidatePath("/portfolio");
  redirect(`/portfolio?geloescht=${encodeURIComponent(portfolio.name)}`);
}

/** Speichert Barbestand und Stückzahlen. Ein leeres Feld bedeutet 0. */
export async function saveHoldings(id: number, form: FormData): Promise<void> {
  await writer();
  const db = database();
  const page = `/portfolio/${id}`;
  const portfolio = await ownPortfolio(id);
  if (!portfolio) redirect("/portfolio");
  // Beim Wikifolio ist wikifolio die Quelle; von Hand geänderte Stückzahlen überschriebe der nächste Abgleich.
  if (fromWikifolio(portfolio))
    redirect(`${page}?fehler=${encodeURIComponent("Der Bestand kommt aus wikifolio und lässt sich hier nicht ändern.")}`);
  if (portfolio.source === "muster")
    redirect(
      `${page}?fehler=${encodeURIComponent("Ein Musterportfolio folgt den Vorschlägen selbst; sein Bestand lässt sich nicht ändern.")}`,
    );

  const read = (name: string, label: string): number => {
    const text = field(form.get(name));
    if (text === "") return 0;
    const value = Amount.safeParse(text);
    if (!value.success) redirect(`${page}?fehler=${encodeURIComponent(`${label}: bitte eine Zahl ab 0 eintragen.`)}`);
    return value.data;
  };
  const cash = read("cash", "Barbestand");
  const other = read("other", "Sonstige Anlagen");
  const ids = new Set([
    ...db.stocks({ watchlist: portfolio.strategy, user: portfolio.userId }).map((stock) => stock.id),
    ...db.holdings(id).keys(),
  ]);
  // Einstand: leer heißt unbekannt; ohne Stückzahl gibt es keinen.
  const entries = [...ids].map((stockId) => {
    const shares = read(`shares:${stockId}`, stockId);
    const costText = field(form.get(`cost:${stockId}`));
    return { id: stockId, shares, cost: costText === "" || shares === 0 ? null : read(`cost:${stockId}`, `Einstand ${stockId}`) };
  });

  db.atomic(() => {
    db.setCash(id, cash);
    db.setOtherAssets(id, other);
    for (const entry of entries) {
      db.setHolding(id, entry.id, entry.shares);
      db.setHoldingCost(id, entry.id, entry.cost);
    }
    db.confirmHoldings(id);
  });
  revalidatePath("/", "layout");
  redirect(`${page}?gespeichert=1`);
}

/**
 * Stellt die Art eines Portfolios um (von Hand, comdirect, wikifolio) samt Depot oder Symbol. Ein Wikifolio mit Symbol und
 * Schlüsseln wird gleich abgeglichen.
 */
export async function setPortfolioSource(id: number, form: FormData): Promise<void> {
  const who = await writer();
  const page = `/portfolio/${id}`;
  const db = database();
  const before = await ownPortfolio(id);
  if (!before) redirect("/portfolio");
  const { art, link } = sourceOf(form, page, who);
  // Ein Musterportfolio entsteht nur beim Anlegen (mit Startkapital), und es bleibt eines: Sonst überschriebe sein Handel einen
  // echten Bestand, oder ein echter Bestand liefe unter „seit Start“.
  if ((art === "muster") !== (before.source === "muster"))
    redirect(`${page}?fehler=${encodeURIComponent("Ein Musterportfolio wird beim Anlegen gewählt und lässt sich nicht umstellen.")}`);
  db.setPortfolioSource(id, art, link);
  revalidatePath(page);
  revalidatePath("/portfolio");
  const portfolio = db.portfolio(id)!;
  if (!fromWikifolio(portfolio)) redirect(`${page}?gespeichert=1`);
  enqueue("wikifolio", { portfolioId: id }, page);
}

/** Gleicht ein Wikifolio sofort ab, z. B. nach einer ausgeführten Order. */
export async function startWikifolioSync(id: number): Promise<void> {
  await writer();
  if (!(await ownPortfolio(id))) redirect("/portfolio");
  enqueueHere("wikifolio", { portfolioId: id }, `/portfolio/${id}`);
}

// --- Hintergrundläufe (Seite „Abgleich“, Aktienseite, Datenvorrat) ---------------------------------------------

/** Stellt einen Lauf ein und kehrt mit seiner Nummer zurück; ungültige Parameter landen als Fehler auf der Seite. */
function enqueue(kind: JobKind, args: unknown, returnTo: string): never {
  const back = LocalPath.safeParse(returnTo).success ? returnTo : "/abgleich";
  const separator = back.includes("?") ? "&" : "?";
  const parsed = JOB_KINDS[kind].args.safeParse(args);
  if (!parsed.success) {
    redirect(`${back}${separator}fehler=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Ungültige Angaben.")}`);
  }
  const { id } = database().enqueueJob(kind, parsed.data);
  revalidatePath("/abgleich");
  redirect(`${back}${separator}lauf=${id}`);
}

/**
 * Stellt einen Lauf ein und bleibt auf der Seite: kein Umleiten, also kein Sprung nach oben; die Seite zeigt den Lauf und lädt
 * sich selbst nach, bis er fertig ist (`LiveUpdate`). Nur ungültige Angaben leiten mit Fehler auf `returnTo`.
 */
function enqueueHere(kind: JobKind, args: unknown, returnTo: string): void {
  const parsed = JOB_KINDS[kind].args.safeParse(args);
  if (!parsed.success) {
    const back = LocalPath.safeParse(returnTo).success ? returnTo : "/abgleich";
    redirect(
      `${back}${back.includes("?") ? "&" : "?"}fehler=${encodeURIComponent(parsed.error.issues[0]?.message ?? "Ungültige Angaben.")}`,
    );
  }
  database().enqueueJob(kind, parsed.data);
  revalidatePath("/abgleich");
  refresh();
}

/** Läufe mit tausenden Abrufen brauchen ein Häkchen, damit niemand sie versehentlich startet. */
function requireConfirmation(form: FormData, returnTo: string): void {
  if (form.get("bestaetigt") !== "on") {
    redirect(`${returnTo}?fehler=${encodeURIComponent("Bitte bestätigen, dass der Lauf viele Abrufe kostet.")}`);
  }
}

export async function startSync(returnTo: string): Promise<void> {
  await administrator();
  enqueue("sync", {}, returnTo);
}

/** Bewertungen, Screening und Portfolios aus den gespeicherten Daten neu rechnen, ohne Abruf. */
export async function startRecompute(returnTo: string): Promise<void> {
  await administrator();
  enqueue("recompute", {}, returnTo);
}

const AutoSyncForm = z.enum(["an", "aus"]);

/** Schaltet den nächtlichen Abgleich ein oder aus; von Hand lässt er sich immer starten. */
export async function setAutoSync(form: FormData): Promise<void> {
  await administrator();
  const parsed = AutoSyncForm.safeParse(form.get("automatisch"));
  if (!parsed.success) redirect(`/abgleich?fehler=${encodeURIComponent("Unbekannte Einstellung für den Abgleich.")}`);
  database().setAutoSync(parsed.data === "an");
  revalidatePath("/abgleich");
  redirect("/abgleich");
}

export async function refreshStockData(stockId: string, form: FormData): Promise<void> {
  await administrator();
  if (!database().stock(stockId)) redirect("/");
  enqueueHere("stock-refresh", { id: stockId }, stockPage(stockId, form));
}

/** Prüfvermerke ändern, was jedes Portfolio kaufen darf (`dataStatus`): zurück auf die Aktienseite, alle Seiten neu. */
function afterDataCheck(stockId: string, form: FormData): never {
  revalidatePath("/", "layout");
  redirect(stockPage(stockId, form));
}

/**
 * Der Verwalter hat Aktienzahl und Dividende mit dem Geschäftsbericht verglichen; das gilt für alle Nutzer. Danach geht es zum
 * nächsten gesperrten Titel der Liste, aus der er kam (Feld `weiter`), sonst bleibt es bei diesem.
 */
export async function confirmStockData(stockId: string, form: FormData): Promise<void> {
  await administrator();
  const db = database();
  const stock = db.stock(stockId);
  if (!stock) redirect("/");
  confirmData(db, stock, today());
  const following = db.stock(field(form.get("weiter")));
  if (!following || following.id === stockId) afterDataCheck(stockId, form);
  revalidatePath("/", "layout");
  redirect(stockPage(following.id, form, { bestaetigt: stockId }));
}

export async function withdrawStockData(stockId: string, form: FormData): Promise<void> {
  await administrator();
  database().deleteDataCheck(stockId, "hand");
  afterDataCheck(stockId, form);
}

/** „Von Gemini prüfen lassen“: vergleicht die Titel mit SEC und Geschäftsbericht, auch wenn der letzte Versuch noch frisch ist. */
export async function startDataCheck(ids: string[], returnTo: string): Promise<void> {
  await administrator();
  const db = database();
  const known = [...new Set(ids)].filter((id) => db.stock(id) !== null).slice(0, REPORT_CHECKS_MAX);
  const blocker = reportCheckBlocker();
  const back = LocalPath.safeParse(returnTo).success ? returnTo : "/";
  if (blocker) redirect(`${back}${back.includes("?") ? "&" : "?"}fehler=${encodeURIComponent(blocker)}`);
  enqueueHere(DATA_CHECK_JOB, { ids: known }, back);
}

/** „Annahmen stimmen weiter“: Der Gewinn der letzten vier Quartale bis `quarter` ist angesehen (Strategie 7.5). */
export async function acknowledgeProfit(stockId: string, quarter: string, form: FormData): Promise<void> {
  await administrator();
  const db = database();
  if (!db.stock(stockId) || !z.iso.date().safeParse(quarter).success) redirect("/");
  db.saveDataCheck(stockId, "quartal", {
    state: "bestätigt",
    checkedAt: new Date().toISOString(),
    period: quarter,
    shares: null,
    dividend: null,
    note: {},
  });
  afterDataCheck(stockId, form);
}

/**
 * Ändert das Kürzel eines Titels von Yahoo (falsch gefundene Notiz) und lädt danach Kurse, Dividenden und Splits neu. Das
 * Kürzel muss bei Yahoo Kurse liefern, sonst bleibt das alte.
 */
export async function changeYahooSymbol(stockId: string, form: FormData): Promise<void> {
  await administrator();
  const db = database();
  const stock = db.stock(stockId);
  if (stock?.source !== "yahoo") redirect("/");
  const back = stockPage(stockId, form);
  const symbol = YahooSymbol.safeParse(form.get("kuerzel"));
  const fail = (message: string): never => redirect(`${back}${back.includes("?") ? "&" : "?"}fehler=${encodeURIComponent(message)}`);
  if (!symbol.success) fail(symbol.error.issues[0]!.message);
  const wanted = symbol.data!;
  try {
    const chart = await fetchYahooChart(wanted, "5d", "1d");
    if (chart.closes.length === 0) throw new Error("keine Kurse");
  } catch {
    fail(`Yahoo liefert unter ${wanted} keine Kurse; das Kürzel bleibt ${stock!.yahooSymbol}.`);
  }
  db.setYahooSymbol(stockId, wanted);
  enqueueHere("stock-refresh", { id: stockId }, back);
}

/** ISINs und Symbole (mit Börse, z. B. KAP.IL) aus einem Textfeld; eine kopierte Depotliste geht auch. */
export async function addStocks(form: FormData): Promise<void> {
  const { user } = await administrator();
  const text = field(form.get("titel"));
  const isins = isinsIn(text);
  const symbols = [...new Set(text.toUpperCase().split(/[\s,;]+/))].filter((token) => token.includes(".") && !isins.includes(token));
  // Aufgenommene Titel kommen auf die Watchlist der gewählten Strategie des Verwalters, der sie aufnimmt.
  enqueue("add-stocks", { isins, symbols, watchlist: (await chosenStrategy()).id, user: user.id }, "/vorrat");
}

const HistoryScope = z.enum(["watchlist", "rechenbar", "alle"]);
const RefreshScope = z.enum(["watchlist", "veraltet", "alle"]);

/** Dividenden und Splits laden; bestätigen muss nur, wer viele Abrufe auslöst. */
export async function startHistory(form: FormData): Promise<void> {
  await administrator();
  const scope = HistoryScope.safeParse(form.get("umfang"));
  if (!scope.success) redirect(`/abgleich?fehler=${encodeURIComponent("Unbekannter Umfang für die Historie.")}`);
  const options = { refresh: form.get("neu") === "on", scope: scope.data, monthly: form.get("monatskurse") === "on" };
  if (estimateHistory(database(), options) > CONFIRM_CALLS) requireConfirmation(form, "/abgleich");
  enqueue("history", options, "/abgleich");
}

export async function startIndexImport(form: FormData): Promise<void> {
  await administrator();
  requireConfirmation(form, "/abgleich");
  const words = (name: string) =>
    field(form.get(name))
      .toUpperCase()
      .split(/[\s,;]+/)
      .filter(Boolean);
  enqueue("index-import", { indices: words("indizes"), exchanges: words("boersen") }, "/abgleich");
}

/** Abschlüsse neu laden: Watchlist und Bestand, die wahrscheinlich veralteten oder alle. */
export async function startRefresh(form: FormData): Promise<void> {
  await administrator();
  const scope = RefreshScope.safeParse(form.get("umfang"));
  if (!scope.success) redirect(`/abgleich?fehler=${encodeURIComponent("Unbekannter Umfang zum Auffrischen.")}`);
  if (estimateRefresh(database(), scope.data, today()) > CONFIRM_CALLS) requireConfirmation(form, "/abgleich");
  enqueue("refresh-all", { scope: scope.data }, "/abgleich");
}

/**
 * Stellt den Lauf „Einstufen“ ein (Szenarien V6, R6); fehlt ein Schlüssel, steht das als Fehler auf der Seite. Wer nicht
 * Verwalter ist, zahlt je Titel einen Lauf aus seinem Kontingent (Spezifikation 6.2). Titel, die schon eingestuft werden, fallen
 * weg: Ein zweiter Klick kostet nichts.
 */
function enqueueJudging(ids: string[], form: FormData, who: { userId: number; admin: boolean }): void {
  const returnTo = LocalPath.safeParse(form.get("zurueck")).success ? String(form.get("zurueck")) : "/";
  const fail = (message: string): never =>
    redirect(`${returnTo}${returnTo.includes("?") ? "&" : "?"}fehler=${encodeURIComponent(message)}`);
  const research = form.get("recherche") === "on";
  const blocker = judgeBlocker(research);
  if (blocker) fail(blocker);
  const db = database();
  // Nur bekannte Titel; erst dann zählen sie gegen das Kontingent.
  const known = [...new Set(ids)].filter((id) => db.stock(id) !== null);
  const unique = known.filter((id) => !stockJobs(db, id).active.some((job) => job.kind === "judge"));
  if (known.length > 0 && unique.length === 0) redirect(returnTo);
  if (unique.length > 0 && unique.length <= JUDGE_MAX) {
    const charged = chargeRuns(db, who, unique);
    if (!charged.ok) fail(charged.message);
  }
  enqueueHere("judge", { ids: unique, research, ...(who.admin ? {} : { user: who.userId }) }, returnTo);
}

/** Die gewählten Titel einstufen lassen (Datenvorrat, Watchlist). */
export async function startJudging(form: FormData): Promise<void> {
  const { admin, user } = await writer();
  enqueueJudging(form.getAll("ids").map(String), form, { userId: user.id, admin });
}

/** Alle offenen Titel der Watchlist ohne Vorschläge nach den heutigen Stufen einstufen lassen, die vordersten zuerst. */
export async function startJudgingOpen(form: FormData): Promise<void> {
  const { admin, user } = await writer();
  const open = (await watchlistRanking()).incomplete.map((row) => row.stock.id);
  enqueueJudging(withoutProposals(database(), open).slice(0, JUDGE_MAX), form, { userId: user.id, admin });
}

export async function cancelJob(id: number): Promise<void> {
  await administrator();
  database().requestJobCancel(id);
  revalidatePath("/abgleich");
  redirect("/abgleich");
}

// --- Rückmeldungen zu den Szenarien (Seite „Szenarien“) ---------------------------------------------------------

const FeedbackForm = z.object({
  szenario: z.string().max(200),
  urteil: z.enum(FEEDBACK_VERDICTS),
  text: z.string().trim().max(4000, "Die Begründung ist zu lang, höchstens 4000 Zeichen."),
});

/**
 * Speichert eine Rückmeldung zu einem Szenario oder (ohne Szenario) zum ganzen Thema. Thema und Szenario müssen in den Dateien
 * der Strategie stehen; „passt nicht“ und „fehlt“ brauchen eine Begründung, „passt“ nicht.
 */
export async function submitScenarioFeedback(form: FormData): Promise<void> {
  const { user } = await writer();
  const field = (key: string) => form.get(key) ?? "";
  const strategyId = z.string().max(64).safeParse(field("strategie"));
  const strategy = strategyById(strategyId.success ? strategyId.data : undefined);
  const file = readScenarios(strategy).find((f) => f.slug === field("thema"));
  if (strategy.id !== field("strategie") || !file) redirect(`/strategie/szenarien?strategie=${strategy.id}`);
  const page = `/strategie/szenarien/${file.slug}?strategie=${strategy.id}`;
  // Browser senden Zeilenumbrüche als CRLF, zählen im Textfeld (maxLength) aber nur ein Zeichen dafür.
  const text = field("text");
  const parsed = FeedbackForm.safeParse({
    szenario: field("szenario"),
    urteil: field("urteil"),
    text: typeof text === "string" ? text.replace(/\r\n?/g, "\n") : text,
  });
  const scenarioName = parsed.success ? parsed.data.szenario : "";
  const scenario = scenarioName === "" ? null : (allScenarios(file.feature).find((s) => s.name === scenarioName)?.name ?? null);
  if (scenarioName !== "" && scenario === null) redirect(page);
  const back = (query: string): never => redirect(`${page}&${query}#${scenario ? scenarioAnchor(scenario) : "rueckmeldung"}`);
  if (!parsed.success) {
    const tooLong = parsed.error.issues.find((issue) => issue.path[0] === "text");
    back(`fehler=${encodeURIComponent(tooLong?.message ?? "Bitte ein Urteil angeben.")}`);
  }
  const data = parsed.data!;
  if (data.urteil !== "passt" && data.text === "")
    back(`fehler=${encodeURIComponent("Bitte kurz beschreiben, was nicht passt oder fehlt.")}`);

  database().addScenarioFeedback({
    strategy: strategy.id,
    feature: file.slug,
    scenario,
    version: strategy.version,
    // Der Name kommt aus der Anmeldung (Seite „Konto“), nicht aus dem Formular.
    author: user.name,
    verdict: data.urteil,
    text: data.text,
  });
  revalidatePath("/strategie/szenarien", "layout");
  back("gespeichert=1");
}
