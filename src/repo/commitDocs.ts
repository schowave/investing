// Prüfung beim Commit (Hook `commit-msg`, Spezifikation 1): Wer Regel-Code ändert, zieht die Dokumente nach oder sagt
// ausdrücklich, dass die Änderung ohne Wirkung ist. Inhaltlich prüfen `strategyDocument.test.ts`, `strategyImprint.test.ts` und
// `src/strategies/index.test.ts`; dieser Hook erinnert an das, was ein Test nicht sehen kann: ob das Dokument der Strategie oder
// SPEZIFIKATION.md mitgeändert wurde und ob die Commit-Nachricht die Kennzahlen des Rückblicks nennt.
//
// Die Rückflussrendite hat ihre Dokumente unter docs/ (STRATEGIE.md, STRATEGIE-AENDERUNGEN.md) und ihre Version in
// valuation/run.ts. Jede weitere Strategie hat einen Ordner `src/strategies/<id>/` (Code, `export const VERSION`, Abdrücke in
// `imprints/`) und `docs/strategien/<id>/` (STRATEGIE.md, AENDERUNGEN.md); für sie gelten dieselben Regeln je Ordner.
// Szenarien liegen für jede Strategie in `docs/strategien/<id>/szenarien/`: Eine Regeländerung mit Wirkung und jede neue Version
// bringt ein geändertes oder neues Szenario mit, damit die Seite „Szenarien“ zeigt, was jetzt gilt.

interface StagedFile {
  path: string;
  /** Status aus `git diff --name-status`: A, M, D … */
  status: string;
}

export interface CommitInput {
  files: readonly StagedFile[];
  message: string;
  /** Neuer Wert von `STRATEGY_VERSION`, wenn der Commit ihn ändert; sonst `null`. */
  newVersion: string | null;
  /** Neue `VERSION` je weiterer Strategie (Kennung des Ordners), wenn der Commit sie ändert. */
  strategyVersions?: Readonly<Record<string, string>>;
  /** Kommentarzeichen von Git (`core.commentChar`), Standard `#`. */
  commentChar?: string;
  /** Der Commit schließt einen Merge ab (`MERGE_HEAD` vorhanden). */
  merge?: boolean;
}

/** Kennzeichnung im Commit für Änderungen am Regel-Code ohne Wirkung auf das Zielportfolio. */
export const NO_EFFECT_TRAILER = "Strategie: ohne Wirkung";

const STRATEGY = "docs/STRATEGIE.md";
const SPECIFICATION = "docs/SPEZIFIKATION.md";
const CHANGELOG = "docs/STRATEGIE-AENDERUNGEN.md";

/** Code, dessen Regeln in STRATEGIE.md stehen: Rechenmodell, Urteilsstufen, Auswahl, Profile, Bestand gegen Ziel. */
const STRATEGY_CODE = [
  /^src\/calc\//,
  /^src\/judgement\/factors\.ts$/,
  /^src\/valuation\/(valuation|run|universe|review|ranking|portfolioRun|portfolioView)\.ts$/,
  /^src\/strategies\/rueckflussrendite\//,
];

/** Code, den alle Strategien teilen (Verzeichnis, Schnittstelle, Profil mit Hürde, Rangliste): wirkt auf jede Strategie. */
const SHARED_STRATEGY_CODE = [/^src\/strategies\/(index|strategy|ranking)\.ts$/];
const ANY_STRATEGY_DOCUMENT = /^docs\/(STRATEGIE\.md|strategien\/[a-z0-9-]+\/STRATEGIE\.md)$/;
const ANY_SCENARIO = /^docs\/strategien\/[a-z0-9-]+\/szenarien\/.+\.feature$/;

