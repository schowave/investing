// Versuch: Stuft Gemini die Urteilsfaktoren so gut ein wie Jev? Beide bekommen dieselbe Evidence (wie beim Einstufen,
// mit der gespeicherten Recherche, ohne neue Suche). Maßstab sind die gespeicherten Urteile (von Opus oder von Hand).
// Schreibt nichts in die Datenbank; die Einzelheiten mit Begründungen landen als JSON neben INVESTING_DB.
//
// Aufruf: pnpm run einstufer-vergleich                  alle Titel mit Jev-Vorschlägen nach den heutigen Stufen
//         pnpm run einstufer-vergleich IMXI.US NLB.IL   diese Titel
//         Optionen: --laeufe 2 (Gemini mehrmals, für die Stabilität), --jev (Jev mit derselben Evidence neu fragen),
//                   --recherche (frische Recherche mit Gemini statt der gespeicherten; zwischengespeichert je Tag neben
//                   INVESTING_DB, ein zweiter Lauf am selben Tag sucht nicht noch einmal),
//                   GEMINI_MODEL=… (gilt dann auch für --recherche)

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { Database } from "../src/data/db.ts";
import { buildEvidence } from "../src/strategies/rueckflussrendite/judgement/evidence.ts";
import { JUDGED_FACTORS, LEVELS_VERSION, proposalFromScore } from "../src/strategies/rueckflussrendite/judgement/factors.ts";
import type { ReasonedAnswer } from "../src/strategies/rueckflussrendite/judgement/geminiJudge.ts";
import { askGeminiJudge } from "../src/strategies/rueckflussrendite/judgement/geminiJudge.ts";
import { askJev } from "../src/strategies/rueckflussrendite/judgement/jev.ts";
import { gatherContext, questionsFor, researchSubject } from "../src/strategies/rueckflussrendite/judgement/judge.ts";
import { researchCompany } from "../src/strategies/rueckflussrendite/judgement/research.ts";

/** Der Vergleich misst die sechs Urteilsfaktoren jedes Titels; die drei der Finanzwerte (Strategie 6.4) nicht. */
const QUESTIONS = questionsFor(false);

const args = process.argv.slice(2);
const option = (name: string) => {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
};
const runs = Number(option("--laeufe") ?? 2);
const askJevAgain = args.includes("--jev");
const freshResearch = args.includes("--recherche");
const dbPath = process.env.INVESTING_DB ?? "data/investing.sqlite";
const db = new Database(dbPath);
const asOf = new Date().toISOString().slice(0, 10);
// Frische Recherchen je Titel, damit ein zweiter Lauf am selben Tag (etwa mit geänderter Anweisung) nicht neu sucht.
const researchCache = join(dirname(dbPath), `einstufer-recherche-${asOf}.json`);
const researched: Record<string, string> = existsSync(researchCache) ? JSON.parse(readFileSync(researchCache, "utf8")) : {};
if (freshResearch) process.env.RESEARCH_LLM = "gemini";

const named = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--laeufe");
const ids =
  named.length > 0
    ? named
    : db
        .stocks()
        .filter((s) => db.judgement(s.id)?.levelsVersion === LEVELS_VERSION)
        .map((s) => s.id);

type Row = {
  stockId: string;
  factor: string;
  saved: number | null;
  savedNote: string | null;
  jev: number | null;
  jevNew: number | null;
  gemini: number[];
  geminiDetails: (ReasonedAnswer & { value: number })[];
};
const rows: Row[] = [];
const pct = (v: number | null | undefined) => (v === null || v === undefined ? "–" : `${(v * 100).toFixed(1)}`);

