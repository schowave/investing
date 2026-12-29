// Abschnitt „Gewünschte Titel“ der Seite „Abgleich“ (Spezifikation 6.3), nur für den Verwalter: Der Wunsch ist oft nur ein Name, die
// ISIN oder das Symbol mit Börse trägt der Verwalter ein.

import type { Database } from "../../data/db.ts";
import { isoDate } from "../format.ts";
import { PendingButton } from "../pendingButton.tsx";
import { decideStockRequest } from "../userActions.ts";

export function StockRequests({ db }: { db: Database }) {
  const open = db.stockRequests({ open: true });
  if (open.length === 0) return null;
  return (
    <section className="card" id="wuensche">
      <div className="card-head">
        <h2>Gewünschte Titel</h2>
        <span className="meta">rund 11 Abrufe je Titel, kommt in den Datenvorrat</span>
      </div>
      <div className="card-body stack">
        {open.map((request) => (
          <div key={request.id} className="stack run-request">
            <p>
              <strong>{request.query}</strong>{" "}
              <span className="meta">
                von {request.name}, {isoDate(request.createdAt.slice(0, 10))}
              </span>
            </p>
            <div className="row">
              <form className="row" action={decideStockRequest.bind(null, request.id)}>
                <input
                  type="text"
                  name="titel"
                  defaultValue={request.query}
                  required
                  autoComplete="off"
                  aria-label={`ISIN oder Symbol mit Börse für ${request.query}`}
                />
                <PendingButton label="Aufnehmen" pendingLabel="Wird eingestellt …" />
              </form>
              <form action={decideStockRequest.bind(null, request.id)}>
                <input type="hidden" name="entscheidung" value="ablehnen" />
                <PendingButton className="quiet" label="Ablehnen" pendingLabel="Wird gespeichert …" />
              </form>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
