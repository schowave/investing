// Rückmeldungen zu den Szenarien (Seite „Szenarien“) lesen und beantworten; der Skill `szenario-rueckmeldungen` nutzt es.
// Aufruf: pnpm run rueckmeldungen                     offene Rückmeldungen mit dem Szenario dazu
//         pnpm run rueckmeldungen alle                alle, auch beantwortete
//         pnpm run rueckmeldungen antwort <nr> <uebernommen|abgelehnt|beantwortet> <text>
// Maßgeblich ist die Datenbank im LXC: mise run lxc:exec node scripts/feedback.ts … (Antworten per sh -s und Heredoc).

import { z } from "zod";
import { readScenarios } from "../src/app/documents.ts";
import { Database, FEEDBACK_STATUSES } from "../src/data/db.ts";
import { feedbackReport } from "../src/scenarios/feedbackReport.ts";
import { strategyById } from "../src/strategies/index.ts";

const Args = z.union([
  z.tuple([]).transform(() => ({ command: "liste" as const, all: false })),
  z.tuple([z.literal("alle")]).transform(() => ({ command: "liste" as const, all: true })),
  z
    .tuple([
      z.literal("antwort"),
      z.coerce.number().int().positive(),
      z.enum(FEEDBACK_STATUSES).exclude(["offen"]),
      z.string().trim().min(1),
    ])
    .rest(z.string())
    .transform(([, id, status, ...words]) => ({ command: "antwort" as const, id, status, answer: words.join(" ") })),
]);

const parsed = Args.safeParse(process.argv.slice(2));
if (!parsed.success) {
  console.error("Aufruf: pnpm run rueckmeldungen [alle] | antwort <nr> <uebernommen|abgelehnt|beantwortet> <text>");
  process.exit(1);
}
const db = new Database(process.env.INVESTING_DB ?? "data/investing.sqlite");
const args = parsed.data;
if (args.command === "liste") {
  const items = db.scenarioFeedback(args.all ? {} : { status: "offen" });
  console.log(feedbackReport(items, (id) => readScenarios(strategyById(id))));
} else if (db.answerScenarioFeedback(args.id, args.status, args.answer)) {
  console.log(`#${args.id}: ${args.status}.`);
} else {
  console.error(`Rückmeldung #${args.id} gibt es nicht.`);
  process.exitCode = 1;
}
db.close();
