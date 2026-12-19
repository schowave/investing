// Dokumente aus `docs/`, die die Oberfläche zeigt. Im Image liegen sie unter /app/docs (siehe Dockerfile).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { STRATEGIES, type Strategy } from "../strategies/index.ts";

/** Dokument oder Änderungsprotokoll einer Strategie; andere Dateien aus `docs/` zeigt die Oberfläche nicht. */
export type DocumentName = Strategy["document"] | Strategy["changelog"];

const SHOWN = new Set<string>(STRATEGIES.flatMap((s) => [s.document, s.changelog]));

export function readDocument(name: DocumentName, root: string = process.cwd()): string {
  if (!SHOWN.has(name)) throw new Error(`Kein Dokument einer Strategie: ${name}`);
  return readFileSync(join(root, "docs", name), "utf8");
}
