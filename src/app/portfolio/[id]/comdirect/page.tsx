import Link from "next/link";
import { notFound } from "next/navigation";
import { MAX_OPEN_CHALLENGES, openChallenges } from "../../../../comdirect/abruf.ts";
import type { Preview, RowStatus } from "../../../../comdirect/bestand.ts";
import { findVorgang, VORGANG_MINUTES } from "../../../../comdirect/vorgang.ts";
import {
  applyComdirect,
  cancelComdirect,
  chooseComdirectDepot,
  confirmComdirectTan,
  retryComdirect,
  startComdirect,
} from "../../../comdirectActions.ts";
import { amount } from "../../../format.ts";
import { PendingButton } from "../../../pendingButton.tsx";
import { credentials } from "../../../server.ts";
import { ownPortfolio, session } from "../../../session.ts";

export const dynamic = "force-dynamic";

const euro = (value: number | null) => (value === null ? "–" : `${amount(value, 2)} €`);
const pieces = (value: number) => (value === 0 ? "–" : amount(value, value % 1 === 0 ? 0 : 4));
const STATUS: Record<RowStatus, { text: string; tag: string }> = {
  neu: { text: "neu", tag: "ok" },
  geändert: { text: "geändert", tag: "warn" },
  weg: { text: "fällt weg", tag: "bad" },
  gleich: { text: "gleich", tag: "" },
};

