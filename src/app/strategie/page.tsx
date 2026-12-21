import { BOND_KEY } from "../../data/db.ts";
import { strategyHead, withoutHead } from "../../strategies/document.ts";
import { dailyProfile, type Strategy as StrategyInfo } from "../../strategies/index.ts";
import { readDocument, readScenarios } from "../documents.ts";
import { isoDate, percent } from "../format.ts";
import { Help } from "../help.tsx";
import { type RenderedDocument, renderMarkdown } from "../markdown.ts";
import { chosenStrategy, database } from "../server.ts";
import { StrategySections } from "../strategyRanking.tsx";
import { DocumentBody } from "./documentBody.tsx";
import { PrintButton } from "./printButton.tsx";
import { SectionExtras } from "./sectionExtras.tsx";
import { sectionNotes } from "./sectionNotes.ts";

/** Das Dokument einer Strategie mit Beispielen und Änderungen unter jedem Abschnitt. */
function StrategyDocument({ strategy, doc }: { strategy: StrategyInfo; doc: RenderedDocument }) {
  const notes = sectionNotes(readScenarios(strategy), readDocument(strategy.changelog));
  return <DocumentBody doc={doc} afterSection={(id) => <SectionExtras note={notes.get(id)} strategy={strategy} />} />;
}

/** Tageswerte einer Strategie mit Hürde: Anleiherendite und die Hürde, die daraus heute folgt. */
function DailyValues({ strategy }: { strategy: StrategyInfo }) {
  const db = database();
  const bond = db.referenceRateEntry(BOND_KEY);
  const profile = strategy.profiles[0]!;
  const section = strategy.hurdleSection;
  return (
    <section className="card card-body daily no-print" aria-label="Tageswerte">
      <div className="title-line">
        <h2>Tageswerte</h2>
        <Help label="Warum stehen sie nicht im Dokument?">
          <p>Sie ändern sich täglich und gehören deshalb nicht ins Dokument.</p>
        </Help>
      </div>
      <dl>
        <div>
          <dt>Rendite der zehnjährigen Euro-Staatsanleihe</dt>
          <dd>{bond ? `${percent(bond.value, 2)} (Stand ${isoDate(bond.date)})` : "noch nicht geladen"}</dd>
        </div>
        <div>
          <dt>
            Hürde für Kandidaten
            {section && (
              <>
                {" "}
                (<a href={`#abschnitt-${section.replace(".", "-")}`}>{section}</a>)
              </>
            )}
          </dt>
          <dd>
            {bond
              ? percent(dailyProfile(db, { strategy, profile }).minReturn, 2)
              : `${percent(profile.values.minReturn, 0)}, Ersatzwert ohne Anleiherendite`}
          </dd>
        </div>
      </dl>
    </section>
  );
}

export const dynamic = "force-dynamic";

// Die Seite zeigt das maßgebliche Dokument der gewählten Strategie (`docs/strategien/<id>/STRATEGIE.md`), für jede gleich. Eigener
// Text steht hier nur im Kasten mit den Tageswerten, die nicht ins Dokument gehören, bei Strategien mit Hürde.
export default async function Strategy(props: { searchParams: Promise<{ strategie?: string }> }) {
  const strategy = await chosenStrategy((await props.searchParams).strategie);
  const markdown = readDocument(strategy.document);
  // Version und Datum stehen in der Titelzeile (auch im Druck), deshalb nicht noch einmal im Text.
  const doc = renderMarkdown(withoutHead(markdown));
  const head = strategyHead(markdown);
  return (
    <>
      <div className="title-row">
        <div>
          <h1>{doc.title}</h1>
          <p className="finding">{strategy.claim ?? `${strategy.summary[0]!.toUpperCase() + strategy.summary.slice(1)}.`}</p>
          <p className="meta">
            Version {strategy.version}
            {head ? ` vom ${isoDate(head.date)}` : ""}
          </p>
        </div>
        <div className="title-actions no-print">
          <PrintButton />
        </div>
      </div>
      <StrategySections strategy={strategy} current="/strategie" />
      {strategy.hurdle && <DailyValues strategy={strategy} />}
      <StrategyDocument strategy={strategy} doc={doc} />
    </>
  );
}
