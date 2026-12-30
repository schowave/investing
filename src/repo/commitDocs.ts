// Prüfung beim Commit (Hook `commit-msg`, Spezifikation 1): Wer Regel-Code ändert, zieht die Dokumente nach oder sagt
// ausdrücklich, dass die Änderung ohne Wirkung ist. Inhaltlich prüfen die Tests im Ordner jeder Strategie (Dokument gegen Code,
// Abdruck, Szenarien); dieser Hook erinnert an das, was ein Test nicht sehen kann: ob das Dokument der Strategie oder
// SPEZIFIKATION.md mitgeändert wurde und ob die Commit-Nachricht die Kennzahlen des Rückblicks nennt.
//
// Jede Strategie hat denselben Aufbau: `src/strategies/<id>/` (Code, `export const VERSION` in index.ts, Abdrücke in
// `imprints/`) und `docs/strategien/<id>/` (STRATEGIE.md, AENDERUNGEN.md, Szenarien in `szenarien/`). Eine Regeländerung mit
// Wirkung und jede neue Version bringt ein geändertes oder neues Szenario mit, damit die Seite „Szenarien“ zeigt, was jetzt gilt.

interface StagedFile {
  path: string;
  /** Status aus `git diff --name-status`: A, M, D … */
  status: string;
}

export interface CommitInput {
  files: readonly StagedFile[];
  message: string;
  /** Neue `VERSION` je Strategie (Kennung des Ordners), wenn der Commit sie ändert. */
  strategyVersions?: Readonly<Record<string, string>>;
  /** Kommentarzeichen von Git (`core.commentChar`), Standard `#`. */
  commentChar?: string;
  /** Der Commit schließt einen Merge ab (`MERGE_HEAD` vorhanden). */
  merge?: boolean;
}

/** Kennzeichnung im Commit für Änderungen am Regel-Code ohne Wirkung auf das Zielportfolio. */
export const NO_EFFECT_TRAILER = "Strategie: ohne Wirkung";

const SPECIFICATION = "docs/SPEZIFIKATION.md";

/** Code im Ordner einer Strategie, außer Tests und Abdrücken; Gruppe 1 ist die Kennung. */
const STRATEGY_FOLDER = /^src\/strategies\/([a-z0-9-]+)\/(?!imprints\/)/;
/**
 * Werkzeuge im Ordner einer Strategie, die keine Regel enthalten: Urteilsvorschläge (außer den Stufen in `factors.ts`), Dossiers,
 * Prüfhinweise und Vorwärtsprotokoll der Rückflussrendite. Für sie genügt wie für Rückblick und Skripte eines der Dokumente.
 */
const TOOLS_IN_STRATEGY =
  /^src\/strategies\/[a-z0-9-]+\/(judgement\/(?!factors\.ts$)|valuation\/(assessmentFile|dataChecks|forwardLog|forwardReport)\.ts$)/;

/**
 * Code, den alle Strategien teilen und der auf ihr Zielportfolio wirkt: Verzeichnis, Schnittstelle, Rangliste, Verfahren zum
 * Zielportfolio, Bestand gegen Ziel, Kurs und Splits auf eine Basis bringen, Unterwährungen, was eine regelmäßige Dividende ist.
 */
const SHARED_STRATEGY_CODE = [
  /^src\/strategies\/(index|strategy|ranking)\.ts$/,
  /^src\/portfolio\/(target|portfolioRun|portfolioView)\.ts$/,
  /^src\/data\/(basis|currency|payments)\.ts$/,
];
const ANY_STRATEGY_DOCUMENT = /^docs\/strategien\/[a-z0-9-]+\/STRATEGIE\.md$/;
const ANY_SCENARIO = /^docs\/strategien\/[a-z0-9-]+\/szenarien\/.+\.feature$/;

