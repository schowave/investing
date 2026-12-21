// Abschnitt „Läufe der Nutzer“ der Seite „Abgleich“ (Spezifikation 6.2), nur für den Verwalter: das Grundkontingent und die
// offenen Anfragen nach mehr Läufen mit „+10“, „+20“, „dauerhaft“ und „ablehnen“.

import type { Database } from "../../data/db.ts";
import { defaultRunLimit, MAX_RUN_LIMIT, runQuota } from "../../data/runQuota.ts";
import { notifyConfigured } from "../../notify/ntfy.ts";
import { isoDate } from "../format.ts";
import { decideRunRequest, setDefaultRunLimit } from "../userActions.ts";

export function RunRequests({ db }: { db: Database }) {
  const open = db.runRequests({ open: true });
  const limit = defaultRunLimit(db);
  return (
    <section className="card" id="laeufe">
      <div className="card-head">
        <h2>Läufe der Nutzer</h2>
        <span className="meta">
          {open.length === 0 ? "keine offene Anfrage" : open.length === 1 ? "1 offene Anfrage" : `${open.length} offene Anfragen`}
        </span>
      </div>
      <div className="card-body stack">
        <form action={setDefaultRunLimit} className="row">
          <label htmlFor="laeufe-limit">Kontingent je Nutzer und Monat</label>
          <input
            id="laeufe-limit"
            name="limit"
            className="amount"
            type="number"
            min={0}
            max={MAX_RUN_LIMIT}
            step={1}
            defaultValue={limit}
          />
          <button type="submit" className="quiet">
            Speichern
          </button>
          <span className="meta">
            Ein Lauf ist ein eingestufter Titel; deine eigenen zählen nicht.
            {notifyConfigured() ? " Neue Anfragen kommen über ntfy." : " Für Benachrichtigungen aufs Telefon fehlt NTFY_TOPIC."}
          </span>
        </form>
        {open.map((request) => {
          const quota = runQuota(db, request.userId);
          return (
            <form key={request.id} action={decideRunRequest.bind(null, request.id)} className="stack run-request">
              <p>
                <strong>{request.name}</strong> bittet am {isoDate(request.createdAt.slice(0, 10))} um mehr Läufe
                {request.reason ? `: „${request.reason}“` : "."}{" "}
                <span className="meta">
                  Diesen Monat {quota.used} von {quota.base + quota.granted} genutzt.
                </span>
              </p>
              <div className="row">
                <button type="submit" name="entscheidung" value="plus10">
                  +10 diesen Monat
                </button>
                <button type="submit" name="entscheidung" value="plus20" className="quiet">
                  +20 diesen Monat
                </button>
                <label className="meta" htmlFor={`limit-${request.id}`}>
                  dauerhaft
                </label>
                <input
                  id={`limit-${request.id}`}
                  name="limit"
                  className="amount"
                  type="number"
                  min={0}
                  max={MAX_RUN_LIMIT}
                  step={1}
                  defaultValue={quota.base + 10}
                />
                <button type="submit" name="entscheidung" value="dauerhaft" className="quiet">
                  Kontingent ändern
                </button>
                <button type="submit" name="entscheidung" value="ablehnen" className="quiet">
                  Ablehnen
                </button>
              </div>
            </form>
          );
        })}
      </div>
    </section>
  );
}