for (const id of ids) {
  const stock = db.stock(id);
  if (!stock) {
    console.error(`${id}: unbekannt`);
    continue;
  }
  const stored = db.judgement(id);
  const context = await gatherContext(db, stock, asOf);
  if (freshResearch && researched[id] === undefined) {
    try {
      researched[id] = (await researchCompany(researchSubject(stock, context, asOf))).text;
      writeFileSync(researchCache, JSON.stringify(researched, null, 2));
    } catch (error) {
      console.error(`${id}, Recherche: ${error instanceof Error ? error.message : error}`);
    }
  }
  const research = freshResearch ? (researched[id] ?? null) : (stored?.research ?? null);
  const evidence = buildEvidence({
    stock,
    years: db.fundamentals(id),
    snapshot: context.snapshot,
    research,
    researchedAt: freshResearch
      ? research
        ? asOf
        : null
      : stored?.research
        ? (stored.researchedAt ?? stored.createdAt.slice(0, 10))
        : null,
    market: context.market,
    secFilings: context.filings,
    asOf,
  });
  const manual = new Map(db.manualInputs(id).map((m) => [m.key, m]));
  const jevNew = askJevAgain ? await askJev(evidence, QUESTIONS) : null;
  const geminiRuns = [];
  for (let run = 0; run < runs; run++) {
    try {
      geminiRuns.push(await askGeminiJudge(evidence, QUESTIONS));
    } catch (error) {
      console.error(`${id}, Lauf ${run + 1}: ${error instanceof Error ? error.message : error}`);
    }
  }
  for (const factor of JUDGED_FACTORS) {
    const details = geminiRuns.map((r) => {
      const answer = r.answers[factor]!;
      return { ...answer, value: proposalFromScore(factor, answer.probabilities, answer.confidence).value };
    });
    const jevAnswer = jevNew?.answers[factor];
    rows.push({
      stockId: id,
      factor,
      // Ein übernommener Jev-Vorschlag ist kein unabhängiger Maßstab.
      saved: /^(Jev|Gemini)/.test(manual.get(`risk.${factor}`)?.note ?? "") ? null : (manual.get(`risk.${factor}`)?.value ?? null),
      savedNote: manual.get(`risk.${factor}`)?.note ?? null,
      jev: stored?.levelsVersion === LEVELS_VERSION ? (stored.proposals[factor]?.value ?? null) : null,
      jevNew: jevAnswer ? proposalFromScore(factor, jevAnswer.probabilities, jevAnswer.confidence).value : null,
      gemini: details.map((d) => d.value),
      geminiDetails: details,
    });
  }
  const line = rows
    .filter((r) => r.stockId === id)
    .map((r) => `${r.factor} ${pct(r.saved)}/${pct(r.jevNew ?? r.jev)}/${r.gemini.map(pct).join(",")}`)
    .join("  ");
  console.log(`${id}: ${line}`);
}
db.close();

// Auswertung: mittlere Abweichung vom gespeicherten Urteil in Prozentpunkten, Anteil gleicher Werte (±1 Punkt),
// Stabilität von Gemini (Spanne zwischen den Läufen).
const compared = (pick: (r: Row) => number | null) => {
  const pairs = rows.flatMap((r) => {
    const v = pick(r);
    return r.saved === null || v === null ? [] : [Math.abs(v - r.saved)];
  });
  if (pairs.length === 0) return "–";
  const mean = pairs.reduce((a, b) => a + b, 0) / pairs.length;
  const close = pairs.filter((d) => d <= 0.01).length / pairs.length;
  return `${(mean * 100).toFixed(1)} Pkt. im Mittel, ${(close * 100).toFixed(0)} % gleich (±1 Pkt.), n=${pairs.length}`;
};
const firstGemini = (r: Row) => r.gemini[0] ?? null;
console.log("\nAbweichung vom gespeicherten Urteil:");
console.log(`  Vorschlag (gespeichert): ${compared((r) => r.jev)}`);
if (askJevAgain) console.log(`  Jev (neu):         ${compared((r) => r.jevNew)}`);
console.log(`  Gemini:            ${compared(firstGemini)}`);
for (const factor of JUDGED_FACTORS) {
  const only = (pick: (r: Row) => number | null) => (r: Row) => (r.factor === factor ? pick(r) : null);
  console.log(`  ${factor.padEnd(13)} Jev ${compared(only((r) => r.jevNew ?? r.jev))} | Gemini ${compared(only(firstGemini))}`);
}
const spreads = rows.filter((r) => r.gemini.length > 1).map((r) => Math.max(...r.gemini) - Math.min(...r.gemini));
if (spreads.length > 0) {
  const stable = spreads.filter((s) => s <= 0.01).length / spreads.length;
  console.log(
    `\nStabilität Gemini: ${(stable * 100).toFixed(0)} % der Faktoren in allen Läufen gleich (±1 Pkt.), größte Spanne ${pct(Math.max(...spreads))} Pkt.`,
  );
}
const out = join(dirname(dbPath), `einstufer-vergleich-${asOf}${freshResearch ? "-recherche" : ""}.json`);
writeFileSync(out, JSON.stringify({ asOf, runs, freshResearch, rows }, null, 2));
console.log(`\nEinzelheiten mit Begründungen: ${out}`);
