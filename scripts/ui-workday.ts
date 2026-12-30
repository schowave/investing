// Der Arbeitsalltag als Prüfung der Klickstrecken: stellt in einer Kopie der Datenbank einen Handelstag, sucht im Browser zu
// jedem Handgriff den kürzesten Weg von der Watchlist und vergleicht Klicks, Bildschirme zum Scrollen und die Zahl der Seiten mit
// den Grenzen. Danach geht er den Tag einmal wirklich durch. Aufruf über `mise run ui:alltag` (Regeln: src/app/SZENARIEN.md).
//
// Gemessen wird ohne Wissen über den Aufbau: Das Skript folgt den sichtbaren Links wie ein Nutzer, ein zugeklapptes Menü oder
// Detail kostet einen Klick. Verschwindet ein Handgriff von der Startseite, findet es den Umweg und meldet die Überschreitung.
//
// `--messen` misst nur, ohne den Tag durchzuspielen. An wikifolio geht nie etwas: Dieser Knopf wird gesucht, nicht gedrückt.

import { basename } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { type Browser, chromium, type Page } from "playwright-core";
import { DAILY, type Handle, MAX_DAILY_CLICKS, MAX_DAILY_PAGES, overBudget, PORTFOLIOS, type Way } from "../src/app/workday.ts";
import { Credentials } from "../src/data/credentials.ts";
import { confirmData } from "../src/data/dataStatus.ts";
import { Database } from "../src/data/db.ts";
import { STRATEGIES } from "../src/strategies/index.ts";
import { strategyRanking } from "../src/strategies/ranking.ts";

const args = process.argv.slice(2);
const BASE = args.includes("--url") ? args[args.indexOf("--url") + 1]! : "http://localhost:3125";
const START = args.includes("--start") ? args[args.indexOf("--start") + 1]! : "/";
const file = process.env.INVESTING_DB ?? "";
if (file === "" || basename(file) === "investing.sqlite")
  throw new Error("ui-workday stellt Bestand, Bewertungen und Läufe um: INVESTING_DB muss auf eine Kopie zeigen (mise run ui:alltag).");

const VIEWPORTS = [
  { name: "Rechner", width: 1440, height: 900, phone: false },
  { name: "Telefon", width: 390, height: 844, phone: true },
] as const;

/** Stellt den Tag: ein Depot und ein Wikifolio mit offenen Orders, offene Bewertungen, eine Nacht mit neuen Kandidaten. */
function stage(): void {
  const db = new Database(file);
  const user = db.users()[0]!.id;
  const today = new Date().toISOString().slice(0, 10);
  const strategy = STRATEGIES[0]!;
  for (const portfolio of db.portfolios()) db.deletePortfolio(portfolio.id);
  for (const job of db.activeJobs()) db.finishJob(job.id, "cancelled", "für den Alltag beendet", "");
  const ranked = strategyRanking(db, strategy, today, undefined, user);
  const complete = ranked.filter((row) => row.score.complete && !row.score.doubtful && row.stock.isin);
  if (complete.length < 12) throw new Error("Zu wenige bewertete Titel auf der Watchlist der Kopie, um einen Alltag zu stellen.");
  for (const { stock } of complete) {
    const price = db.latestPrice(stock.id);
    if (price) db.saveManualPrice(stock.id, today, price.close);
    // Ohne bestätigte Daten schlüge kein Portfolio einen Kauf vor (Spezifikation 4.3).
    confirmData(db, stock, today);
  }
  // Drei Titel mit offenem Urteil, damit es etwas zu bewerten gibt.
  const open = complete.slice(3, 6).map((row) => row.stock.id);
  for (const id of open) for (const input of db.manualInputs(id)) if (input.key.startsWith("risk.")) db.clearManualInput(id, input.key);
  // Ohne Vorschlag, sonst gibt es nichts einzustufen: Die Titel vom Server haben meist schon einen.
  const raw = new DatabaseSync(file);
  for (const id of open) raw.prepare("DELETE FROM judgements WHERE stock_id = ?").run(id);
  raw.close();
  const profile = strategy.profiles[0]!.key;
  const depot = db.createPortfolio(PORTFOLIOS.depot, profile, "comdirect", {}, strategy.id, 60_000, null, user);
  const last = complete.at(-1)!.stock;
  db.setHolding(depot, last.id, 100);
  const wikifolio = db.createPortfolio(
    PORTFOLIOS.wikifolio,
    profile,
    "wikifolio",
    { wikifolio: "WFALLTAG" },
    strategy.id,
    100_000,
    null,
    user,
  );
  const credentials = new Credentials(db);
  credentials.save(user, "wikifolio", { clientApiKey: "alltag", userApiKey: "alltag" });
  credentials.save(user, "comdirect", { clientId: "alltag", clientSecret: "alltag", username: "alltag" });
  const { id } = db.enqueueJob("candidates", { portfolioId: wikifolio, count: 3, research: true });
  db.finishJob(id, "done", `2 Titel eingestuft und gespeichert, 1 auf die Watchlist genommen (${complete[0]!.stock.id})`, "");
  db.saveSyncRun(true, {});
}

