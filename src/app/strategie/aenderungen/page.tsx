import Link from "next/link";
import { strategyById } from "../../../strategies/index.ts";
import { readDocument } from "../../documents.ts";
import { renderMarkdown } from "../../markdown.ts";
import { StrategyTabs, strategyHref } from "../../strategyRanking.tsx";
import { DocumentBody } from "../documentBody.tsx";
import { PrintButton } from "../printButton.tsx";

export const dynamic = "force-dynamic";

// Zeigt das Änderungsprotokoll der gewählten Strategie: jede geprüfte Änderung, angenommen oder verworfen.
export default async function StrategyChanges(props: { searchParams: Promise<{ strategie?: string }> }) {
  const strategy = strategyById((await props.searchParams).strategie);
  const doc = renderMarkdown(readDocument(strategy.changelog));
  return (
    <>
      <Link href={strategyHref("/strategie", strategy)} className="crumb no-print">
        ← {strategy.name}
      </Link>
      <div className="title-row">
        <div>
          <h1>{doc.title}</h1>
          <p className="finding">
            Was an der Strategie geprüft wurde, mit Kennzahlen und Entscheidung. Geltende Version {strategy.version}.
          </p>
        </div>
        <div className="title-actions no-print">
          <PrintButton />
        </div>
      </div>
      <StrategyTabs current={strategy} path="/strategie/aenderungen" />
      <DocumentBody doc={doc} nested={false} />
    </>
  );
}
