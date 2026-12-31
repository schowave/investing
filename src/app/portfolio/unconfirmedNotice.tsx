// Titel, die ein Portfolio nur mangels bestätigter Daten nicht kauft (Szenario P15 und U7): auf seiner Seite und in der Übersicht gleich.

import Link from "next/link";
import { Fragment } from "react";
import type { Database } from "../../data/db.ts";
import { dueReportChecks } from "../../data/reportCheck.ts";
import { activeDataCheck } from "../../jobs/dataCheck.ts";
import type { PortfolioView } from "../../portfolio/portfolioView.ts";
import { startDataCheck } from "../actions.ts";
import { LiveUpdate } from "../liveUpdate.tsx";
import { PendingButton } from "../pendingButton.tsx";
import { today } from "../server.ts";

export function UnconfirmedNotice(props: {
  db: Database;
  view: PortfolioView;
  name: (stockId: string) => string;
  stockHref: (stockId: string) => string;
  /** Seite, auf der man danach steht. */
  here: string;
  /** Darf Läufe starten. */
  operator: boolean;
}) {
  const { db, view, name, stockHref, here, operator } = props;
  const { unconfirmed } = view;
  // Alle Titel, nicht nur die noch gesperrten: Während des Laufs fallen bestätigte schon heraus.
  const checking = activeDataCheck(db, [...view.rows.map((row) => row.id), ...unconfirmed]);
  // Was mit denselben Zahlen schon ein Ergebnis hat, kostet nur noch einmal Geld; einzeln geht es auf der Aktienseite trotzdem.
  const due = operator && checking === null ? dueReportChecks(db, unconfirmed, today(), new Date()) : [];
  return (
    <>
      {unconfirmed.length > 0 && (
        <details className="notice">
          <summary>{unconfirmed.length === 1 ? "Ein Titel" : `${unconfirmed.length} Titel`} ohne bestätigte Daten, kein Kauf</summary>
          {unconfirmed.map((id, index) => (
            <Fragment key={id}>
              {index > 0 && ", "}
              <Link href={stockHref(id)} prefetch={false}>
                {name(id)}
              </Link>
            </Fragment>
          ))}
          {due.length > 0 && (
            <form action={startDataCheck.bind(null, due, here)} className="data-actions">
              <PendingButton
                className="quiet"
                label={
                  due.length === unconfirmed.length
                    ? "Alle von Gemini prüfen lassen"
                    : `${due.length} noch ungeprüfte von Gemini prüfen lassen`
                }
                pendingLabel="Wird eingestellt …"
              />
            </form>
          )}
          {operator && checking === null && due.length === 0 && (
            <p className="meta">Nichts Neues zu prüfen; Gemini sieht nach 30 Tagen oder bei neuen Zahlen wieder nach.</p>
          )}
        </details>
      )}
      <LiveUpdate
        active={checking !== null}
        running={`Daten werden mit SEC und Geschäftsbericht verglichen${checking?.progressTotal ? `: ${checking.progressDone ?? 0} von ${checking.progressTotal}` : ""} …`}
        done={
          <>
            Daten nachgeprüft. <Link href="/abgleich">Protokoll</Link>
          </>
        }
      />
    </>
  );
}
