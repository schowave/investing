import { randomUUID } from "node:crypto";
import { isAdmin } from "../../auth/identity.ts";
import type { Broker, CredentialState } from "../../data/credentials.ts";
import { runQuota } from "../../data/runQuota.ts";
import { topicSetting } from "../../notify/nightly.ts";
import { isoDate } from "../format.ts";
import { Help } from "../help.tsx";
import { credentials, database } from "../server.ts";
import { session } from "../session.ts";
import { removeCredentials, renameSelf, saveCredentials } from "../userActions.ts";
import { Notifications } from "./notifications.tsx";
import { RunsSection } from "./runs.tsx";

export const dynamic = "force-dynamic";

const when = (iso: string) => `${isoDate(iso.slice(0, 10))}, ${iso.slice(11, 16)} Uhr (UTC)`;

/** Felder je Broker; die Namen sind die Schlüssel, die src/data/credentials.ts prüft. */
const FIELDS: Record<Broker, { title: string; hint: string; fields: { name: string; label: string; secret: boolean }[] }> = {
  comdirect: {
    title: "comdirect",
    hint: "API-Zugang im Online-Banking freischalten; die PIN wird bei jedem Abruf abgefragt, nie gespeichert.",
    fields: [
      { name: "clientId", label: "Client-ID", secret: true },
      { name: "clientSecret", label: "Client-Secret", secret: true },
      { name: "username", label: "Zugangsnummer", secret: false },
    ],
  },
  wikifolio: {
    title: "wikifolio",
    hint: "Schlüssel der Trading-API von wikifolio.",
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
  searchParams: Promise<{ fehler?: string; gespeichert?: string; entfernt?: string; angefragt?: string; nachricht?: string }>;
}) {
  const query = await props.searchParams;
  const { user, admin, viewing } = await session();
  const db = database();
  const views = db.userViews(user.id);
  const wishes = db.stockRequests({ userId: user.id, limit: 20 });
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
          <span className="meta">an deinen Rückmeldungen zu Szenarien</span>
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
          <span className="meta">verschlüsselt, nie angezeigt</span>
        </div>
        {!vault.storable && !viewing && (
          <p className="card-body notice">
            Speichern nicht möglich: dem Server fehlt der Schlüssel (<code>CREDENTIALS_KEY</code>).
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
      <Notifications
        topic={db.setting(topicSetting(user.id)) || null}
        suggestion={`investing-${randomUUID().slice(0, 13)}`}
        viewing={viewing}
        result={query.nachricht}
      />
      <RunsSection
        quota={userIsAdmin ? null : runQuota(db, user.id)}
        requests={db.runRequests({ userId: user.id, limit: 20 })}
        viewing={viewing}
        asked={query.angefragt === "1"}
      />
      {wishes.length > 0 && (
        <section className="card" id="wuensche">
          <div className="card-head">
            <h2>Gewünschte Titel</h2>
          </div>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Titel</th>
                  <th>Gewünscht</th>
                  <th>Ergebnis</th>
                </tr>
              </thead>
              <tbody>
                {wishes.map((wish) => (
                  <tr key={wish.id}>
                    <td>{wish.query}</td>
                    <td>{isoDate(wish.createdAt.slice(0, 10))}</td>
                    <td>
                      {wish.status}
                      {wish.decidedAt ? ` (${isoDate(wish.decidedAt.slice(0, 10))})` : ""}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
      <section className="card">
        <div className="card-head">
          <h2>Angesehen vom Verwalter</h2>
          <span className="meta">nur lesend</span>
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
