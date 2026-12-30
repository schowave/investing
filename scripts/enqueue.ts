// Stellt einen Lauf in die Warteschlange, ohne auf ihn zu warten (nächtlicher Timer im LXC).
// Aufruf: pnpm run enqueue sync
//         pnpm run enqueue sync --zeitplan   nur, wenn der automatische Abgleich eingeschaltet ist (Seite „Abgleich“)

import { Database } from "../src/data/db.ts";
import { isJobKind, JOB_KINDS } from "../src/jobs/registry.ts";

const kind = process.argv[2] ?? "";
if (!isJobKind(kind)) {
  console.error(`Aufruf: pnpm run enqueue <${Object.keys(JOB_KINDS).join("|")}> [JSON-Parameter]`);
  process.exit(1);
}
const scheduled = process.argv.includes("--zeitplan");
const json = process.argv.slice(3).find((a) => !a.startsWith("--"));
const args = JOB_KINDS[kind].args.parse(JSON.parse(json ?? "{}"));
const db = new Database(process.env.INVESTING_DB ?? "data/investing.sqlite");
if (scheduled && !db.autoSync()) {
  console.log("Automatischer Abgleich ist ausgeschaltet (Seite „Abgleich“); nichts eingestellt.");
  db.close();
  process.exit(0);
}
// Vor dem nächtlichen Abgleich: neue Kandidaten für die Portfolios, die das eingeschaltet haben (Spezifikation 6.7). So rechnet
// der Abgleich danach schon mit ihnen, und seine Nachricht nennt die Orders, die daraus folgen.
if (scheduled && kind === "sync") {
  for (const portfolio of db.portfolios()) {
    if (portfolio.autoCandidates <= 0) continue;
    const queued = db.enqueueJob("candidates", { portfolioId: portfolio.id, count: portfolio.autoCandidates, research: true });
    console.log(`Lauf ${queued.id} (candidates) für „${portfolio.name}“ ${queued.existing ? "wartet schon oder läuft" : "eingestellt"}`);
  }
}
const { id, existing } = db.enqueueJob(kind, args);
db.close();
console.log(existing ? `Lauf ${id} (${kind}) wartet schon oder läuft` : `Lauf ${id} (${kind}) eingestellt`);
