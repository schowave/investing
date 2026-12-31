// Was der Reiter Bewertung je Urteilsfaktor zeigt (Szenarien C1–C8 der Aktienseite): geltender Wert mit Herkunft und Stufe
// in Worten, der Vorschlag des Einstufers mit Begründung, Belegen und Stufenleiter, der passende Abschnitt der Recherche und ob
// der Faktor Aufmerksamkeit braucht. Dazu, was den Risikowert treibt. Reine Funktionen, damit die Entwürfe dieselben Daten zeigen.

import type { FactorProposal, JudgedFactor } from "../../../strategies/rueckflussrendite/judgement/factors.ts";
import { sectionStart } from "../../../strategies/rueckflussrendite/judgement/researchHeading.ts";

/** Ab dieser Sicherheit und ohne Abzug gilt ein Vorschlag als sicher (Vorgabe 20.12.2026); er steht dann zugeklappt. */
export const SAFE_CONFIDENCE = 0.7;

/** Stufe eines Faktors: Abzug als Anteil und deutsche Kurzfassung (guide.ts). */
export interface LevelText {
  value: number;
  text: string;
}

/** Die Stufe, die einem Wert am nächsten liegt; bei gleichem Abstand die mildere (kleinerer Abzug). */
export function nearestLevel(levels: readonly LevelText[], value: number): LevelText | null {
  let best: LevelText | null = null;
  for (const level of levels) {
    if (best === null || Math.abs(level.value - value) < Math.abs(best.value - value) - 1e-12) best = level;
  }
  return best;
}

/**
 * Abschnitte der Recherche je Faktor: Die Recherche gliedert sich in „1. Branche“ bis „6. Aktuelle Lage“, bei Finanzwerten
 * dazu „7. Kapital und Effizienz“ für die drei Faktoren aus Strategie 6.4 (research.ts).
 */
const SECTIONS_OF: Record<JudgedFactor, readonly number[]> = {
  sector: [1],
  management: [3],
  // Ein Urteil über das Gesamtbild: Prognosen, Abhängigkeiten, aktuelle Lage, zuletzt die Stellung im Wettbewerb.
  forecast: [4, 5, 6, 2],
  financing: [7],
  returnOnCapital: [7],
  ebitMargin: [7],
};

/** Text der Recherche zu einem Faktor, ohne die Überschriften; `null`, wenn die Recherche keinen seiner Abschnitte hat. */
export function researchSection(research: string | null, factor: JudgedFactor): string | null {
  if (!research) return null;
  const texts = SECTIONS_OF[factor].map((number) => sectionText(research, number)).filter((text) => text !== null);
  return texts.length > 0 ? texts.join("\n\n") : null;
}

function sectionText(research: string, number: number): string | null {
  const lines = research.split("\n");
  const start = lines.findIndex((line) => sectionStart(number).test(line));
  if (start < 0) return null;
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => sectionStart().test(line));
  const text = (end < 0 ? rest : rest.slice(0, end)).join("\n").trim();
  return text === "" ? null : text;
}

/** Eine Änderung des Werts von Hand: Wert (leer: gelöscht), wer ihn gesetzt hat, Notiz und Tag. */
export interface HistoryEntry {
  value: number | null;
  origin: string;
  note: string;
  date: string;
}

export interface FactorView {
  factor: JudgedFactor;
  /** Geltender Wert; `undefined`, solange der Faktor offen ist. */
  value: number | undefined;
  /** Wer den geltenden Wert gesetzt hat (Opus, Gemini, von Hand …); `null` ohne Wert. */
  origin: string | null;
  /** Notiz zum geltenden Wert und ihr Tag. */
  note: string | null;
  setOn: string | null;
  /** Stufe des geltenden Werts in Worten. */
  level: LevelText | null;
  proposal: (FactorProposal & { level: LevelText | null }) | null;
  /** Alle Stufen des Faktors, auch ohne Vorschlag: Gerade dann braucht man sie. Wahrscheinlichkeiten nur vom Einstufer. */
  ladder: (LevelText & { probability: number | null })[];
  /** Abschnitt der Recherche zum Faktor. */
  research: string | null;
  /** Frühere und heutige Werte von Hand, jüngster zuerst; `value` leer heißt gelöscht (C7). */
  history: HistoryEntry[];
  /** Sicherer Vorschlag ohne Abzug; solche stehen zugeklappt und lassen sich gesammelt übernehmen (C3, C4). */
  safe: boolean;
  /** Der geltende Wert weicht vom Vorschlag ab (C5). */
  deviates: boolean;
}

