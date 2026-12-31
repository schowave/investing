// Prüft jede Seite der Anwendung im Browser gegen feste Regeln, am Rechner (1440 × 900) und am Telefon (390 × 844), und
// listet die Verstöße. Aufruf über `mise run ui:audit` (startet den Entwicklungsserver gegen eine Kopie der Datenbank) oder
// direkt gegen einen laufenden Server: `node scripts/ui-audit.ts --url http://localhost:3123`.
//
// Regeln (Gründe in docs/SPEZIFIKATION.md 6, „Prüfung der Oberfläche“):
//   status     jede Seite antwortet mit 200
//   text       kein NaN, undefined, null, Infinity oder [object Object] im sichtbaren Text
//   minus      negative Zahlen mit „−“, nicht mit Bindestrich
//   dezimal    Zahlen mit Komma, nicht „2.85 %“
//   ueberlauf  am Telefon läuft die Seite nicht seitlich über (Tabellen scrollen in `.scroll`)
//   schrift    Eingabefelder am Telefon mit mindestens 16 px (sonst zoomt Safari)
//   tippen     am Telefon Knöpfe und Felder mindestens 44 px hoch, alles Antippbare mindestens 24 px (WCAG 2.5.8);
//              Links im Fließtext und in Tabellenzellen ausgenommen
//   laenge     sichtbare Textblöcke höchstens 140 Zeichen; Erklärungen gehören hinter das „?“ (help.tsx). Lesetexte
//              (Dokumente, Szenarien, Was ist neu) tragen `data-lesetext` und sind frei

import { chromium, type Page } from "playwright-core";
import { Database } from "../src/data/db.ts";

const args = process.argv.slice(2);
const BASE = args[args.indexOf("--url") + 1] && args.includes("--url") ? args[args.indexOf("--url") + 1]! : "http://localhost:3123";
const MAX_TEXT = 140;

const VIEWPORTS = [
  { name: "Rechner", width: 1440, height: 900, phone: false },
  { name: "Telefon", width: 390, height: 844, phone: true },
] as const;

/** Seiten mit Beispielen aus der Datenbank: ein Titel der Watchlist, ein gehaltener, jedes Portfolio. */
function routes(): string[] {
  const db = new Database(process.env.INVESTING_DB ?? "data/investing.sqlite");
  const watched = db.stocks()[0]?.id;
  const held = [...db.heldStockIds()][0];
  const portfolios = db.portfolios().map((p) => p.id);
  const comdirect = db.portfolios().find((p) => p.source === "comdirect")?.id;
  const stocks = [...new Set([watched, held].filter((id): id is string => id !== undefined))];
  return [
    "/",
    "/vorrat",
    "/vorrat/maerkte",
    "/portfolio",
    "/portfolio?neu=1",
    ...portfolios.flatMap((id) =>
      ["", "?ansicht=entwicklung", "?ansicht=bestand", "?ansicht=einstellungen"].map((tab) => `/portfolio/${id}${tab}`),
    ),
    ...(comdirect ? [`/portfolio/${comdirect}/comdirect`] : []),
    ...stocks.flatMap((id) => [`/aktie/${id}`, `/aktie/${id}?ansicht=bewertung`]),
    ...(stocks[0] ? [`/aktie/${stocks[0]}/abschluesse`] : []),
    "/abgleich",
    "/konto",
    "/nutzer",
    "/einstellungen",
    "/neu",
    "/strategie",
    "/strategie/szenarien",
    "/strategie/aenderungen",
  ];
}

interface Finding {
  rule: string;
  detail: string;
}

