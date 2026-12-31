// Datenstand des Titels (Spezifikation 4.3), in jeder Ansicht der Aktienseite gleich: was unbestätigt oder widersprüchlich ist, die
// Werte zum Vergleich, der Knopf, der Gemini mit dem Geschäftsbericht vergleichen lässt, und der zum Bestätigen von Hand. Ohne Bestätigung schlägt kein Portfolio einen Kauf vor.

import Link from "next/link";
import { type DataStatus, dataStatus } from "../../../data/dataStatus.ts";
import type { Stock } from "../../../data/db.ts";
import { reportCanSettle } from "../../../data/reportCheck.ts";
import { confirmStockData, startDataCheck, withdrawStockData } from "../../actions.ts";
import { amount, isoDate } from "../../format.ts";
import { Help } from "../../help.tsx";
import { stockPath } from "../../origin.ts";
import { PendingButton } from "../../pendingButton.tsx";
import { database, today } from "../../server.ts";
import { userId } from "../../session.ts";
import { blockedFrom, nextToConfirm } from "../../unconfirmed.ts";
import { isCandidateRow } from "../../watchlistRows.ts";
import { watchlistView } from "../../watchlistView.tsx";

/** Der Bericht, aus dem Gemini die Zahlen hat, mit Link, wenn es einen nannte. */
function ReportLink({ report }: { report: DataStatus["report"] }) {
  const title = report?.document ?? "kein Bericht";
  if (!report?.url) return title;
  return (
    <a href={report.url} target="_blank" rel="noreferrer">
      {title}
    </a>
  );
}

export async function DataNotice(props: {
  stock: Stock;
  von: string;
  strategie: string;
  editable: boolean;
  checking: boolean;
  before?: string;
}) {
  const { stock, von, strategie, editable, checking } = props;
  const db = database();
  const before = props.before ? db.stock(props.before) : null;
  const notice = before && (
    <div className="notice ok" role="status">
      <Link href={stockPath(before.id, von, { strategie })}>{before.name}</Link> bestätigt. Weiter mit {stock.name}.
    </div>
  );
  const status = dataStatus(db, stock, today());
  const { state, findings, basis, confirmed, report, lapsedOn } = status;
  const origin = (
    <>
      <input type="hidden" name="von" value={von} />
      <input type="hidden" name="strategie" value={strategie} />
    </>
  );
  if (state === "bestätigt" && confirmed) {
    return (
      <>
        {notice}
        <div className="data-confirmed">
          <span className="meta">
            Daten bestätigt am {isoDate(confirmed.on)},{" "}
            {confirmed.source === "sec" ? (
              "Abgleich mit der SEC"
            ) : confirmed.source === "gemini" ? (
              <>
                Gemini: <ReportLink report={report} />
              </>
            ) : (
              "Vergleich mit dem Geschäftsbericht"
            )}
          </span>
          {editable && confirmed.source === "hand" && (
            <form action={withdrawStockData.bind(null, stock.id)}>
              {origin}
              <PendingButton className="link" label="Zurücknehmen" pendingLabel="Wird zurückgenommen …" />
            </form>
          )}
        </div>
      </>
    );
  }
  const perShare = (value: number | null) => (value === null ? "–" : `${amount(value, 2)} ${stock.reportingCurrency}`);
  const split = findings.some((finding) => finding.key === "split");
  // Wer mehrere gesperrte Titel durchgeht, kommt nach dem Bestätigen gleich zum nächsten seiner Liste.
  const blocked = async () =>
    von === "/"
      ? (await watchlistView(strategie)).rows.filter(isCandidateRow).map((row) => row.stock.id)
      : (blockedFrom(db, von, await userId(), today()) ?? []);
  const next = editable && !split ? nextToConfirm(db, await blocked(), stock.id, today()) : null;
  return (
    <>
      {notice}
      <div className={state === "widersprüchlich" ? "notice error" : "notice"}>
        <div className="title-line">
          <strong>{state === "widersprüchlich" ? "Daten widersprüchlich, kein Kauf" : "Daten nicht bestätigt, kein Kauf"}</strong>
          <Help label="Erklärung zum Datenstand">
            <p>
              Gemini sucht den Geschäftsbericht heraus, die Anwendung vergleicht Aktienzahl, Gewinn und Dividende. Für gehaltene und
              beobachtete Titel geschieht das nachts von selbst; Titel mit Meldungen bei der SEC bestätigt der Abgleich mit ihr.
            </p>
            <p>
              Du kannst auch selbst vergleichen: Bei einem Hinterlegungsschein zählen Scheine: Aktien des Unternehmens geteilt durch Aktien
              je Schein.
            </p>
            <p>
              Eine Bestätigung gilt, bis sich die Aktienzahl um mehr als ein Viertel oder die Dividende um mehr als das Doppelte ändert.
              Bestand und Verkäufe berührt der Datenstand nicht.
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
        {report && (
          <p className="meta" data-lesetext>
            Von Gemini geprüft am {isoDate(report.on)}
            {report.document && (
              <>
                : <ReportLink report={report} />
              </>
            )}
            . {report.open.join(" ")} Mit denselben Zahlen kommt fast immer dasselbe heraus; von selbst sieht Gemini nach 30 Tagen wieder
            nach.
          </p>
        )}
        {split ? (
          <p className="meta">Der Split klärt sich mit dem nächsten Bericht; so lange lässt sich nichts bestätigen.</p>
        ) : (
          editable && (
            <div className="data-actions">
              {!checking && reportCanSettle(status, stock) && (
                <form action={startDataCheck.bind(null, [stock.id], stockPath(stock.id, von, { strategie }))}>
                  <PendingButton
                    className={report ? "quiet" : ""}
                    label={report ? "Trotzdem noch einmal prüfen" : "Von Gemini prüfen lassen"}
                    pendingLabel="Wird eingestellt …"
                  />
                </form>
              )}
              <form action={confirmStockData.bind(null, stock.id)}>
                {origin}
                {next && <input type="hidden" name="weiter" value={next} />}
                <PendingButton
                  className="quiet"
                  label={next ? "Selbst verglichen, stimmt; zum nächsten" : "Selbst verglichen, stimmt"}
                  pendingLabel="Wird gespeichert …"
                />
              </form>
            </div>
          )
        )}
      </div>
    </>
  );
}
