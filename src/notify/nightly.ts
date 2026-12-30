// Benachrichtigungen nach dem nächtlichen Abgleich (Spezifikation 6.6): an den Verwalter, wenn er scheitert oder ausbleibt, und an
// Nutzer, die es wollen, wenn etwas Neues zu tun ist. Beides höchstens einmal am Tag, ohne Namen, Titel und Beträge: Es geht über
// einen fremden Dienst.

import { z } from "zod";
import type { Database } from "../data/db.ts";
import { dueReportChecks, reportCheckBlocker } from "../data/reportCheck.ts";
import { dividendHints } from "../portfolio/dividends.ts";
import { openOrders } from "../portfolio/openOrders.ts";
import { loadPortfolio } from "../portfolio/portfolioRun.ts";
import { type ScoreCache, STRATEGIES } from "../strategies/index.ts";
import type { SyncReport } from "../sync/dailySync.ts";
import { notify } from "./ntfy.ts";

/**
 * Adresse der Anwendung für den Link in einer Nachricht; der Worker kennt keine Anfrage. Die Oberfläche merkt sie sich nur aus
 * Anfragen des Verwalters: Der Host einer Anfrage lässt sich fälschen, und der Link geht an alle.
 */
export const APP_URL_SETTING = "app-adresse";
/** Tag der letzten Warnung an den Verwalter. */
const ALARM_SETTING = "abgleich-warnung";
/** Nach so vielen Stunden ohne Abgleich ist der nächtliche ausgefallen; er läuft täglich zur selben Zeit. */
const OVERDUE_HOURS = 26;
/** Fehlt mehr als dieser Anteil der Kurse, ist der Abgleich gescheitert; einzelne Lücken stehen auf der Watchlist. */
const MISSING_SHARE = 0.2;

const link = (db: Database, path: string) => {
  const base = db.setting(APP_URL_SETTING);
  return base ? { click: `${base}${path}` } : {};
};

/** Was an einem Abgleich so schiefging, dass die Zahlen von heute nicht taugen; `null`, wenn er im Großen gelang. */
export function syncFailure(report: Partial<SyncReport> | null): string | null {
  if (!report) return "Der nächtliche Abgleich ist abgebrochen.";
  if (report.fxError) return "Der nächtliche Abgleich hat keine Wechselkurse bekommen.";
  const missing = (report.priceErrors?.length ?? 0) + (report.pricesDeferred?.length ?? 0);
  // Gemessen an den beobachteten und gehaltenen Titeln: Tausende geladene Kurse des Datenvorrats sagen über sie nichts.
  const wanted = report.pricesTracked ?? missing + (report.pricesLoaded ?? 0) + (report.pricesCurrent ?? 0);
  return missing > 0 && missing > MISSING_SHARE * wanted ? "Dem nächtlichen Abgleich fehlen viele Kurse." : null;
}

/** Warnt den Verwalter, höchstens einmal am Tag. */
async function alarm(db: Database, message: string, now: Date, fetcher: typeof fetch): Promise<boolean> {
  const day = now.toISOString().slice(0, 10);
  if (db.setting(ALARM_SETTING) === day) return false;
  const sent = await notify({ title: "investing: Abgleich", message, ...link(db, "/abgleich") }, { fetcher });
  if (sent) db.setSetting(ALARM_SETTING, day);
  return sent;
}

/** Nach einem Abgleich: warnt, wenn er im Großen scheiterte. @param report `null`, wenn der Lauf abbrach. */
export async function alarmAfterSync(
  db: Database,
  report: Partial<SyncReport> | null,
  now: Date,
  fetcher: typeof fetch = fetch,
): Promise<boolean> {
  const failure = syncFailure(report);
  return failure === null ? false : alarm(db, failure, now, fetcher);
}

/**
 * Warnt, wenn seit `OVERDUE_HOURS` Stunden kein Abgleich zu Ende ging. Läuft außerhalb des Workers (`scripts/sync-watch.ts`), weil
 * gerade dessen Ausfall auffallen soll; bei ausgeschaltetem nächtlichem Abgleich ist nichts überfällig.
 */
export async function alarmIfOverdue(db: Database, now: Date, fetcher: typeof fetch = fetch): Promise<boolean> {
  if (!db.autoSync()) return false;
  const last = db.latestSyncRun();
  if (last && now.getTime() - Date.parse(last.finishedAt) <= OVERDUE_HOURS * 3_600_000) return false;
  return alarm(db, `Seit mehr als ${OVERDUE_HOURS} Stunden lief kein Abgleich.`, now, fetcher);
}

// --- Nachricht an einen Nutzer -------------------------------------------------------------------------------------

/** Thema bei ntfy, an das ein Nutzer seine Nachricht bekommt; leer oder ohne Eintrag heißt aus. */
export const topicSetting = (userId: number) => `ntfy:${userId}`;
const stateSetting = (userId: number) => `ntfy-stand:${userId}`;
/** Eine Aufgabe, die so lange weg war, gilt wieder als neu; kürzer schwankt nur ein Betrag um die Schwelle. */
const FORGET_DAYS = 14;