/** Werkzeuge, die in SPEZIFIKATION.md beschrieben sind (Rückblick, Vorwärtsprotokoll); Spezifikation oder ein Strategie-Dokument. */
const TOOL_CODE = [
  /^src\/backtest\//,
  /^scripts\/(backtest|forward)\.ts$/,
  // Auswahl aus dem Datenvorrat für Rückblick und Vorwärtsprotokoll, Buchführung der Musterportfolios (Spezifikation 6).
  /^src\/portfolio\/(universe|musterportfolio)\.ts$/,
  TOOLS_IN_STRATEGY,
];

/** Kennzahlen aus dem Rückblick, die eine neue Version in der Commit-Nachricht nennt (AGENTS.md). */
const BACKTEST_FIGURES = ["Median", "besser", "Güte", "Umschlag", "Rückgang"];

const IMPRINT = /^src\/strategies\/([a-z0-9-]+)\/imprints\/strategie-.+\.json$/;
const documentOf = (id: string) => `docs/strategien/${id}/STRATEGIE.md`;
const changelogOf = (id: string) => `docs/strategien/${id}/AENDERUNGEN.md`;
const imprintOf = (id: string, version: string) => `src/strategies/${id}/imprints/strategie-${version}.json`;
const scenarioDir = (id: string) => `docs/strategien/${id}/szenarien/`;

const isTest = (path: string) => /\.test\.ts$/.test(path);

/** Kennung der Strategie, zu deren Regel-Code der Pfad gehört; `null` für Tests, Abdrücke, Werkzeuge und alles andere. */
export function strategyOf(path: string): string | null {
  if (isTest(path) || TOOLS_IN_STRATEGY.test(path)) return null;
  return STRATEGY_FOLDER.exec(path)?.[1] ?? null;
}

const matches = (patterns: readonly RegExp[], path: string) => !isTest(path) && patterns.some((p) => p.test(path));

export function isToolCode(path: string): boolean {
  return matches(TOOL_CODE, path);
}

