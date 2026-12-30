#!/usr/bin/env node
// Liest Portfolio, Handelshistorie und Kommentare eines fremden wikifolios aus dem angemeldeten, sichtbaren Chrome
// (chrome-devtools-axi). Nur lesend, im Tempo eines Lesers; Ablauf und Grenzen stehen in SKILL.md daneben.

import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

/** Abstand zwischen zwei Abrufen. Mit 0,7 s antwortete wikifolio nach 37 Seiten mit 429, mit 4 s nicht mehr. */
const GAP_MS = 4000;
/** Wartezeit nach einer 429, bevor es weitergeht. */
const BACKOFF_MS = 180_000;
const MAX_BACKOFFS = 3;
/** Seiten je Aufruf im Browser: hält einen Aufruf unter einer Minute. */
const PAGES_PER_CALL = 8;
const MAX_FEED_PAGES = 200;

const args = process.argv.slice(2);
const symbol = args.find((a) => !a.startsWith("--"))?.toLowerCase();
const option = (name) => {
  const at = args.indexOf(`--${name}`);
  return at >= 0 ? args[at + 1] : undefined;
};
if (!symbol || !/^wf[a-z0-9]{1,12}$/.test(symbol)) {
  console.error("Aufruf: node abholen.mjs <symbol> [--seit JJJJ-MM-TT] [--nur portfolio,trades,kommentare] [--aus <ordner>]");
  process.exit(1);
}
const since = option("seit");
if (since && !/^\d{4}-\d{2}-\d{2}$/.test(since)) {
  console.error("--seit erwartet ein Datum als JJJJ-MM-TT");
  process.exit(1);
}
const outDir = option("aus") ?? join("data", "wikifolio", symbol);
const PARTS = ["portfolio", "trades", "kommentare"];
const only = option("nur")?.split(",") ?? PARTS;
if (only.some((part) => !PARTS.includes(part))) {
  console.error(`--nur erwartet eine Auswahl aus ${PARTS.join(",")}`);
  process.exit(1);
}

const env = {
  ...process.env,
  CHROME_DEVTOOLS_AXI_HEADED: "1",
  CHROME_DEVTOOLS_AXI_SESSION: "wikifolio",
  CHROME_DEVTOOLS_AXI_USER_DATA_DIR: process.env.WIKIFOLIO_CHROME_PROFILE ?? join(homedir(), ".cache", "wikifolio-chrome-profile"),
};

function axi(...commandArgs) {
  return execFileSync("chrome-devtools-axi", commandArgs, { env, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 240_000 });
}