const State = z.record(z.string(), z.string());

interface Task {
  key: string;
  kind: "auftrag" | "prüfung";
}

/** Was für einen Nutzer zu tun ist: offene Aufträge, wartende Positionen, fällige Prüfungen, auffällige Dividenden, vom Kauf gesperrte Daten. */
function tasksOf(db: Database, user: number, date: string): Task[] {
  const now = new Date(`${date}T12:00:00Z`);
  const cache: ScoreCache = new Map();
  const review = new Set(STRATEGIES.flatMap((strategy) => strategy.dueReviews?.(db, date, cache, user) ?? []));
  const tasks: Task[] = openOrders(db, user, date, cache).map((o) => ({
    key: `auftrag:${o.portfolioId}:${o.stockId}:${o.action}`,
    kind: "auftrag",
  }));
  for (const portfolio of db.portfolios(user)) {
    if (portfolio.source === "muster") continue;
    const { view, holdings } = loadPortfolio(db, portfolio, date, cache);
    // Was der Lauf „Daten nachprüfen“ gleich selbst ansieht, ist noch keine Aufgabe.
    const pending = new Set(reportCheckBlocker() === null ? dueReportChecks(db, view.unconfirmed, date, now) : []);
    for (const id of view.unconfirmed) if (!pending.has(id)) tasks.push({ key: `daten:${id}`, kind: "prüfung" });
    for (const row of view.rows) if (row.action === "bewerten" || row.action === "prüfen") review.add(row.id);
    for (const [id, hint] of dividendHints(db, holdings.keys(), date)) tasks.push({ key: `dividende:${id}:${hint.date}`, kind: "prüfung" });
  }
  for (const id of review) tasks.push({ key: `prüfung:${id}`, kind: "prüfung" });
  return [...new Map(tasks.map((task) => [task.key, task])).values()];
}

const minusDays = (date: string, days: number) => new Date(Date.parse(date) - days * 86_400_000).toISOString().slice(0, 10);

/** Was gegenüber den letzten `FORGET_DAYS` Tagen neu ist; `remember` hält den heutigen Stand fest, mit dem Neuen oder ohne. */
function newTasks(db: Database, user: number, date: string): { fresh: Task[]; remember: (withFresh: boolean) => void } {
  const parsed = State.safeParse(JSON.parse(db.setting(stateSetting(user)) ?? "{}"));
  const known = parsed.success ? parsed.data : {};
  const recent = Object.entries(known).filter(([, seen]) => seen >= minusDays(date, FORGET_DAYS));
  const tasks = tasksOf(db, user, date);
  const seen = new Set(recent.map(([key]) => key));
  return {
    fresh: tasks.filter((task) => !seen.has(task.key)),
    remember: (withFresh) => {
      const open = tasks.filter((task) => withFresh || seen.has(task.key)).map((task) => [task.key, date]);
      db.setSetting(stateSetting(user), JSON.stringify({ ...Object.fromEntries(recent), ...Object.fromEntries(open) }));
    },
  };
}

/** Schaltet die Nachricht ein (mit Thema) oder aus (`null`); was heute schon offen ist, gilt als bekannt. */
export function setDigestTopic(db: Database, user: number, topic: string | null, date: string): void {
  db.setSetting(topicSetting(user), topic ?? "");
  if (topic) newTasks(db, user, date).remember(true);
}

const plural = (count: number, one: string, many: string) => (count === 1 ? `ein${one}` : `${count} ${many}`);

/** Nach dem Abgleich: eine Nachricht je Nutzer mit Thema, wenn etwas neu zu tun ist. @returns Zahl der Nachrichten. */
export async function sendDigests(db: Database, now: Date, fetcher: typeof fetch = fetch): Promise<number> {
  const date = now.toISOString().slice(0, 10);
  let sent = 0;
  for (const user of db.users()) {
    const topic = db.setting(topicSetting(user.id));
    if (!topic) continue;
    try {
      const { fresh, remember } = newTasks(db, user.id, date);
      if (fresh.length === 0) {
        remember(true);
        continue;
      }
      const orders = fresh.filter((task) => task.kind === "auftrag").length;
      const reviews = fresh.length - orders;
      const parts = [
        orders > 0 ? plural(orders, " neuer Vorschlag", "neue Vorschläge") : null,
        reviews > 0 ? plural(reviews, "e neue Prüfung", "neue Prüfungen") : null,
      ].filter((part) => part !== null);
      const text = parts.join(" und ");
      const message = `${text[0]!.toUpperCase()}${text.slice(1)}.`;
      const notice = { title: "investing: Neues zu tun", message, ...link(db, orders > 0 ? "/portfolio" : "/") };
      const delivered = await notify(notice, { topic, fetcher });
      // Kam sie nicht an, bleibt das Neue neu und der nächste Abgleich versucht es wieder.
      remember(delivered);
      if (delivered) sent++;
    } catch (error) {
      // Ein Nutzer, dessen Zahlen sich nicht rechnen lassen, hält die anderen nicht auf.
      console.warn(`Nachricht an Nutzer ${user.id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return sent;
}
