import Link from "next/link";
import { scenarioAnchor } from "../../scenarios/gherkin.ts";
import type { Strategy } from "../../strategies/index.ts";
import { strategyHref } from "../strategyRanking.tsx";
import type { SectionNote } from "./sectionNotes.ts";

/**
 * Unter einem Abschnitt des Dokuments: aufklappbar die Szenarien, die ihn belegen, und die Änderungen, die ihn betrafen.
 * Beides verlinkt auf die Seiten „Szenarien“ und „Änderungen“; im Druck fehlt es.
 */
export function SectionExtras({ note, strategy }: { note: SectionNote | undefined; strategy: Strategy }) {
  if (!note) return null;
  const count = note.examples.reduce((sum, e) => sum + e.scenarios.length, 0);
  const latest = note.changes[0];
  return (
    <div className="section-extras no-print">
      {count > 0 && (
        <details>
          <summary>
            Beispiele <span className="count">{count}</span>
          </summary>
          <ul>
            {note.examples.map(({ slug, feature, scenarios }) => {
              const page = strategyHref(`/strategie/szenarien/${slug}`, strategy);
              return (
                <li key={slug}>
                  <Link href={page}>{feature}</Link>
                  <ul>
                    {scenarios.map((name) => (
                      <li key={name}>
                        <Link href={`${page}#${scenarioAnchor(name)}`}>{name}</Link>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
        </details>
      )}
      {latest && (
        <details>
          <summary>
            Änderungen <span className="count">{note.changes.length}</span>
            <span className="hint"> zuletzt {latest.date}</span>
          </summary>
          <ul>
            {note.changes.map((change) => (
              <li key={change.id}>
                <Link href={`${strategyHref("/strategie/aenderungen", strategy)}#${change.id}`}>
                  {change.date} · {change.title}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
