import { isAdmin } from "../../auth/identity.ts";
import type { Broker, CredentialState } from "../../data/credentials.ts";
import { runQuota } from "../../data/runQuota.ts";
import { isoDate } from "../format.ts";
import { Help } from "../help.tsx";
import { credentials, database } from "../server.ts";
import { session } from "../session.ts";
import { removeCredentials, renameSelf, saveCredentials } from "../userActions.ts";
import { RunsSection } from "./runs.tsx";

export const dynamic = "force-dynamic";

const when = (iso: string) => `${isoDate(iso.slice(0, 10))}, ${iso.slice(11, 16)} Uhr (UTC)`;

/** Felder je Broker; die Namen sind die Schlüssel, die src/data/credentials.ts prüft. */
const FIELDS: Record<Broker, { title: string; hint: string; fields: { name: string; label: string; secret: boolean }[] }> = {
  comdirect: {
    title: "comdirect",
    hint: "API-Zugang einmal im Online-Banking freischalten; die PIN gibst du bei jedem Abruf ein, sie wird nie gespeichert.",
    fields: [
      { name: "clientId", label: "Client-ID", secret: true },
      { name: "clientSecret", label: "Client-Secret", secret: true },
      { name: "username", label: "Zugangsnummer", secret: false },
    ],
  },
  wikifolio: {
    title: "wikifolio",
    hint: "Schlüssel der Trading-API, die wikifolio nach Zustimmung ausgibt.",
    fields: [
      { name: "clientApiKey", label: "Client-API-Key", secret: true },
      { name: "userApiKey", label: "User-API-Key", secret: true },
    ],
  },
};

const stateText = (state: CredentialState) =>
  state === null ? "fehlen" : state === "umgebung" ? "aus der Umgebung des Servers" : `hinterlegt am ${when(state.saved)}`;

const SAVED: Record<string, string> = {
  "1": "Name gespeichert.",
  comdirect: "Zugangsdaten für die comdirect gespeichert.",
  wikifolio: "Schlüssel für wikifolio gespeichert.",
};

/**
 * Seite „Konto“ (Spezifikation 6): wer man ist, der Name an Rückmeldungen, die eigenen Zugangsdaten bei comdirect und wikifolio
 * (verschlüsselt, nie angezeigt) und wann ein Verwalter das Konto angesehen hat.
 */
export default async function Account(props: {
  searchParams: Promise<{ fehler?: string; gespeichert?: string; entfernt?: string; angefragt?: string }>;
}) {
  const query = await props.searchParams;
  const { user, admin, viewing } = await session();
  const db = database();
  const views = db.userViews(user.id);
  // Beim Ansehen zählt die Rolle des angesehenen Nutzers, nicht die des Verwalters.
  const userIsAdmin = viewing ? user.email !== null && isAdmin(user.email) : admin;
  const vault = credentials();
  const status = vault.status(user.id);
  return (
    <>
      <div className="title-row">
        <div>
          <div className="title-line">
            <h1>Konto</h1>
            <Help label="Wer sieht meine Daten?">
              <p>
                Angemeldet wird über Cloudflare Access. Deine Portfolios und Watchlists sieht kein anderer Nutzer; nur der Verwalter kann
                sie ansehen, jedes Mal steht unten.
              </p>
            </Help>
          </div>
          <p className="finding">
            {user.email ?? "erster Nutzer"}
            {admin && !viewing ? " · Verwalter" : ""}
          </p>
        </div>
      </div>
      {query.fehler && <div className="notice error">{query.fehler}</div>}
      {query.gespeichert && SAVED[query.gespeichert] && (
        <div className="notice ok" role="status">
          {SAVED[query.gespeichert]}
        </div>
      )}
      {query.entfernt && (query.entfernt === "comdirect" || query.entfernt === "wikifolio") && (
        <div className="notice ok" role="status">
          Zugangsdaten für {FIELDS[query.entfernt].title} entfernt.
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
      <section className="card" id="zugaenge">
        <div className="card-head">
          <h2>Zugangsdaten</h2>
          <span className="meta">verschlüsselt gespeichert; angezeigt werden sie nie, auch nicht dem Verwalter</span>
        </div>
        {!vault.storable && !viewing && (
          <p className="card-body notice">
            Speichern geht erst, wenn der Server einen Schlüssel hat (<code>CREDENTIALS_KEY</code>, Spezifikation 6.1).
          </p>
        )}
        {(Object.keys(FIELDS) as Broker[]).map((broker) => {
          const spec = FIELDS[broker];
          const state = status[broker];
          return (
            <div className="card-body stack credentials" key={broker}>
              <div className="row">
                <h3>{spec.title}</h3>
                <span className="meta">{stateText(state)}</span>
              </div>
              {!viewing && (
                <>
                  <p className="meta">{spec.hint}</p>
                  <form className="stack" action={saveCredentials.bind(null, broker)}>
                    <fieldset className="plain" disabled={!vault.storable}>
                      {spec.fields.map((field) => (
                        <label className="row" key={field.name}>
                          <span className="factor">{field.label}</span>
                          <input
                            name={field.name}
                            type={field.secret ? "password" : "text"}
                            autoComplete="off"
                            required
                            maxLength={500}
                            placeholder={state ? "zum Ersetzen neu eingeben" : undefined}
                          />
                        </label>
                      ))}
                      <div className="row">
                        <button type="submit">{state ? "Ersetzen" : "Speichern"}</button>
                      </div>
                    </fieldset>
                  </form>
                  {state && state !== "umgebung" && (
                    <form action={removeCredentials.bind(null, broker)}>
                      <button className="quiet" type="submit">
                        Entfernen
                      </button>
                    </form>
                  )}
                </>
              )}
            </div>
          );
        })}
      </section>
      <RunsSection
        quota={userIsAdmin ? null : runQuota(db, user.id)}
        requests={db.runRequests({ userId: user.id, limit: 20 })}
        viewing={viewing}
        asked={query.angefragt === "1"}
      />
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