interface Link {
  href: string;
  clicks: number;
}
interface Seen {
  links: Link[];
  /** Je Handgriff: Klicks auf dieser Seite, bis er getan ist, und Bildschirme zum Scrollen. */
  found: Record<string, { clicks: number; screens: number }>;
}

/** Läuft im Browser: sichtbare Links und Handgriffe der Seite, jeweils mit den Klicks zum Aufklappen. */
function look({ handles, names }: { handles: Handle[]; names: string[] }): Seen {
  const bar = document.querySelector("nav.tabbar")?.getBoundingClientRect();
  const bottom = bar && bar.height > 0 ? bar.top : innerHeight;
  /** Klicks, bis das Element zu sehen ist, und woran man bis dahin sieht, wo es steckt; `null`, wenn es hier nicht sichtbar wird. */
  const reach = (e: Element): { clicks: number; at: Element } | null => {
    let clicks = 0;
    let at = e;
    for (let node: Element | null = e; node; node = node.parentElement) {
      if (node.matches(".help-body")) return null;
      const parent = node.parentElement;
      if (parent instanceof HTMLDetailsElement && !parent.open && !(node.tagName === "SUMMARY")) {
        clicks++;
        at = parent.querySelector(":scope > summary") ?? parent;
      } else if (node.matches("[popover]") && !node.matches(":popover-open") && getComputedStyle(node).display === "none") {
        clicks++;
        at = [...document.querySelectorAll(`[popovertarget="${node.id}"]`)].find((b) => b.getBoundingClientRect().height > 0) ?? node;
      }
    }
    const box = at.getBoundingClientRect();
    if (box.width === 0 || box.height === 0 || getComputedStyle(at).visibility === "hidden") return null;
    return { clicks, at };
  };
  const headings = [...document.querySelectorAll("h1,h2,h3")];
  /** Zu welchem Portfolio ein Element gehört: die letzte Überschrift davor, die eines nennt. */
  const portfolioOf = (e: Element) =>
    headings
      .filter((h) => h.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING)
      .map((h) => names.find((name) => h.textContent?.includes(name)))
      .filter((name) => name !== undefined)
      .at(-1);
  const found: Seen["found"] = {};
  for (const handle of handles) {
    const text = new RegExp(handle.text);
    for (const e of document.querySelectorAll(handle.selector)) {
      if (!text.test((e.textContent ?? "").replace(/\s+/g, " ").trim())) continue;
      if ((e as HTMLButtonElement).disabled) continue;
      if (handle.portfolio && portfolioOf(e) !== handle.portfolio) continue;
      const way = reach(e);
      if (!way) continue;
      const box = way.at.getBoundingClientRect();
      // Von dort, wo der Link hinführt: Ein Sprungziel (#urteil) erspart das Scrollen.
      const away = Math.max(0, box.top + Math.min(box.height, 44) - bottom, -box.top);
      const screens = Math.ceil(away / innerHeight);
      const clicks = way.clicks + (handle.press ? 1 : 0);
      const best = found[handle.id];
      if (!best || clicks < best.clicks || (clicks === best.clicks && screens < best.screens)) found[handle.id] = { clicks, screens };
    }
  }
  const links = new Map<string, number>();
  for (const a of document.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    const url = new URL(a.href);
    if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) continue;
    const way = reach(a);
    const href = url.pathname + url.search + url.hash;
    if (way) links.set(href, Math.min(links.get(href) ?? 9, way.clicks + 1));
  }
  return { links: [...links].map(([href, clicks]) => ({ href, clicks })), found };
}

