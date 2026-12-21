import { notFound } from "next/navigation";
import { isAdmin } from "../../auth/identity.ts";
import { BROKERS } from "../../data/credentials.ts";
import { FIRST_USER_ID } from "../../data/db.ts";
import { runQuota } from "../../data/runQuota.ts";
import { isoDate } from "../format.ts";
import { Help } from "../help.tsx";
import { credentials, database } from "../server.ts";
import { session } from "../session.ts";
import { deleteUser, removeUserCredentials, viewAs } from "../userActions.ts";

export const dynamic = "force-dynamic";

const day = (iso: string | null) => (iso ? isoDate(iso.slice(0, 10)) : "–");

/** Genutzte Läufe dieses Monats von seinem Kontingent; Verwalter haben keines. */
function runsCell(user: { id: number; email: string | null }): string {
  if (user.email !== null && isAdmin(user.email)) return "Verwalter";
  const quota = runQuota(database(), user.id);
  return `${quota.used} von ${quota.base + quota.granted}`;
}

/**
 * Seite „Nutzer“ (nur Verwalter, Spezifikation 6): alle Nutzer mit Besuchen und Umfang ihrer Daten, „Ansehen“ (nur lesen,
 * protokolliert), ob Zugangsdaten hinterlegt sind (lesen kann sie hier niemand, nur entfernen) und „Löschen“ (nach einer Sicherung). Wer hereinkommt, bestimmt die Liste in Cloudflare Access.
 */
export default async function Users(props: { searchParams: Promise<{ fehler?: string; geloescht?: string; entfernt?: string }> }) {
  const query = await props.searchParams;
  const { viewer, admin, viewing } = await session();
  if (!admin) notFound();
  const users = database().users();
  const vault = credentials();
  return (
    <>
      <div className="title-row">
        <div>
          <div className="title-line">
            <h1>Nutzer</h1>
            <Help label="Wie kommen Nutzer dazu?">
              <p>Wer sich anmelden darf, steht in der Access-Anwendung bei Cloudflare; beim ersten Besuch entsteht hier der Nutzer.</p>
            </Help>
          </div>
          <p className="finding">{users.length === 1 ? "Ein Nutzer" : `${users.length} Nutzer`}</p>
        </div>
      </div>
      {query.fehler && <div className="notice error">{query.fehler}</div>}
      {query.geloescht && (
        <div className="notice ok" role="status">
          {query.geloescht} ist gelöscht; die Sicherung davor liegt bei den anderen Sicherungen.
        </div>
      )}
      {query.entfernt && (
        <div className="notice ok" role="status">
          Zugangsdaten entfernt: {query.entfernt}.
        </div>
      )}
      <section className="card">
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Nutzer</th>
                <th>Erster Besuch</th>
                <th>Letzter Besuch</th>
                <th className="num">Portfolios</th>
                <th className="num">Titel auf Watchlists</th>
                <th className="num">Läufe im Monat</th>
                <th>Zugangsdaten</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {users.map((user) => {
                const self = user.id === viewer.id;
                const access = vault.status(user.id);
                return (
                  <tr key={user.id}>
                    <td>
                      <strong>{user.name}</strong>
                      <br />
                      <span className="meta">
                        {user.email ?? "noch ohne Anmeldung"}
                        {self ? " · du" : ""}
                        {user.id === FIRST_USER_ID ? " · Daten aus der Zeit vor den Nutzern" : ""}
                      </span>
                    </td>
                    <td>{day(user.createdAt)}</td>
                    <td>{day(user.lastSeenAt)}</td>
                    <td className="num">{user.portfolios}</td>
                    <td className="num">{user.watched}</td>
                    <td className="num">{runsCell(user)}</td>
                    <td>
                      {BROKERS.map((broker) => {
                        const state = access[broker];
                        return (
                          <div className="row" key={broker}>
                            <span className="meta">
                              {broker}: {state === null ? "fehlen" : state === "umgebung" ? "Umgebung" : `seit ${day(state.saved)}`}
                            </span>
                            {state && state !== "umgebung" && !viewing && (
                              <form action={removeUserCredentials.bind(null, user.id, broker)}>
                                <button className="quiet small" type="submit">
                                  entfernen
                                </button>
                              </form>
                            )}
                          </div>
                        );
                      })}
                    </td>
                    <td>
                      {!self && !viewing && (
                        <div className="row">
                          <form action={viewAs.bind(null, user.id)}>
                            <button className="quiet small" type="submit">
                              Ansehen
                            </button>
                          </form>
                          {user.id !== FIRST_USER_ID && (
                            <details>
                              <summary className="button quiet small">Löschen</summary>
                              <form className="stack" action={deleteUser.bind(null, user.id)}>
                                <label className="meta">
                                  <input type="checkbox" name="bestaetigt" required /> {user.name} mit {user.portfolios} Portfolios und
                                  allen Watchlists löschen; vorher wird gesichert
                                </label>
                                <button className="danger small" type="submit">
                                  Endgültig löschen
                                </button>
                              </form>
                            </details>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
