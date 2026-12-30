// Datenstand des Titels (Spezifikation 4.3), in jeder Ansicht der Aktienseite gleich: was unbestätigt oder widersprüchlich ist, die
// Werte zum Vergleich mit dem Geschäftsbericht und der Knopf zum Bestätigen. Ohne Bestätigung schlägt kein Portfolio einen Kauf vor.

import { dataStatus } from "../../../data/dataStatus.ts";
import type { Stock } from "../../../data/db.ts";
import { confirmStockData, withdrawStockData } from "../../actions.ts";
import { amount, isoDate } from "../../format.ts";
import { Help } from "../../help.tsx";
import { PendingButton } from "../../pendingButton.tsx";
import { database, today } from "../../server.ts";

export function DataNotice(props: { stock: Stock; von: string; strategie: string; editable: boolean }) {
  const { stock, von, strategie, editable } = props;
  const { state, findings, basis, confirmed, lapsedOn } = dataStatus(database(), stock, today());
  const origin = (
    <>
      <input type="hidden" name="von" value={von} />
      <input type="hidden" name="strategie" value={strategie} />
    </>
  );
  if (state === "bestätigt" && confirmed) {
    return (
      <div className="data-confirmed">
        <span className="meta">
          Daten bestätigt am {isoDate(confirmed.on)},{" "}
          {confirmed.source === "sec" ? "Abgleich mit der SEC" : "Vergleich mit dem Geschäftsbericht"}
        </span>
        {editable && confirmed.source === "hand" && (
          <form action={withdrawStockData.bind(null, stock.id)}>
            {origin}
            <PendingButton className="link" label="Zurücknehmen" pendingLabel="Wird zurückgenommen …" />
          </form>
        )}
      </div>
    );
  }
  const perShare = (value: number | null) => (value === null ? "–" : `${amount(value, 2)} ${stock.reportingCurrency}`);
  const split = findings.some((finding) => finding.key === "split");
  return (
    <div className={state === "widersprüchlich" ? "notice error" : "notice"}>
      <div className="title-line">
        <strong>{state === "widersprüchlich" ? "Daten widersprüchlich, kein Kauf" : "Daten nicht bestätigt, kein Kauf"}</strong>
        <Help label="Erklärung zum Datenstand">
          <p>
            Vergleiche Aktienzahl und Dividende mit dem Geschäftsbericht. Bei einem Hinterlegungsschein zählen Scheine: Aktien des
            Unternehmens geteilt durch Aktien je Schein.
          </p>
          <p>
            Deine Bestätigung gilt, bis sich die Aktienzahl um mehr als ein Viertel oder die Dividende um mehr als das Doppelte ändert.
            Titel mit Meldungen bei der SEC bestätigt der Abgleich selbst. Bestand und Verkäufe berührt der Datenstand nicht.
          </p>
        </Help>
      </div>
      {(findings.length > 0 || lapsedOn) && (
        <ul className="notice-list">
          {findings.map((finding) => (
            <li key={finding.key}>{finding.text}</li>
          ))}
          {lapsedOn && <li>Aktienzahl oder Dividende hat sich seit der Bestätigung vom {isoDate(lapsedOn)} stark geändert.</li>}
        </ul>
      )}
      <p className="data-basis">
        {basis.fiscalYear === null ? (
          "Keine Abschlüsse geladen; Kurs und Dividenden vergleichen."
        ) : (
          <>
            <span>Abschluss {basis.fiscalYear}</span>
            <span>
              Aktienzahl <b>{basis.shares === null ? "–" : `${amount(basis.shares / 1e6, 1)} Mio.`}</b>
            </span>
            <span>
              Gewinn je Aktie <b>{perShare(basis.earningsPerShare)}</b>
            </span>
            <span>
              Dividende je Aktie <b>{perShare(basis.dividendPerShare)}</b>
            </span>
          </>
        )}
      </p>
      {split ? (
        <p className="meta">Der Split klärt sich mit dem nächsten Bericht; so lange lässt sich nichts bestätigen.</p>
      ) : (
        editable && (
          <form action={confirmStockData.bind(null, stock.id)}>
            {origin}
            <PendingButton className="quiet" label="Mit Geschäftsbericht verglichen, stimmt" pendingLabel="Wird gespeichert …" />
          </form>
        )
      )}
    </div>
  );
}