/** Eine Art von Seite, damit eine Liste mit hundert Aktien nicht hundert Seiten kostet. */
const kind = (href: string) => {
  const url = new URL(href, "http://x");
  if (!url.pathname.startsWith("/aktie/")) return url.pathname;
  return `/aktie${url.pathname.split("/")[3] ? "/abschluesse" : ""}${url.searchParams.get("ansicht") === "bewertung" ? " Bewertung" : ""}`;
};

/** So viele Seiten einer Art sieht sich die Suche an; bei der Bewertung mehrere, weil erst ein offener Titel „weiter“ zeigt. */
const perKind = (name: string) => (name.endsWith("Bewertung") ? 4 : 1);

/** Weiter als so viele Klicks folgt die Suche keinem Weg. */
const FAR = 3;

/** Kürzester Weg vom Start zu jedem Handgriff, über alle Seiten, die ein Nutzer in wenigen Klicks erreicht. */
async function ways(page: Page): Promise<Map<string, Way>> {
  const best = new Map<string, Way>();
  const queue = [{ href: START, clicks: 0, path: [kind(START)] }];
  const done = new Map<string, number>();
  const enough = (href: string) => (done.get(kind(href)) ?? 0) >= perKind(kind(href));
  while (queue.length > 0) {
    queue.sort((a, b) => a.clicks - b.clicks);
    const here = queue.shift()!;
    if (enough(here.href)) continue;
    done.set(kind(here.href), (done.get(kind(here.href)) ?? 0) + 1);
    const response = await page.goto(BASE + here.href, { waitUntil: "networkidle" });
    if (response?.status() !== 200) throw new Error(`${here.href}: Status ${response?.status()}`);
    // Die Seite kommt gestreamt; bis dahin steht nur der Platzhalter da.
    await page.locator(".skeleton").waitFor({ state: "detached" });
    const seen: Seen = await page.evaluate(look, { handles: [...DAILY], names: Object.values(PORTFOLIOS) });
    for (const [id, { clicks, screens }] of Object.entries(seen.found)) {
      const way = { clicks: here.clicks + clicks, screens, path: here.path };
      const before = best.get(id);
      if (!before || way.clicks < before.clicks || (way.clicks === before.clicks && way.screens < before.screens)) best.set(id, way);
    }
    for (const link of seen.links)
      if (here.clicks + link.clicks <= FAR && !enough(link.href))
        queue.push({ href: link.href, clicks: here.clicks + link.clicks, path: [...here.path, kind(link.href)] });
  }
  return best;
}