export function isSharedCode(path: string): boolean {
  return matches(SHARED_STRATEGY_CODE, path);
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
export function commitProblems({ files, message, strategyVersions = {}, commentChar = "#", merge = false }: CommitInput): string[] {
  const text = withoutComments(message, commentChar);
  // Merges übernehmen geprüfte Commits; fixup!/squash! werden mit ihrem Ziel zusammengelegt.
  if (merge || /^(fixup|squash)! /.test(text.trimStart())) return [];
  const noEffect = text.split("\n").some((line) => line.trim().startsWith(NO_EFFECT_TRAILER));
  const paths = new Set(files.map((f) => f.path));
  const problems: string[] = [];
  const exemption = `oder, wenn die Änderung ohne Wirkung auf Regeln und Werkzeuge ist, eine Zeile „${NO_EFFECT_TRAILER}“ in die Nachricht.`;
  const anyDocument = files.some((f) => ANY_STRATEGY_DOCUMENT.test(f.path));

  const toolCode = files.filter((f) => isToolCode(f.path)).map((f) => f.path);
  if (toolCode.length > 0 && !anyDocument && !paths.has(SPECIFICATION) && !noEffect)
    problems.push(
      `Werkzeug geändert (${toolCode.join(", ")}), aber weder ein Strategie-Dokument noch ${SPECIFICATION}. Nachziehen ${exemption}`,
    );

  const sharedCode = files.filter((f) => isSharedCode(f.path)).map((f) => f.path);
  if (sharedCode.length > 0 && !noEffect) {
    if (!anyDocument)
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
    const id = strategyOf(f.path);
    if (id) byStrategy.set(id, [...(byStrategy.get(id) ?? []), f.path]);
  }
  for (const [id, code] of byStrategy)
    if (!paths.has(documentOf(id)) && !noEffect)
      problems.push(
        `Regel-Code der Strategie ${id} geändert (${code.join(", ")}), aber nicht ${documentOf(id)}. Dokument nachziehen ${exemption}`,
      );

  for (const [id, version] of Object.entries(strategyVersions)) {
    for (const doc of [documentOf(id), changelogOf(id)])
      if (!paths.has(doc))
        problems.push(`VERSION der Strategie ${id} geändert, aber ${doc} nicht (Version im Kopf, Eintrag im Protokoll).`);
    if (!files.some((f) => f.path === imprintOf(id, version) && f.status.startsWith("A")))
      problems.push(
        `VERSION der Strategie ${id} ist jetzt ${version}, aber ${imprintOf(id, version)} ist nicht neu (\`mise run strategy:imprint\`).`,
      );
  }

  // Regeländerung mit Wirkung oder neue Version: Die Szenarien der Strategie zeigen sie (AGENTS.md, Szenarien).
  const scenariosChanged = (id: string) => files.some((f) => f.path.startsWith(scenarioDir(id)) && f.path.endsWith(".feature"));
  const needScenarios = new Set<string>([...(noEffect ? [] : byStrategy.keys()), ...Object.keys(strategyVersions)]);
  for (const id of needScenarios)
    if (!scenariosChanged(id))
      problems.push(
        `Regel der Strategie ${id} geändert, aber kein Szenario in ${scenarioDir(id)}. Ein Szenario ergänzen oder anpassen, das die ` +
          `Änderung zeigt (vorher scheitern lassen), ${exemption}`,
      );

  const removed = files.filter((f) => IMPRINT.test(f.path) && f.status.startsWith("D")).map((f) => f.path);
  if (removed.length > 0) problems.push(`Abdruck ${removed.join(", ")} gelöscht; alte Abdrücke bleiben liegen.`);

  if (Object.keys(strategyVersions).length > 0) {
    const absent = BACKTEST_FIGURES.filter((word) => !text.includes(word));
    if (absent.length > 0)
      problems.push(`Neue Strategieversion: Die Nachricht nennt nicht alle Kennzahlen des Rückblicks (es fehlt ${absent.join(", ")}).`);
  }
  const rewritten = files
    .filter((f) => f.status.startsWith("M"))
    .filter((f) => {
      const id = IMPRINT.exec(f.path)?.[1];
      return id !== undefined && strategyVersions[id] === undefined;
    })
    .map((f) => f.path);
  if (rewritten.length > 0 && !noEffect)
    problems.push(
      `Abdruck ${rewritten.join(", ")} neu geschrieben, ohne dass die Version steigt. Regeländerung: VERSION erhöhen; ` +
        `sonst „${NO_EFFECT_TRAILER}“ in die Nachricht.`,
    );
  return problems;
}

/**
 * Neue `VERSION` je Strategie aus dem Diff von `src/strategies/<id>/index.ts` (mehrere Dateien in einem Diff); eine Strategie
 * fehlt, wenn ihre Zeile gleich bleibt.
 */
export function strategyVersionsFromDiff(diff: string): Record<string, string> {
  const result: Record<string, string> = {};
  let current: string | null = null;
  for (const line of diff.split("\n")) {
    const file = /^diff --git a\/\S+ b\/src\/strategies\/([a-z0-9-]+)\/index\.ts$/.exec(line);
    if (line.startsWith("diff --git ")) current = file?.[1] ?? null;
    const version = /^\+export const VERSION = "([^"]+)"/.exec(line);
    if (current && version) result[current] = version[1]!;
  }
  return result;
}

/**
 * Nur die Versionen, deren Abdruck es vorher nicht gab. Gab es denselben Abdruck schon (gleicher Inhalt im Vorgänger, auch unter
 * anderem Pfad), ist die Version nicht neu, etwa wenn eine Strategie umzieht und ihre `VERSION`-Zeile dabei die Datei wechselt.
 */
export function newStrategyVersions(
  candidates: Readonly<Record<string, string>>,
  imprintExisted: (path: string) => boolean,
): Record<string, string> {
  return Object.fromEntries(Object.entries(candidates).filter(([id, version]) => !imprintExisted(imprintOf(id, version))));
}
