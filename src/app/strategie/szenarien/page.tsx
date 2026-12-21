import Link from "next/link";
import { uncoveredRules } from "../../../scenarios/coverage.ts";
import { allScenarios } from "../../../scenarios/gherkin.ts";
import { readDocument, readScenarios } from "../../documents.ts";
import { Help } from "../../help.tsx";
import { chosenStrategy, database } from "../../server.ts";
import { StrategySections, strategyHref } from "../../strategyRanking.tsx";
import { SectionLinks } from "./scenarioParts.tsx";

export const dynamic = "force-dynamic";

// Übersicht der Szenarien einer Strategie: je Funktionalität ihre Regeln und Beispiele, damit man sieht, worauf die Strategie
// ihre Entscheidungen stützt. Die Szenarien liegen in docs/strategien/<id>/szenarien/ und laufen als Tests (SZENARIEN.md).
export default async function StrategyScenarios(props: { searchParams: Promise<{ strategie?: string }> }) {
  const strategy = await chosenStrategy((await props.searchParams).strategie);
  const files = readScenarios(strategy);
  const count = files.reduce((sum, f) => sum + allScenarios(f.feature).length, 0);
  const open = database().scenarioFeedback({ strategy: strategy.id, status: "offen" });
  const openIn = (slug: string) => open.filter((f) => f.feature === slug).length;
  const uncovered = uncoveredRules(
    readDocument(strategy.document),
    files.map((f) => f.feature),
  );
  return (
    <>
      <div className="title-row">
        <div>
          <div className="title-line">
            <h1>Szenarien</h1>
            <Help label="Was sind Szenarien?">
              <p>
                Beispiele zeigen, wie die Strategie entscheidet: was gegeben ist, was gerechnet wird und was herauskommt. Jedes läuft bei
                jeder Änderung als Test.
              </p>
            </Help>
          </div>
          <p className="finding">
            {count} Beispiele in {files.length} Themen · {strategy.name}, Version {strategy.version}
          </p>
        </div>
      </div>
      <StrategySections strategy={strategy} current="/strategie/szenarien" />
      {files.length === 0 ? (
        <section className="card card-body">
          <p className="empty">Für diese Strategie gibt es noch keine Szenarien.</p>
        </section>
      ) : (
        <div className="feature-list">
          {files.map(({ slug, feature }) => {
            // Szenarien vor der ersten Regel stehen ohne Regelnamen voran, wie auf der Seite der Funktionalität.
            const rules = [...(feature.scenarios.length > 0 ? [{ name: null, scenarios: feature.scenarios }] : []), ...feature.rules];
            return (
              <section key={slug} className="card feature-summary">
                <div className="card-head">
                  <h2>
                    <Link href={strategyHref(`/strategie/szenarien/${slug}`, strategy)}>{feature.name}</Link>
                  </h2>
                  <span className="meta">
                    <SectionLinks strategy={strategy} sections={feature.sections} /> · {allScenarios(feature).length} Beispiele
                    {openIn(slug) > 0 && ` · ${openIn(slug)} offene Rückmeldung${openIn(slug) === 1 ? "" : "en"}`}
                  </span>
                </div>
                <div className="card-body">
                  {feature.description.length > 0 && (
                    <p className="hint" data-lesetext>
                      {feature.description.join(" ")}
                    </p>
                  )}
                  <ul className="rule-list">
                    {rules.map((rule) => (
                      <li key={rule.name ?? "ohne"}>
                        {rule.name && <span className="rule-name">{rule.name}</span>}
                        <span className="meta">
                          {rule.scenarios.length} {rule.scenarios.length === 1 ? "Beispiel" : "Beispiele"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
            );
          })}
        </div>
      )}
      {uncovered.length > 0 && (
        <section className="card card-body coverage">
          <div className="title-line">
            <h2>Regeln ohne Szenario</h2>
            <Help label="Was fehlt hier?">
              <p>
                Diese Abschnitte enthalten eine Regel, aber noch kein Beispiel. Eine Rückmeldung „Szenario fehlt“ hilft, sie zu schließen.
              </p>
            </Help>
          </div>
          <ul className="coverage-list">
            {uncovered.map((rule) => (
              <li key={rule.number}>
                <Link href={`${strategyHref("/strategie", strategy)}#abschnitt-${rule.number.replace(".", "-")}`}>
                  {rule.number} {rule.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