/** Führt eine Funktion im Tab aus; sie gibt `JSON.stringify(...)` zurück, das Werkzeug verpackt das noch einmal. */
function inPage(body) {
  const line = axi("eval", "--full", `(async()=>{${body}})()`)
    .split("\n")
    .find((l) => l.startsWith("result:"));
  if (!line) throw new Error("Der Browser hat kein Ergebnis geliefert");
  let value = JSON.parse(line.slice("result:".length).trim());
  while (typeof value === "string") value = JSON.parse(value);
  return value;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const IN_PAGE_HELPERS = `
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  const get = async (path) => {
    const r = await fetch(path + (path.includes("?") ? "&" : "?") + "country=de&language=de");
    return { status: r.status, body: r.ok ? await r.json() : null };
  };`;

/** Ruft `step` auf, bis es `done` meldet; nach einer 429 wird gewartet, nach jeder anderen Ablehnung abgebrochen. */
async function paced(what, step) {
  let backoffs = 0;
  for (;;) {
    const answer = step();
    if (answer.status === 429) {
      backoffs++;
      if (backoffs > MAX_BACKOFFS) throw new Error(`${what}: wikifolio bremst weiter (429), abgebrochen`);
      console.error(`${what}: 429, warte ${BACKOFF_MS / 1000} s (${backoffs}/${MAX_BACKOFFS})`);
      await sleep(BACKOFF_MS);
      continue;
    }
    if (answer.status !== 200) throw new Error(`${what}: HTTP ${answer.status}, abgebrochen`);
    if (answer.done) return;
    await sleep(GAP_MS);
  }
}

axi("open", `https://www.wikifolio.com/de/de/w/${symbol}`);
const page = inPage(`${IN_PAGE_HELPERS}
  const next = document.getElementById("__NEXT_DATA__");
  const wikifolio = next ? JSON.parse(next.textContent).props?.pageProps?.data?.wikifolio : null;
  if (!wikifolio?.id) return JSON.stringify({ title: document.title, text: document.body.innerText.slice(0, 200) });
  const portfolio = await get("/api/wikifolio/${symbol}/portfolio");
  return JSON.stringify({ id: wikifolio.id, name: wikifolio.shortDescription ?? wikifolio.fullName, portfolio });`);

if (!page.id) {
  console.error(`Die Seite des wikifolios kam nicht an: ${page.title} – ${page.text}`);
  process.exit(2);
}
if (page.portfolio.status === 401 || page.portfolio.status === 403) {
  console.error("Nicht angemeldet: bitte im offenen Chrome-Fenster bei wikifolio anmelden und den Befehl wiederholen.");
  process.exit(2);
}
if (page.portfolio.status !== 200) {
  console.error(`Portfolio: HTTP ${page.portfolio.status}`);
  process.exit(2);
}

mkdirSync(outDir, { recursive: true });
const write = (name, text) => writeFileSync(join(outDir, name), text);
if (only.includes("portfolio")) {
  write("portfolio.json", `${JSON.stringify({ fetchedAt: new Date().toISOString(), symbol, ...page.portfolio.body }, null, 2)}\n`);
  console.error(`${page.name ?? symbol}: Portfolio gelesen`);
}

if (only.includes("trades")) {
  // Handelshistorie, neueste zuerst; `--seit` beendet das Blättern, sobald eine Seite vollständig davor liegt.
  const orders = [];
  let nextPage = 0;
  let pageCount = 1;
  await sleep(GAP_MS);
  await paced("Handelshistorie", () => {
    const answer = inPage(`${IN_PAGE_HELPERS}
      const pages = [];
      let pageCount = ${pageCount};
      for (let p = ${nextPage}; p < Math.min(${nextPage} + ${PAGES_PER_CALL}, pageCount); p++) {
        const r = await get("/api/wikifolio/${page.id}/tradehistory?page=" + p + "&pagesize=10");
        if (r.status !== 200) return JSON.stringify({ status: r.status, pages, pageCount });
        pageCount = r.body.tradeHistory.pageCount;
        pages.push(r.body.tradeHistory.orders);
        await pause(${GAP_MS});
      }
      return JSON.stringify({ status: 200, pages, pageCount });`);
    pageCount = answer.pageCount;
    for (const list of answer.pages) orders.push(...list);
    nextPage += answer.pages.length;
    console.error(`Handelshistorie: Seite ${nextPage} von ${pageCount}`);
    const oldest = orders.at(-1)?.executionDate?.slice(0, 10);
    const reachedSince = since !== undefined && oldest !== undefined && oldest < since;
    return { status: answer.status, done: answer.status === 200 && (nextPage >= pageCount || reachedSince) };
  });
  const trades = since ? orders.filter((o) => o.executionDate.slice(0, 10) >= since) : orders;
  write("trades.json", `${JSON.stringify(trades, null, 2)}\n`);
  const csvCell = (value) => (value === null || value === undefined ? "" : String(value).replaceAll(";", ","));
  write(
    "trades.csv",
    [
      "ausgefuehrt;isin;name;art;kurs_eur;performance;gewicht;kapitalmassnahme;betrag",
      ...trades.map((o) =>
        [o.executionDate, o.isin, o.name, o.orderType, o.executionPrice, o.performance, o.weightage, o.corporateActionType, o.cash]
          .map(csvCell)
          .join(";"),
      ),
    ].join("\n"),
  );
  console.error(`Handelshistorie: ${trades.length} Zeilen`);
}

if (only.includes("kommentare")) {
  // Kommentare des Traders, neueste zuerst, eine Seite je Abruf.
  const comments = [];
  let feedPage = 1;
  await paced("Kommentare", () => {
    const answer = inPage(`${IN_PAGE_HELPERS}
      const r = await get("/api/v3/feed/wikifolio?feedtype=9&wikifolioid=${page.id}&page=${feedPage}");
      if (r.status !== 200) return JSON.stringify({ status: r.status, items: [] });
      const strip = (html) => { const d = document.createElement("div"); d.innerHTML = html; return d.innerText.trim(); };
      const items = (r.body.data?.results ?? []).map((item) => ({
        id: item.id,
        date: item.displayDate,
        type: item.contentType,
        text: item.content.filter((c) => c.type === "richtext").map((c) => strip(c.body.text)).join("\\n\\n"),
        isins: item.content.flatMap((c) => (c.body?.isin ? [c.body.isin] : [])),
      }));
      return JSON.stringify({ status: 200, items });`);
    comments.push(...answer.items);
    feedPage++;
    const oldest = comments.at(-1)?.date?.slice(0, 10);
    const reachedSince = since !== undefined && oldest !== undefined && oldest < since;
    return { status: answer.status, done: answer.items.length === 0 || reachedSince || feedPage > MAX_FEED_PAGES };
  });
  const feed = comments.filter((c) => c.text !== "" && (since === undefined || c.date.slice(0, 10) >= since));
  write("feed.json", `${JSON.stringify(feed, null, 2)}\n`);
  console.error(`Kommentare: ${feed.length} Einträge`);
}
console.log(outDir);
