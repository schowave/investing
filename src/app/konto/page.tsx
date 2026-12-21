import { isoDate } from "../format.ts";
import { database } from "../server.ts";
import { session } from "../session.ts";
import { renameSelf } from "../userActions.ts";

export const dynamic = "force-dynamic";

const when = (iso: string) => `${isoDate(iso.slice(0, 10))}, ${iso.slice(11, 16)} Uhr (UTC)`;

/** Seite „Konto“ (Spezifikation 6): wer man ist, der Name an Rückmeldungen und wann ein Verwalter das Konto angesehen hat. */
export default async function Account(props: { searchParams: Promise<{ fehler?: string; gespeichert?: string }> }) {
  const query = await props.searchParams;
  const { user, admin, viewing } = await session();
  const views = database().userViews(user.id);
  return (
    <>
      <div className="title-row">
        <div>
          <h1>Konto</h1>
          <p className="finding">
            Angemeldet über Cloudflare Access als {user.email ?? "erster Nutzer"}
            {admin && !viewing ? ", Verwalter" : ""}. Deine Portfolios und Watchlists sieht kein anderer Nutzer; nur der Verwalter kann sie
            ansehen, jedes Mal steht unten.
          </p>
        </div>
      </div>
      {query.fehler && <div className="notice error">{query.fehler}</div>}
      {query.gespeichert && (
        <div className="notice ok" role="status">
          Name gespeichert.
        </div>
      )}
      <section className="card">
        <div className="card-head">
          <h2>Name</h2>
          <span className="meta">steht an deinen Rückmeldungen zu Szenarien</span>
        </div>
        <form className="card-body row" action={renameSelf}>
          <fieldset className="plain" disabled={viewing}>
            <input name="name" defaultValue={user.name} maxLength={60} required aria-label="Name" autoComplete="name" />
            <button type="submit">Speichern</button>
          </fieldset>
        </form>
      </section>
      <section className="card">
        <div className="card-head">
          <h2>Angesehen vom Verwalter</h2>
          <span className="meta">nur lesen; ändern kann er dabei nichts</span>
        </div>
        {views.length === 0 ? (
          <p className="empty">Noch nie.</p>
        ) : (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Wann</th>
                  <th>Wer</th>
                </tr>
              </thead>
              <tbody>
                {views.map((view) => (
                  <tr key={view.at}>
                    <td>{when(view.at)}</td>
                    <td>{view.viewer}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