function Vorschau({ preview }: { preview: Preview }) {
  const changed = preview.rows.filter((r) => r.status !== "gleich").length;
  return (
    <>
      <dl className="card figures">
        <div className="figure">
          <dt>Barbestand</dt>
          <dd>{euro(preview.cash.after)}</dd>
          <span className="sub">bisher {euro(preview.cash.before)}; Verrechnungskonto</span>
        </div>
        <div className="figure">
          <dt>Sonstige Anlagen</dt>
          <dd>{euro(preview.other.after)}</dd>
          <span className="sub">bisher {euro(preview.other.before)}; Kurswert</span>
        </div>
        <div className="figure">
          <dt>Aktien</dt>
          <dd>{preview.shares.size}</dd>
          <span className="sub">{changed === 0 ? "keine Änderung" : `${changed} ${changed === 1 ? "Änderung" : "Änderungen"}`}</span>
        </div>
      </dl>

      <section className="card">
        <div className="card-head">
          <h2>Aktien im Bestand</h2>
          <span className="meta">zugeordnet über die ISIN</span>
        </div>
        {preview.rows.length === 0 ? (
          <p className="empty">Keine Aktie im Datenvorrat.</p>
        ) : (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Aktie</th>
                  <th className="num">bisher</th>
                  <th className="num">neu</th>
                  <th>Änderung</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((row) => (
                  <tr key={row.stockId}>
                    <td>
                      <div className="stock-cell">
                        <span className="name">{row.name}</span>
                        <small>
                          {row.stockId}
                          <span className="wide-only">{row.isin ? ` · ${row.isin}` : ""}</span>
                        </small>
                      </div>
                    </td>
                    <td className="num">{pieces(row.before)}</td>
                    <td className="num">{pieces(row.after)}</td>
                    <td>
                      <span className={`tag ${STATUS[row.status].tag}`}>{STATUS[row.status].text}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {preview.others.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>Sonstige Anlagen</h2>
            <span className="meta">Fonds, ETF, Anleihen, Zertifikate</span>
          </div>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Position</th>
                  <th className="num">Kurswert</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {preview.others.map((other, index) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: Eine ISIN kann in mehreren Lagerstellen vorkommen.
                  <tr key={index}>
                    <td>
                      <span className="name">{other.name}</span>
                      <small>{other.isin ?? `WKN ${other.wkn}`}</small>
                    </td>
                    <td className="num">{euro(other.valueEur)}</td>
                    <td>
                      {other.pendingImport && <span className="tag warn">wird aufgenommen</span>}
                      {other.notFound && <span className="tag">nicht beim Anbieter</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}

export default async function ComdirectPage(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ vorgang?: string; fehler?: string; hinweis?: string }>;
}) {
  const id = Number((await props.params).id);
  const query = await props.searchParams;
  // Abrufen darf jeder für eigene Portfolios, mit seinen Zugangsdaten (Spezifikation 6.1); beim Ansehen nicht.
  const { user, viewing } = await session();
  if (viewing) notFound();
  const portfolio = Number.isInteger(id) ? await ownPortfolio(id) : null;
  if (!portfolio) notFound();
  const configured = credentials().status(user.id).comdirect !== null;
  const vorgang = query.vorgang ? findVorgang(query.vorgang, portfolio.id) : null;
  const state = vorgang?.state ?? null;
  const back = `/portfolio/${portfolio.id}`;
  const blocked = openChallenges() >= MAX_OPEN_CHALLENGES;

  let finding: string;
  if (!configured) finding = "Zugangsdaten für die comdirect fehlen.";
  else if (!state) finding = "Melde dich mit deiner PIN an und bestätige mit einer TAN.";
  else if (state.step === "tan")
    finding =
      state.challenge.typ === "P_TAN_PUSH"
        ? "Bestätige in der comdirect-App, dann „Weiter“."
        : "Scanne die Grafik mit der App und tippe die TAN ein.";
  else if (state.step === "freigegeben") finding = "TAN freigegeben, Depot oder Bestand ließen sich nicht laden.";
  else if (state.step === "depot") finding = "Mehrere Depots: welches gehört zu diesem Portfolio?";
  else finding = `Vorschau aus Depot ${state.depot.displayId}; „Übernehmen“ ersetzt den ganzen Bestand von „${portfolio.name}“.`;

  return (
    <>
      <Link className="crumb" href={back}>
        ← {portfolio.name}
      </Link>
      <div className="title-row">
        <div>
          <h1>Bestand aus der comdirect</h1>
          <p className="finding">{finding}</p>
        </div>
      </div>

      {query.fehler && <div className="notice error">{query.fehler}</div>}
      {query.hinweis && state && <div className="notice">{query.hinweis}</div>}
      {query.vorgang && !vorgang && <div className="notice">Abruf abgelaufen; bitte neu starten.</div>}

      {!configured && (
        <section className="card">
          <div className="card-body stack">
            <p>
              Schalte den API-Zugang im Online-Banking der comdirect frei und hinterlege Client-ID, Client-Secret und Zugangsnummer unter{" "}
              <Link href="/konto">Konto</Link>.
            </p>
          </div>
        </section>
      )}

      {configured && !state && (
        <form className="card" action={startComdirect.bind(null, portfolio.id)}>
          <div className="card-head">
            <h2>Anmelden</h2>
            <span className="meta">die PIN wird nicht gespeichert</span>
          </div>
          <div className="card-body stack">
            <label className="row">
              <span className="factor">PIN</span>
              <input type="password" name="pin" autoComplete="off" required maxLength={128} />
            </label>
            {blocked && (
              <label className="meta confirm">
                <input type="checkbox" name="zaehler" required /> Schon {openChallenges()} TAN-Anforderungen ohne Freigabe (bei fünf sperrt
                die comdirect). Ich habe mich seitdem im Online-Banking angemeldet.
              </label>
            )}
            <p className="hint">
              Fünf TAN-Anforderungen ohne Freigabe oder drei falsche TANs sperren den Zugang. Der Abruf verfällt nach {VORGANG_MINUTES}{" "}
              Minuten.
            </p>
            <div>
              <PendingButton label="Anmelden und TAN anfordern" pendingLabel="Melde an …" />
            </div>
          </div>
        </form>
      )}

      {vorgang && state?.step === "tan" && (
        <form className="card" action={confirmComdirectTan.bind(null, portfolio.id, vorgang.id)}>
          <div className="card-head">
            <h2>{state.challenge.typ === "P_TAN_PUSH" ? "pushTAN" : "photoTAN"}</h2>
          </div>
          <div className="card-body stack">
            {state.challenge.typ === "P_TAN" ? (
              <>
                {/* biome-ignore lint/performance/noImgElement: Grafik der Bank als data-URL, nichts zu optimieren. */}
                <img className="phototan" src={`data:image/png;base64,${state.challenge.image}`} alt="photoTAN-Grafik zum Scannen" />
                <label className="row">
                  <span className="factor">TAN</span>
                  <input type="text" name="tan" inputMode="numeric" autoComplete="one-time-code" required pattern="\d{6}" />
                </label>
              </>
            ) : (
              <p className="hint">Wartet bis zu 45 Sekunden auf die Bestätigung in der App.</p>
            )}
            <div className="row">
              <PendingButton
                label="Weiter"
                pendingLabel={state.challenge.typ === "P_TAN_PUSH" ? "Warte auf Bestätigung …" : "Prüfe TAN …"}
              />
            </div>
          </div>
        </form>
      )}

      {vorgang && state?.step === "freigegeben" && (
        <form action={retryComdirect.bind(null, portfolio.id, vorgang.id)}>
          <PendingButton label="Erneut laden (ohne neue TAN)" pendingLabel="Lade …" />
        </form>
      )}

      {vorgang && (state?.step === "depot" || state?.step === "vorschau") && state.depots.length > 1 && (
        <form className="card" action={chooseComdirectDepot.bind(null, portfolio.id, vorgang.id)}>
          <div className="card-head">
            <h2>Depot</h2>
            <span className="meta">wird bei der Übernahme gemerkt</span>
          </div>
          <div className="card-body row">
            <select name="depot" aria-label="Depot" defaultValue={state.step === "vorschau" ? state.depot.id : undefined}>
              {state.depots.map((depot) => (
                <option key={depot.id} value={depot.id}>
                  Depot {depot.displayId}
                </option>
              ))}
            </select>
            <PendingButton label={state.step === "vorschau" ? "Anderes Depot laden" : "Weiter"} pendingLabel="Lade …" className="quiet" />
          </div>
        </form>
      )}

      {vorgang && state?.step === "vorschau" && (
        <>
          {state.preview.warnings.length > 0 && (
            <div className="notice">
              {state.preview.warnings.map((w) => (
                <div key={w}>{w}</div>
              ))}
            </div>
          )}
          <Vorschau preview={state.preview} />
          <div className="row">
            {state.stand.complete && (
              <form action={applyComdirect.bind(null, portfolio.id, vorgang.id)}>
                <PendingButton label="Übernehmen" pendingLabel="Übernehme …" />
              </form>
            )}
            {state.preview.missingIsins.length > 0 && (
              <span className="meta">
                {state.preview.missingIsins.length === 1 ? "Eine Aktie wird" : `${state.preview.missingIsins.length} Aktien werden`} danach
                aufgenommen; der nächste Abruf ordnet sie zu.
              </span>
            )}
          </div>
        </>
      )}

      {vorgang && (
        <form action={cancelComdirect.bind(null, portfolio.id, vorgang.id)}>
          <button className="quiet" type="submit">
            Abbrechen
          </button>
        </form>
      )}
    </>
  );
}
