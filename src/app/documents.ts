// Dokumente aus `docs/`, die die Oberfläche zeigt. Im Image liegen sie unter /app/docs (siehe Dockerfile).

import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Strategy } from "../strategies/index.ts";

/** Die Dokumente der Strategien und das Änderungsprotokoll; andere Dateien aus `docs/` zeigt die Oberfläche nicht. */
export type DocumentName = Strategy["document"] | "STRATEGIE-AENDERUNGEN.md";

export function readDocument(name: DocumentName, root: string = process.cwd()): string {
  return readFileSync(join(root, "docs", name), "utf8");
}
