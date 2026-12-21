// Abschnitt „Läufe“ der Seite „Konto“ (Spezifikation 6.2): wie viel vom Kontingent dieses Monats genutzt ist, mehr erfragen und
// was aus den Anfragen wurde.

import type { RunRequest } from "../../data/db.ts";
import type { RunQuota } from "../../data/runQuota.ts";
import { isoDate } from "../format.ts";
import { requestMoreRuns } from "../userActions.ts";

const outcome = (request: RunRequest) => {
  if (request.status === "offen") return "offen";
  if (request.status === "abgelehnt") return "abgelehnt";
  if (request.newLimit !== null) return `freigegeben: dauerhaft ${request.newLimit} im Monat`;
  return `freigegeben: ${request.granted} mehr im ${request.month ?? "Monat"}`;
};

export function RunsSection(props: {
  /** `null` beim Verwalter: Seine Läufe zählen nicht. */
  quota: RunQuota | null;
  requests: RunRequest[];
  viewing: boolean;
  asked: boolean;
}) {
  const { quota, requests, viewing } = props;
  const open = requests.some((request) => request.status === "offen");
  return (
    <section className="card" id="laeufe">
      <div className="card-head">
        <h2>Läufe</h2>
        <span className="meta">Einstufungen durch den Einstufer, je Titel ein Lauf</span>
      </div>
      <div className="card-body stack">
        {quota === null ? (
          <p>Als Verwalter hast du kein Kontingent; deine Läufe zählen nicht.</p>
        ) : (
          <>
            <p>
              Diesen Monat <strong>{quota.used}</strong> von {quota.base + quota.granted} Läufen genutzt, noch{" "}
              <strong>{quota.remaining}</strong>. Kontingent {quota.base} im Monat{quota.personal ? " (für dich eingestellt)" : ""}
              {quota.granted > 0 ? `, dazu ${quota.granted} für diesen Monat freigegeben` : ""}.
            </p>
            {props.asked && (
              <div className="notice ok" role="status">
                Anfrage gesendet. Der Verwalter entscheidet; hier steht dann, was daraus wurde.
              </div>
            )}
            {!viewing && !open && (
              <form action={requestMoreRuns} className="stack">
                <label htmlFor="begruendung">Mehr Läufe erfragen</label>
                <textarea
                  id="begruendung"
                  name="begruendung"
                  rows={2}
                  maxLength={500}
                  placeholder="Wofür, etwa: für die zwölf Titel aus meinem neuen Depot"
                />
                <div>
                  <button type="submit" className="quiet">
                    Anfrage senden
                  </button>
                </div>
              </form>
            )}
            {open && <p className="meta">Deine Anfrage ist offen; eine neue geht, sobald sie entschieden ist.</p>}
          </>
        )}
        {requests.length > 0 && (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Angefragt</th>
                  <th>Begründung</th>
                  <th>Ergebnis</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((request) => (
                  <tr key={request.id}>
                    <td>{isoDate(request.createdAt.slice(0, 10))}</td>
                    <td className="wrap">{request.reason || "–"}</td>
                    <td>
                      {outcome(request)}
                      {request.decidedAt ? ` (${isoDate(request.decidedAt.slice(0, 10))})` : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}
