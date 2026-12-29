// Abgleich mit wikifolio auf der Portfolioseite: Fortschritt, solange er läuft (die Seite holt die Werte selbst nach), danach
// eine Meldung unten.

import Link from "next/link";
import { type WikifolioRun, wikifolioRunText } from "../../../jobs/wikifolioRun.ts";
import { LiveUpdate } from "../../liveUpdate.tsx";

export function WikifolioLive({ run, positions }: { run: WikifolioRun; positions: number }) {
  const { active, latest } = run;
  const failed = latest !== null && latest.status !== "done";
  return (
    <LiveUpdate
      active={active !== null}
      seconds={2}
      running={
        <>
          {wikifolioRunText(run)}
          {active?.progressTotal ? (
            <progress value={active.progressDone ?? 0} max={active.progressTotal} aria-label="Fortschritt des Abgleichs" />
          ) : null}
        </>
      }
      failed={failed}
      done={
        failed ? (
          <>
            Abgleich mit wikifolio nicht gelungen. <Link href="/abgleich">Protokoll</Link>
          </>
        ) : (
          `Mit wikifolio abgeglichen: ${positions === 1 ? "eine Position" : `${positions} Positionen`} im Bestand.`
        )
      }
    />
  );
}
