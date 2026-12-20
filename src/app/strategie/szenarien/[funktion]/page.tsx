import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { readScenarios } from "../../../documents.ts";
import { FEEDBACK_AUTHOR_COOKIE } from "../../../scenarioFeedback.ts";
import { chosenStrategy, database } from "../../../server.ts";
import { strategyHref } from "../../../strategyRanking.tsx";
import { PrintButton } from "../../printButton.tsx";
import { FeedbackList, MissingScenarioForm, ScenarioFeedbackForm } from "../feedbackParts.tsx";
import { ScenarioCard, SectionLinks } from "../scenarioParts.tsx";

export const dynamic = "force-dynamic";

// Eine Funktionalität: ihre Regeln mit allen Szenarien, Schritt für Schritt und mit den Beispieltabellen.
export default async function StrategyFeature(props: {
  params: Promise<{ funktion: string }>;
  searchParams: Promise<{ strategie?: string; gespeichert?: string; fehler?: string }>;
}) {
  const query = await props.searchParams;
  const strategy = await chosenStrategy(query.strategie);
  const { funktion } = await props.params;
  const files = readScenarios(strategy);
  const index = files.findIndex((f) => f.slug === funktion);
  if (index < 0) notFound();
  const { feature } = files[index]!;
  const previous = files[index - 1];
  const next = files[index + 1];
  const feedback = database().scenarioFeedback({ strategy: strategy.id, feature: funktion });
  const author = (await cookies()).get(FEEDBACK_AUTHOR_COOKIE)?.value ?? "";
  const general = feedback.filter((f) => f.scenario === null);
  const card = (scenario: (typeof feature.scenarios)[number]) => (
    <ScenarioCard key={scenario.name} scenario={scenario}>
      <FeedbackList items={feedback.filter((f) => f.scenario === scenario.name)} />
      <ScenarioFeedbackForm strategy={strategy} feature={funktion} author={author} scenario={scenario.name} />
    </ScenarioCard>
  );
  const href = (slug: string) => strategyHref(`/strategie/szenarien/${slug}`, strategy);

  return (
    <>
      <Link href={strategyHref("/strategie/szenarien", strategy)} className="crumb no-print">
        ← Szenarien: {strategy.name}
      </Link>
      <div className="title-row">
        <div>
          <h1>{feature.name}</h1>
          {feature.description.length > 0 && <p className="finding">{feature.description.join(" ")}</p>}
          <p className="meta">
            {strategy.name}, Version {strategy.version} · <SectionLinks strategy={strategy} sections={feature.sections} /> · läuft als Test
            bei jeder Änderung
          </p>
        </div>
        <div className="title-actions no-print">
          <PrintButton />
        </div>
      </div>
      {query.gespeichert && (
        <div className="notice ok">Danke, die Rückmeldung ist gespeichert. Sie wird beim nächsten Einarbeiten beantwortet.</div>
      )}
      {query.fehler && <div className="notice error">Nicht gespeichert: {query.fehler}</div>}
      {feature.scenarios.length > 0 && <section className="rule">{feature.scenarios.map(card)}</section>}
      {feature.rules.map((rule) => (
        <section key={rule.name} className="rule">
          <h2>
            <span className="meta">Regel</span> {rule.name}
            {rule.sections.length > 0 && (
              <span className="meta rule-sections">
                {" "}
                · <SectionLinks strategy={strategy} sections={rule.sections} />
              </span>
            )}
          </h2>
          {rule.description.length > 0 && <p className="hint rule-note">{rule.description.join(" ")}</p>}
          {rule.scenarios.map(card)}
        </section>
      ))}
      <section className="rule">
        <MissingScenarioForm strategy={strategy} feature={funktion} author={author} />
        {general.length > 0 && (
          <div className="card card-body">
            <FeedbackList items={general} />
          </div>
        )}
      </section>
      <nav className="feature-pager no-print" aria-label="Weitere Themen">
        {previous ? <Link href={href(previous.slug)}>← {previous.feature.name}</Link> : <span />}
        {next ? <Link href={href(next.slug)}>{next.feature.name} →</Link> : <span />}
      </nav>
    </>
  );
}
