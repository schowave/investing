import { readDocument } from "../../documents.ts";
import { Help } from "../../help.tsx";
import { renderMarkdown } from "../../markdown.ts";
import { chosenStrategy } from "../../server.ts";
import { StrategySections } from "../../strategyRanking.tsx";
import { DocumentBody } from "../documentBody.tsx";
import { PrintButton } from "../printButton.tsx";

export const dynamic = "force-dynamic";

// Zeigt das Änderungsprotokoll der gewählten Strategie: jede geprüfte Änderung, angenommen oder verworfen.
export default async function StrategyChanges(props: { searchParams: Promise<{ strategie?: string }> }) {
  const strategy = await chosenStrategy((await props.searchParams).strategie);
  const doc = renderMarkdown(readDocument(strategy.changelog));
  return (
    <>
      <div className="title-row">
        <div>
          <div className="title-line">
            <h1>{doc.title}</h1>
            <Help label="Was steht im Änderungsprotokoll?">
              <p>Was an der Strategie {strategy.name} geprüft wurde, mit Kennzahlen und Entscheidung, auch verworfene Versuche.</p>
            </Help>
          </div>
          <p className="finding">Geltende Version {strategy.version}</p>
        </div>
        <div className="title-actions no-print">
          <PrintButton />
        </div>
      </div>
      <StrategySections strategy={strategy} current="/strategie/aenderungen" />
      <DocumentBody doc={doc} nested={false} />
    </>
  );
}