/** Läuft im Browser: misst die Seite und gibt die Verstöße zurück. */
function measure({ phone, maxText }: { phone: boolean; maxText: number }): Finding[] {
  const found: Finding[] = [];
  const skipText = "script,style,svg,details:not([open]),.help-body,table,pre,.prose,select,option,textarea,code";
  const visible = (e: Element) => {
    const b = e.getBoundingClientRect();
    return b.width > 0 && b.height > 0 && getComputedStyle(e).visibility !== "hidden";
  };

  // Text der Seite ohne Skripte und ohne zugeklappte Erklärungen.
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const blocks = new Map<Element, string>();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const parent = node.parentElement;
    if (!parent || parent.closest("script,style,svg,details:not([open])") || !visible(parent)) continue;
    const text = node.textContent ?? "";
    for (const bad of text.match(/\b(NaN|undefined|null|Infinity)\b|\[object Object\]/g) ?? [])
      found.push({ rule: "text", detail: `„${bad}“ in „${text.trim().slice(0, 60)}“` });
    for (const bad of text.match(/(?<![\w\d.,/–-])-\d[\d.,]*\s?(%|€|\$|Pp\b|Punkte)/g) ?? [])
      found.push({ rule: "minus", detail: `„${bad}“ in „${text.trim().slice(0, 60)}“` });
    for (const bad of text.match(/(?<![\d.])\d+\.\d{1,2}(?![\d.])\s?(%|€|je Aktie)/g) ?? [])
      found.push({ rule: "dezimal", detail: `„${bad}“ in „${text.trim().slice(0, 60)}“` });
    if (parent.closest(skipText)) continue;
    const block = parent.closest("p,li,dd,div,span,small,h1,h2,h3,label,a,button,summary") ?? parent;
    blocks.set(block, (blocks.get(block) ?? "") + text);
  }
  for (const [block, text] of blocks) {
    const clean = text.replace(/\s+/g, " ").trim();
    if (clean.length > maxText && !block.closest("[data-lesetext]"))
      found.push({ rule: "laenge", detail: `${clean.length} Zeichen: „${clean.slice(0, 90)}…“` });
  }

  if (!phone) return found;

  const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  if (overflow > 1) found.push({ rule: "ueberlauf", detail: `${overflow} px breiter als der Bildschirm` });

  const name = (e: Element) =>
    `${e.tagName.toLowerCase()} „${((e as HTMLElement).innerText || e.getAttribute("aria-label") || (e as HTMLInputElement).name || "").trim().slice(0, 30)}“`;
  for (const e of document.querySelectorAll("input:not([type=checkbox]):not([type=radio]):not([type=hidden]),select,textarea")) {
    if (!visible(e)) continue;
    const size = parseFloat(getComputedStyle(e).fontSize);
    if (size < 16) found.push({ rule: "schrift", detail: `${name(e)}: ${size} px` });
  }

  // Treffhöhe: das Element, sein ::after (unsichtbar vergrößerte Fläche) oder ein umgebendes Label mit Klasse „hit“.
  const hitHeight = (e: Element) => {
    let height = e.getBoundingClientRect().height;
    const after = getComputedStyle(e, "::after");
    if (after.content !== "none" && after.position === "absolute") {
      height -= (parseFloat(after.top) || 0) + (parseFloat(after.bottom) || 0);
    }
    const label = e.closest("label");
    if (label) height = Math.max(height, label.getBoundingClientRect().height);
    return height;
  };
  for (const e of document.querySelectorAll("a[href],button,input:not([type=hidden]),select,summary")) {
    if (!visible(e) || e.closest("p,li,dd,td,small,.meta,.notice,.hint,.prose,.help-body,nav.tabbar")) continue;
    const height = hitHeight(e);
    const control = e.matches("button,input:not([type=checkbox]):not([type=radio]),select");
    const need = control ? 44 : 24;
    if (height < need - 0.5) found.push({ rule: "tippen", detail: `${name(e)}: ${Math.round(height)} px, nötig ${need}` });
  }
  return found;
}

async function audit(page: Page, path: string, phone: boolean): Promise<Finding[]> {
  const response = await page.goto(BASE + path, { waitUntil: "networkidle" });
  const status = response?.status() ?? 0;
  if (status !== 200) return [{ rule: "status", detail: `Status ${status}` }];
  return page.evaluate(measure, { phone, maxText: MAX_TEXT });
}

const browser = await chromium.launch({ channel: "chrome" });
let total = 0;
try {
  for (const viewport of VIEWPORTS) {
    const page = await browser.newPage({ viewport, deviceScaleFactor: 1, isMobile: viewport.phone, hasTouch: viewport.phone });
    for (const path of routes()) {
      const findings = await audit(page, path, viewport.phone);
      // Gleiche Befunde einer Seite einmal zählen (eine Tabelle mit hundert Kästchen ist ein Befund).
      const unique = [...new Map(findings.map((f) => [`${f.rule}|${f.detail}`, f])).values()];
      if (unique.length === 0) continue;
      total += unique.length;
      console.log(`\n${viewport.name}  ${path}`);
      for (const f of unique.slice(0, 12)) console.log(`  ${f.rule.padEnd(10)} ${f.detail}`);
      if (unique.length > 12) console.log(`  … und ${unique.length - 12} weitere`);
    }
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(total === 0 ? "\nKeine Verstöße." : `\n${total} Verstöße.`);
process.exit(total === 0 ? 0 : 1);
