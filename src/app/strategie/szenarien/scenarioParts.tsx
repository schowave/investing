import Link from "next/link";
import type { ReactNode } from "react";
import { type Scenario, type Step, scenarioAnchor } from "../../../scenarios/gherkin.ts";
import type { Strategy } from "../../../strategies/index.ts";
import { strategyHref } from "../../strategyRanking.tsx";

/** Verweise auf die Abschnitte des Strategie-Dokuments, z. B. „2.1“ → `/strategie?strategie=…#abschnitt-2-1`. */
export function SectionLinks({ strategy, sections }: { strategy: Strategy; sections: readonly string[] }) {
  return (
    <>
      {sections.length === 1 ? "Abschnitt " : "Abschnitte "}
      {sections.map((section, i) => (
        <span key={section}>
          {i > 0 ? ", " : ""}
          <Link href={`${strategyHref("/strategie", strategy)}#abschnitt-${section.replace(".", "-")}`}>{section}</Link>
        </span>
      ))}
    </>
  );
}

function StepTable({ table }: { table: readonly string[][] }) {
  const [head, ...rows] = table;
  return (
    <div className="scroll">
      <table className="plain step-table">
        <thead>
          <tr>
            {head!.map((cell) => (
              <th key={cell}>{cell}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: Zeilen einer festen Tabelle, Reihenfolge ändert sich nicht.
            <tr key={r}>
              {row.map((cell, c) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: Spalten wie in der Kopfzeile.
                <td key={c}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Die Rolle eines Schritts; „Und“ und „Aber“ übernehmen die des Schritts davor. */
function roles(steps: readonly Step[]): string[] {
  let role = "angenommen";
  return steps.map((step) => {
    if (step.keyword !== "Und" && step.keyword !== "Aber") role = step.keyword.toLowerCase();
    return role;
  });
}

/** Ein Szenario: Name und Schritte; Vorbedingung, Handlung und Ergebnis trennt das Schlüsselwort in der linken Spalte. */
export function ScenarioCard({ scenario, children }: { scenario: Scenario; children?: ReactNode }) {
  const stepRoles = roles(scenario.steps);
  return (
    <article className="card scenario" id={scenarioAnchor(scenario.name)}>
      <h3>{scenario.name}</h3>
      {scenario.description.length > 0 && (
        <p className="hint scenario-note" data-lesetext>
          {scenario.description.join(" ")}
        </p>
      )}
      <ol className="gherkin">
        {scenario.steps.map((step, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: Schritte haben keine Kennung und ändern ihre Reihenfolge nicht.
          <li key={i} className={`role-${stepRoles[i]}`}>
            <span className="keyword">{step.keyword}</span>
            <span className="text">
              {step.text}
              {step.table.length > 0 && <StepTable table={step.table} />}
            </span>
          </li>
        ))}
      </ol>
      {children}
    </article>
  );
}