/** Daten je Urteilsfaktor; Reihenfolge: was Aufmerksamkeit braucht zuerst (offen und unsicher, dann Abzug), sichere zuletzt. */
export function factorViews(args: {
  factors: readonly JudgedFactor[];
  values: Partial<Record<JudgedFactor, number>>;
  sources: Partial<Record<JudgedFactor, { origin: string; note: string; date: string }>>;
  proposals: Partial<Record<JudgedFactor, FactorProposal>>;
  levels: Record<JudgedFactor, readonly LevelText[]>;
  research: string | null;
  history?: Partial<Record<JudgedFactor, HistoryEntry[]>>;
}): FactorView[] {
  const views = args.factors.map((factor): FactorView => {
    const value = args.values[factor];
    const source = args.sources[factor];
    const proposal = args.proposals[factor];
    const levels = args.levels[factor];
    const probabilities = proposal?.probabilities ?? {};
    const hasProbabilities = Object.keys(probabilities).length > 0;
    return {
      factor,
      value,
      origin: value === undefined ? null : (source?.origin ?? "Zahlen"),
      note: source?.note || null,
      setOn: source?.date ?? null,
      level: value === undefined ? null : nearestLevel(levels, value),
      proposal: proposal
        ? {
            ...proposal,
            level: nearestLevel(levels, proposal.value),
          }
        : null,
      ladder: levels.map((level, index) => ({ ...level, probability: hasProbabilities ? (probabilities[String(index)] ?? 0) : null })),
      research: researchSection(args.research, factor),
      history: args.history?.[factor] ?? [],
      safe: proposal !== undefined && proposal.confidence >= SAFE_CONFIDENCE && proposal.value <= 0,
      deviates: proposal !== undefined && value !== undefined && Math.abs(proposal.value - value) > 1e-9,
    };
  });
  const weight = (view: FactorView) =>
    (view.safe ? 0 : 4) + (view.value === undefined ? 2 : 0) + ((view.proposal?.value ?? view.value ?? 0) > 0 ? 1 : 0);
  return views
    .map((view, index) => ({ view, index }))
    .sort((a, b) => weight(b.view) - weight(a.view) || a.index - b.index)
    .map(({ view }) => view);
}

/** Beitrag je Risikofaktor zum Risikowert, größter zuerst, ohne Faktoren mit 0 (C8). Ersatzabzüge zählen mit und sind markiert. */
export function riskDrivers<Id extends string>(
  ids: readonly Id[],
  values: Partial<Record<Id, number>>,
  standIns: Partial<Record<Id, number>>,
): { id: Id; value: number; standIn: boolean }[] {
  return ids
    .map((id) => {
      const value = values[id];
      return value !== undefined ? { id, value, standIn: false } : { id, value: standIns[id] ?? 0, standIn: standIns[id] !== undefined };
    })
    .filter((driver) => driver.value !== 0)
    .sort((a, b) => b.value - a.value);
}

/** Ist jeder Urteilsfaktor gesetzt, zeigt die Bewertung eine knappe Liste zum Prüfen statt Karten zum Abarbeiten. */
export const allSet = (views: readonly FactorView[]): boolean => views.every((view) => view.value !== undefined);

/**
 * Karten mit aufgeklappter Grundlage (Vorgabe 20.12.2026): offene Faktoren mit unsicherem Vorschlag; gibt es keinen, nur der
 * erste offene Faktor, der Aufmerksamkeit braucht. Ist alles gesetzt, keiner.
 */
export function openBases(views: readonly FactorView[], attention: (view: FactorView) => boolean): Set<JudgedFactor> {
  const open = views.filter((view) => view.value === undefined && attention(view));
  const unsure = open.filter((view) => view.proposal && view.proposal.confidence < SAFE_CONFIDENCE);
  return new Set((unsure.length > 0 ? unsure : open.slice(0, 1)).map((view) => view.factor));
}

/** Eine Zeile im Verlauf eines Faktors: ein Wert von Hand (leer: gelöscht) oder der Vorschlag des Einstufers. */
export type HistoryLine = ({ kind: "input" } & HistoryEntry) | { kind: "proposal"; date: string; value: number; confidence: number };

/**
 * Verlauf je Faktor (C7), jüngster zuerst: die Werte von Hand und der Vorschlag des Einstufers vom Tag `judgedOn`. Ohne Zeile
 * im Verlauf (ein Wert von vor der Tabelle) steht der geltende Wert mit seinem Tag. Am selben Tag steht der Wert von Hand über
 * dem Vorschlag, aus dem er meist hervorging.
 */
export function historyLines(view: FactorView, judgedOn: string | null): HistoryLine[] {
  const lines: HistoryLine[] = view.history.map((entry) => ({ kind: "input", ...entry }));
  if (lines.length === 0 && view.value !== undefined) {
    lines.push({ kind: "input", value: view.value, origin: view.origin ?? "", note: view.note ?? "", date: view.setOn ?? "" });
  }
  if (view.proposal) {
    lines.push({ kind: "proposal", date: judgedOn ?? "", value: view.proposal.value, confidence: view.proposal.confidence });
  }
  const rank = (line: HistoryLine) => (line.kind === "proposal" ? 1 : 0);
  return lines
    .map((line, index) => ({ line, index }))
    .sort((a, b) => b.line.date.localeCompare(a.line.date) || rank(a.line) - rank(b.line) || a.index - b.index)
    .map(({ line }) => line);
}