async function measure(browser: Browser): Promise<number> {
  let problems = 0;
  for (const viewport of VIEWPORTS) {
    const page = await browser.newPage({ viewport, isMobile: viewport.phone, hasTouch: viewport.phone });
    const best = await ways(page);
    await page.close();
    console.log(`\n${viewport.name}, Start ${START}\n  ${"Handgriff".padEnd(46)} Klicks  Scrollen  Weg`);
    for (const handle of DAILY) {
      const way = best.get(handle.id);
      const problem = overBudget(handle, way, viewport.phone);
      if (problem) problems++;
      const limit = viewport.phone ? handle.screensPhone : handle.screens;
      const clicks = viewport.phone ? handle.clicksPhone : handle.clicks;
      console.log(
        `${problem ? "✗" : "✓"} ${handle.title.padEnd(46)} ${way ? `${way.clicks}/${clicks}` : `–/${clicks}`}     ${way ? `${way.screens}/${limit}` : `–/${limit}`}       ${way?.path.join(" → ") ?? "nicht gefunden"}`,
      );
    }
    const clicks = [...best.values()].reduce((sum, way) => sum + way.clicks, 0);
    const pages = new Set([...best.values()].flatMap((way) => way.path.at(-1)!));
    const missing = DAILY.length - best.size;
    const tooMany = clicks > MAX_DAILY_CLICKS || missing > 0;
    const scattered = pages.size > MAX_DAILY_PAGES;
    problems += Number(tooMany) + Number(scattered);
    console.log(
      `${tooMany ? "✗" : "✓"} Ein ganzer Tag: ${clicks} von höchstens ${MAX_DAILY_CLICKS} Klicks${missing > 0 ? `, ${missing} Handgriffe nicht gefunden` : ""}`,
    );
    console.log(`${scattered ? "✗" : "✓"} Verteilt auf ${pages.size} von höchstens ${MAX_DAILY_PAGES} Seiten: ${[...pages].join(", ")}`);
  }
  return problems;
}

/**
 * Der Tag, einmal wirklich gegangen: bewerten und weiter, eine Order buchen und zurücknehmen, eine übergehen. Nach jedem Auftrag aus der
 * Übersicht muss man wieder an der Karte des Portfolios stehen, sonst zählte der nächste Handgriff von vorn.
 */
async function walk(browser: Browser): Promise<number> {
  const page = await browser.newPage({ viewport: VIEWPORTS[0] });
  let clicks = 0;
  const press = async (what: ReturnType<Page["locator"]>) => {
    await what.first().click();
    clicks++;
  };
  await page.goto(`${BASE}${START}`, { waitUntil: "networkidle" });
  await press(page.locator("main a", { hasText: /bewerten$/ }));
  await page.waitForURL(/ansicht=bewertung/);
  await page.locator("#zahlen-daneben td", { hasText: /^Gewinn je Aktie$/ }).waitFor();
  const before = await page.locator("h1").innerText();
  await press(page.locator("button:visible", { hasText: /^Speichern, weiter/ }));
  await page.waitForURL(/gespeichert=/);
  if ((await page.locator("h1").innerText()) === before) throw new Error(`Nach dem Speichern steht noch ${before} da.`);
  await press(page.locator(".menubar a.menu-link", { hasText: "Portfolios" }));
  const desk = page.locator("section.desk", { has: page.locator("h2", { hasText: PORTFOLIOS.depot }) });
  const back = async (parameter: RegExp) => {
    await page.waitForURL(parameter);
    if (!/^\/portfolio$/.test(new URL(page.url()).pathname)) throw new Error(`Nach dem Auftrag auf ${page.url()} statt in der Übersicht.`);
  };
  await press(desk.locator("details.order summary > span:first-child"));
  await press(desk.locator("button:visible", { hasText: /^Ausgeführt$/ }));
  await back(/auftrag=/);
  await press(desk.locator("button", { hasText: /^Rückgängig$/ }));
  await back(/zurueck=/);
  await press(desk.locator("details.order summary > span:first-child"));
  await press(desk.locator("button:visible", { hasText: /^Übergehen$/ }));
  await back(/auftrag=/);
  await page.close();
  return clicks;
}

stage();
const browser = await chromium.launch({ channel: "chrome" });
let problems = 0;
try {
  problems = await measure(browser);
  if (!args.includes("--messen"))
    console.log(`\nDurchgegangen: bewertet, gebucht, zurückgenommen, übergangen mit ${await walk(browser)} Klicks.`);
} finally {
  await browser.close();
}
console.log(problems === 0 ? "\nDer Alltag passt." : `\n${problems} Überschreitungen.`);
process.exit(problems === 0 ? 0 : 1);
