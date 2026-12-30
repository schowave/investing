// Täglicher Abgleich als Lauf: erst sichern, dann Kurse, Wechselkurse, Bewertungen (nächtlicher Timer, Knopf, pnpm run sync).

import { rotateBackup } from "../data/backup.ts";
import { backfillIsins } from "../data/listings.ts";
import { START_WATCHLIST } from "../data/seed.ts";
import { runDailySync, type SyncReport, syncSucceeded } from "../sync/dailySync.ts";
import { type JobContext, type JobResult, reason } from "./context.ts";
import { enqueueDataChecks } from "./dataCheck.ts";
import { syncWikifolios, type WikifolioKeys } from "./wikifolio.ts";

function describeFundamentals(result: NonNullable<SyncReport["fundamentals"]>): string[] {
  const { tracked, stockpile, newYears, errors, stockpileFailed, stopped } = result;
  const lines: string[] = [];
  if (tracked + stockpile > 0) {
    const failed = stockpileFailed > 0 ? `; im Datenvorrat ${stockpileFailed} ohne Antwort` : "";
    lines.push(
      `Abschlüsse: ${tracked} Titel aus Bestand und Watchlist, ${stockpile} aus dem Datenvorrat aufgefrischt, ${newYears} mit neuem Geschäftsjahr${failed}.`,
    );
  }
  for (const { id, error } of errors) lines.push(`Abschlüsse nicht geladen ${id.padEnd(12)} ${error}`);
  if (stopped) lines.push(`Abschlüsse: vorzeitig beendet, ${stopped}. Der nächste Abgleich macht weiter.`);
  return lines;
}

function describeSyncReport(report: SyncReport): string[] {
  const lines = [
    report.fxError ? `Wechselkurse nicht geladen: ${report.fxError}` : `Wechselkurse vom ${report.fxDate}`,
    `Kurse: ${report.pricesLoaded} geladen, ${report.pricesCurrent} waren aktuell (Tagesbudget ${report.budget} Abrufe).`,
    ...report.priceErrors.map(({ id, error }) => `fehlt  ${id.padEnd(12)} ${error}`),
  ];
  if (report.pricesDeferred.length > 0) lines.push(`Budget erschöpft, folgen beim nächsten Lauf: ${report.pricesDeferred.join(", ")}`);
  if (report.dividendsLoaded) lines.push(`Dividenden und Splits: ${report.dividendsLoaded} Titel aufgefrischt.`);
  for (const { id, error } of report.dividendErrors ?? []) lines.push(`Dividenden nicht geladen ${id.padEnd(12)} ${error}`);
  if (report.fundamentals) lines.push(...describeFundamentals(report.fundamentals));
  if (report.sec && report.sec.checked > 0)
    lines.push(`Vergleich mit der SEC: ${report.sec.checked} Titel, davon ${report.sec.confirmed} bestätigt.`);
  for (const { id, error } of report.sec?.errors ?? []) lines.push(`SEC nicht erreicht ${id.padEnd(12)} ${error}`);
  for (const error of report.referenceErrors) lines.push(`Bezugsgröße nicht geladen: ${error}`);
  for (const { id, error } of report.valuationErrors ?? []) lines.push(`nicht bewertet ${id.padEnd(12)} ${error}`);
  lines.push(
    `${report.valuations} Bewertungen mit Verlauf, ${report.screened} Titel im Screening, ${report.portfolios} Portfolios gespeichert.`,
  );
  return lines;
}

export async function syncJob(ctx: JobContext, backup: { dir: string; keep: number }, wikifolio: WikifolioKeys = null): Promise<JobResult> {
  for (const stock of START_WATCHLIST) ctx.db.addStockIfMissing(stock);
  // Vor jedem Abgleich sichern: geht etwas schief, liegt der Stand vom Vortag in den Sicherungen.
  ctx.log(`Gesichert: ${rotateBackup(ctx.db, backup.dir, ctx.today, backup.keep)}`);
  // Erst den Bestand der Wikifolios, damit neue Positionen noch heute einen Kurs bekommen und in den Tagesstand eingehen.
  // Seinen Fortschritt meldet er hier nicht: Er stünde sonst für den ganzen Abgleich da. Scheitert wikifolio, läuft der Abgleich mit dem letzten Stand weiter.
  let wikifolioOk = true;
  try {
    const result = await syncWikifolios({ ...ctx, progress: () => {} }, { credentials: wikifolio, now: new Date() });
    ctx.log(`wikifolio: ${result.summary}`);
    wikifolioOk = result.ok;
  } catch (error) {
    ctx.log(`wikifolio: ${reason(error)}`);
    wikifolioOk = false;
  }
  if (!ctx.token) ctx.log("EODHD_API_TOKEN fehlt, Kurse werden nicht geladen.");
  // Der Orderzettel braucht die ISIN; ältere Titel tragen sie nur in der gespeicherten Antwort des Anbieters.
  backfillIsins(ctx.db, [...new Set([...ctx.db.watchlistIds(), ...ctx.db.heldStockIds()])]);
  const report = await runDailySync(ctx.db, ctx.token, new Date(), ctx.fetchFn);
  for (const line of describeSyncReport(report)) ctx.log(line);
  // Was danach noch unbestätigt ist, vergleicht ein eigener Lauf mit dem Geschäftsbericht: Er dauert Minuten und kostet Geld.
  const unconfirmed = enqueueDataChecks(ctx.db, [...new Set([...ctx.db.heldStockIds(), ...ctx.db.watchlistIds()])], ctx.today);
  if (unconfirmed > 0) ctx.log(`${unconfirmed} Titel ohne bestätigte Daten: Lauf „Daten nachprüfen“ eingestellt.`);
  const ok = syncSucceeded(report) && wikifolioOk;
  const summary = `${wikifolioOk ? "" : "wikifolio fehlgeschlagen, "}${report.pricesLoaded} Kurse geladen, ${report.valuations} Bewertungen${
    report.pricesDeferred.length ? `, ${report.pricesDeferred.length} Titel warten auf Budget` : ""
  }${report.priceErrors.length ? `, ${report.priceErrors.length} Kurse fehlen` : ""}${report.fxError ? ", Wechselkurse fehlen" : ""}`;
  return { summary, ok };
}