/** Werkzeuge, die in SPEZIFIKATION.md beschrieben sind (Rückblick, Vorwärtsprotokoll); eines der beiden Dokumente genügt. */
const TOOL_CODE = [/^src\/backtest\//, /^src\/valuation\/(forwardLog|forwardReport)\.ts$/, /^scripts\/(backtest|forward)\.ts$/];

/** Kennzahlen aus dem Rückblick, die eine neue Version in der Commit-Nachricht nennt (AGENTS.md). */
const BACKTEST_FIGURES = ["Median", "besser", "Güte", "Umschlag", "Rückgang"];

const IMPRINT = /^src\/valuation\/imprints\/strategie-.+\.json$/;
const imprintOf = (version: string) => `src/valuation/imprints/strategie-${version}.json`;

/** Code einer weiteren Strategie: alles im Ordner außer Tests und Abdrücken; Gruppe 1 ist die Kennung. */
const OWN_STRATEGY_CODE = /^src\/strategies\/(?!rueckflussrendite\/)([a-z0-9-]+)\/(?!imprints\/)/;
const OWN_IMPRINT = /^src\/strategies\/([a-z0-9-]+)\/imprints\/strategie-.+\.json$/;
const ownDocument = (id: string) => `docs/strategien/${id}/STRATEGIE.md`;
const ownChangelog = (id: string) => `docs/strategien/${id}/AENDERUNGEN.md`;
const ownImprintOf = (id: string, version: string) => `src/strategies/${id}/imprints/strategie-${version}.json`;
/** Szenarien einer Strategie (Gherkin), auch der Rückflussrendite. */
const scenarioDir = (id: string) => `docs/strategien/${id}/szenarien/`;
const RUECKFLUSS = "rueckflussrendite";

/** Kennung der weiteren Strategie, zu deren Regel-Code der Pfad gehört; `null` sonst. */
export function ownStrategyOf(path: string): string | null {
  return /\.test\.ts$/.test(path) ? null : (OWN_STRATEGY_CODE.exec(path)?.[1] ?? null);
}

const matches = (patterns: readonly RegExp[], path: string) => !/\.test\.ts$/.test(path) && patterns.some((p) => p.test(path));

export function isStrategyCode(path: string): boolean {
  return matches(STRATEGY_CODE, path);
}

export function isToolCode(path: string): boolean {
  return matches(TOOL_CODE, path);
}

/** Nachricht ohne Kommentarzeilen, wie Git sie speichert. */
function withoutComments(message: string, commentChar: string): string {
  const scissors = message.indexOf(`${commentChar} ------------------------ >8 ------------------------`);
  return (scissors >= 0 ? message.slice(0, scissors) : message)
    .split("\n")
    .filter((line) => !line.startsWith(commentChar))
    .join("\n");
}

/** Gründe, warum der Commit so nicht durchgeht; leer, wenn alles passt. */
export function commitProblems({
  files,
  message,
  newVersion,
  strategyVersions = {},
  commentChar = "#",
  merge = false,
}: CommitInput): string[] {
  const text = withoutComments(message, commentChar);
  // Merges übernehmen geprüfte Commits; fixup!/squash! werden mit ihrem Ziel zusammengelegt.
  if (merge || /^(fixup|squash)! /.test(text.trimStart())) return [];
  const noEffect = text.split("\n").some((line) => line.trim().startsWith(NO_EFFECT_TRAILER));
  const paths = new Set(files.map((f) => f.path));
  const problems: string[] = [];
  const exemption = `oder, wenn die Änderung ohne Wirkung auf Regeln und Werkzeuge ist, eine Zeile „${NO_EFFECT_TRAILER}“ in die Nachricht.`;

  const strategyCode = files.filter((f) => isStrategyCode(f.path)).map((f) => f.path);
  if (strategyCode.length > 0 && !paths.has(STRATEGY) && !noEffect)
    problems.push(`Regel-Code geändert (${strategyCode.join(", ")}), aber nicht ${STRATEGY}. Strategie nachziehen ${exemption}`);

  const toolCode = files.filter((f) => isToolCode(f.path)).map((f) => f.path);
  if (toolCode.length > 0 && !paths.has(STRATEGY) && !paths.has(SPECIFICATION) && !noEffect)
    problems.push(`Werkzeug geändert (${toolCode.join(", ")}), aber weder ${STRATEGY} noch ${SPECIFICATION}. Nachziehen ${exemption}`);

  const sharedCode = files.filter((f) => matches(SHARED_STRATEGY_CODE, f.path)).map((f) => f.path);
  if (sharedCode.length > 0 && !noEffect) {
    if (!files.some((f) => ANY_STRATEGY_DOCUMENT.test(f.path)))
      problems.push(
        `Gemeinsamer Code der Strategien geändert (${sharedCode.join(", ")}), aber kein Strategie-Dokument. Die betroffenen ` +
          `Dokumente nachziehen ${exemption}`,
      );
    if (!files.some((f) => ANY_SCENARIO.test(f.path)))
      problems.push(
        `Gemeinsamer Code der Strategien geändert (${sharedCode.join(", ")}), aber kein Szenario in docs/strategien/*/szenarien/. ` +
          `Ein Szenario ergänzen oder anpassen, das die Änderung zeigt, ${exemption}`,
      );
  }

  const byStrategy = new Map<string, string[]>();
  for (const f of files) {
    const id = ownStrategyOf(f.path);
    if (id) byStrategy.set(id, [...(byStrategy.get(id) ?? []), f.path]);
  }
  for (const [id, code] of byStrategy)
    if (!paths.has(ownDocument(id)) && !noEffect)
      problems.push(
        `Regel-Code der Strategie ${id} geändert (${code.join(", ")}), aber nicht ${ownDocument(id)}. Dokument nachziehen ${exemption}`,
      );

  for (const [id, version] of Object.entries(strategyVersions)) {
    for (const doc of [ownDocument(id), ownChangelog(id)])
      if (!paths.has(doc))
        problems.push(`VERSION der Strategie ${id} geändert, aber ${doc} nicht (Version im Kopf, Eintrag im Protokoll).`);
    if (!files.some((f) => f.path === ownImprintOf(id, version) && f.status.startsWith("A")))
      problems.push(
        `VERSION der Strategie ${id} ist jetzt ${version}, aber ${ownImprintOf(id, version)} ist nicht neu (\`mise run strategy:imprint\`).`,
      );
  }

  // Regeländerung mit Wirkung oder neue Version: Die Szenarien der Strategie zeigen sie (AGENTS.md, Szenarien).
  const scenariosChanged = (id: string) => files.some((f) => f.path.startsWith(scenarioDir(id)) && f.path.endsWith(".feature"));
  const needScenarios = new Set<string>([
    ...((strategyCode.length > 0 && !noEffect) || newVersion !== null ? [RUECKFLUSS] : []),
    ...(noEffect ? [] : byStrategy.keys()),
    ...Object.keys(strategyVersions),
  ]);
  for (const id of needScenarios)
    if (!scenariosChanged(id))
      problems.push(
        `Regel der Strategie ${id} geändert, aber kein Szenario in ${scenarioDir(id)}. Ein Szenario ergänzen oder anpassen, das die ` +
          `Änderung zeigt (vorher scheitern lassen), ${exemption}`,
      );

  const removed = files.filter((f) => (IMPRINT.test(f.path) || OWN_IMPRINT.test(f.path)) && f.status.startsWith("D")).map((f) => f.path);
  if (removed.length > 0) problems.push(`Abdruck ${removed.join(", ")} gelöscht; alte Abdrücke bleiben liegen.`);

  const anyNewVersion = newVersion !== null || Object.keys(strategyVersions).length > 0;
  if (anyNewVersion) {
    const absent = BACKTEST_FIGURES.filter((word) => !text.includes(word));
    if (absent.length > 0)
      problems.push(`Neue Strategieversion: Die Nachricht nennt nicht alle Kennzahlen des Rückblicks (es fehlt ${absent.join(", ")}).`);
  }
  const rewrittenOwn = files
    .filter((f) => f.status.startsWith("M"))
    .filter((f) => {
      const id = OWN_IMPRINT.exec(f.path)?.[1];
      return id !== undefined && strategyVersions[id] === undefined;
    })
    .map((f) => f.path);
  if (rewrittenOwn.length > 0 && !noEffect)
    problems.push(
      `Abdruck ${rewrittenOwn.join(", ")} neu geschrieben, ohne dass die Version steigt. Regeländerung: VERSION erhöhen; ` +
        `sonst „${NO_EFFECT_TRAILER}“ in die Nachricht.`,
    );

  if (newVersion !== null) {
    for (const doc of [STRATEGY, CHANGELOG])
      if (!paths.has(doc)) problems.push(`STRATEGY_VERSION geändert, aber ${doc} nicht (Version im Kopf, Eintrag im Protokoll).`);
    if (!files.some((f) => f.path === imprintOf(newVersion) && f.status.startsWith("A")))
      problems.push(
        `STRATEGY_VERSION ist jetzt ${newVersion}, aber ${imprintOf(newVersion)} ist nicht neu (\`mise run strategy:imprint\`).`,
      );
  } else {
    const rewritten = files.filter((f) => IMPRINT.test(f.path) && f.status.startsWith("M")).map((f) => f.path);
    if (rewritten.length > 0 && !noEffect)
      problems.push(
        `Abdruck ${rewritten.join(", ")} neu geschrieben, ohne dass die Version steigt. Regeländerung: Version erhöhen; ` +
          `sonst „${NO_EFFECT_TRAILER}“ in die Nachricht.`,
      );
  }
  return problems;
}

/**
 * Neue `VERSION` je weiterer Strategie aus dem Diff von `src/strategies/<id>/index.ts` (mehrere Dateien in einem Diff); eine
 * Strategie fehlt, wenn ihre Zeile gleich bleibt.
 */
export function strategyVersionsFromDiff(diff: string): Record<string, string> {
  const result: Record<string, string> = {};
  let current: string | null = null;
  for (const line of diff.split("\n")) {
    const file = /^diff --git a\/\S+ b\/src\/strategies\/([a-z0-9-]+)\/index\.ts$/.exec(line);
    if (line.startsWith("diff --git ")) current = file?.[1] ?? null;
    const version = /^\+export const VERSION = "([^"]+)"/.exec(line);
    if (current && current !== "rueckflussrendite" && version) result[current] = version[1]!;
  }
  return result;
}

/** Neuer Wert von `STRATEGY_VERSION` aus dem Diff von `src/valuation/run.ts`; `null`, wenn die Zeile gleich bleibt. */
export function newVersionFromDiff(diff: string): string | null {
  return /^\+export const STRATEGY_VERSION = "([^"]+)"/m.exec(diff)?.[1] ?? null;
}
