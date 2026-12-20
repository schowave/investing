import { BOND_KEY } from "../../data/db.ts";
import { hurdleRate } from "../../portfolio/target.ts";
import { strategyHead, withoutHead } from "../../strategies/document.ts";
import type { Strategy as StrategyInfo } from "../../strategies/index.ts";
import { PROFILE_FOCUSED } from "../../strategies/rueckflussrendite/calc/index.ts";
import { VERSION } from "../../strategies/rueckflussrendite/index.ts";
import { STRATEGY_CLAIM } from "../brand.ts";
import { readDocument, readScenarios } from "../documents.ts";
import { isoDate, percent } from "../format.ts";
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

export const dynamic = "force-dynamic";

// Die Seite zeigt das maßgebliche Dokument der gewählten Strategie (`docs/strategien/rueckflussrendite/STRATEGIE.md` für die Rückflussrendite). Eigener Text
// steht hier nur im Kasten mit den Tageswerten, die nicht ins Dokument gehören.
export default async function Strategy(props: { searchParams: Promise<{ strategie?: string }> }) {
  const strategy = await chosenStrategy((await props.searchParams).strategie);
  if (strategy.id !== "rueckflussrendite") return <OtherStrategy strategy={strategy} />;
  const markdown = readDocument(strategy.document);
  // Version und Datum stehen in der Titelzeile (auch im Druck), deshalb nicht noch einmal im Text.
  const doc = renderMarkdown(withoutHead(markdown));
  const head = strategyHead(markdown);
  const bond = database().referenceRateEntry(BOND_KEY);

  return (
    <>
      <div className="title-row">
        <div>
          <h1>{doc.title}</h1>
          <p className="finding">{STRATEGY_CLAIM}</p>
          <p className="meta">
            Version {VERSION}
            {head ? ` vom ${isoDate(head.date)}` : ""}
          </p>
        </div>
        <div className="title-actions no-print">
          <PrintButton />
        </div>
      </div>
      <StrategySections strategy={strategy} current="/strategie" />
      <section className="card card-body daily no-print" aria-label="Tageswerte">
        <h2>Tageswerte</h2>
        <p className="hint">Sie ändern sich täglich und gehören deshalb nicht ins Dokument.</p>
        <dl>
          <div>
            <dt>Rendite der zehnjährigen Euro-Staatsanleihe</dt>
            <dd>{bond ? `${percent(bond.value, 2)} (Stand ${isoDate(bond.date)})` : "noch nicht geladen"}</dd>
          </div>
          <div>
            <dt>
              Hürde für Kandidaten (<a href="#abschnitt-7-1">7.1</a>)
            </dt>
            <dd>
              {bond ? percent(hurdleRate(bond.value), 2) : `${percent(PROFILE_FOCUSED.minReturn, 0)}, Ersatzwert ohne Anleiherendite`}
            </dd>
          </div>
        </dl>
      </section>
      <StrategyDocument strategy={strategy} doc={doc} />
    </>
  );
}

/** Strategien außer der Rückflussrendite: ihr Dokument mit Version und Änderungsprotokoll, ohne Tageswerte. */
function OtherStrategy({ strategy }: { strategy: StrategyInfo }) {
  const markdown = readDocument(strategy.document);
  const doc = renderMarkdown(withoutHead(markdown));
  const head = strategyHead(markdown);
  return (
    <>
      <div className="title-row">
        <div>
          <h1>{doc.title}</h1>
          <p className="finding">{strategy.summary[0]!.toUpperCase() + strategy.summary.slice(1)}.</p>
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
      <StrategyDocument strategy={strategy} doc={doc} />
    </>
  );
}
