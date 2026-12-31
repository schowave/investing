import { notFound } from "next/navigation";
import { providerReady } from "../../data/claude.ts";
import {
  chosenModel,
  defaultModel,
  KEY_PROVIDERS,
  type KeyProvider,
  keyState,
  MODEL_TASKS,
  MODELS,
  type ModelTask,
  modelLabel,
  PROVIDER_NAME,
  providerOf,
  selectedModel,
} from "../../data/models.ts";
import { priceOf } from "../../jobs/judgeCost.ts";
import { germanNumber } from "../../numbers.ts";
import { isoDate } from "../format.ts";
import { Help } from "../help.tsx";
import { PendingButton } from "../pendingButton.tsx";
import { credentials, database, today } from "../server.ts";
import { session } from "../session.ts";
import { removeProviderKey, saveModels, saveProviderKey } from "../settingsActions.ts";

export const dynamic = "force-dynamic";

const TASKS: Record<ModelTask, { title: string; text: string }> = {
  recherche: { title: "Recherche", text: "Sucht vor dem Einstufen im Netz nach Nachrichten und Berichten." },
  einstufen: { title: "Einstufen", text: "Schlägt die Abzüge der Urteilsfaktoren vor." },
  daten: { title: "Daten nachprüfen", text: "Vergleicht unsere Zahlen mit dem Geschäftsbericht; geht nur mit Gemini." },
  bericht: { title: "Berichte lesen", text: "Schlägt Abschlüsse aus einem Bericht vor; geht nur mit Gemini." },
};

const KEYS: Record<KeyProvider, { where: string; href: string }> = {
  claude: { where: "platform.claude.com", href: "https://platform.claude.com/keys/api-keys" },
  gemini: { where: "Google AI Studio", href: "https://aistudio.google.com/apikey" },
};

const SAVED: Record<string, string> = {
  modelle: "Modelle gespeichert; sie gelten ab dem nächsten Aufruf.",
  claude: "Schlüssel für Claude gespeichert.",
  gemini: "Schlüssel für Gemini gespeichert.",
};

/** „Claude Opus 5.6 (4 / 20 $)“; ohne hinterlegten Preis nur der Name. */
function optionLabel(model: string): string {
  const price = priceOf(model, today());
  return price ? `${modelLabel(model)} (${germanNumber(price.input, 2, 0)} / ${germanNumber(price.output, 2, 0)} $)` : modelLabel(model);
}

/**
 * Seite „Einstellungen“ (nur Verwalter, Spezifikation 6): welches Sprachmodell welche Aufgabe macht und die Schlüssel der
 * Anbieter (verschlüsselt, nie angezeigt).
 */
export default async function Settings(props: { searchParams: Promise<{ fehler?: string; gespeichert?: string; entfernt?: string }> }) {
  const query = await props.searchParams;
  const { admin, viewing } = await session();
  if (!admin) notFound();
  const db = database();
  const { storable } = credentials();
  const removed = KEY_PROVIDERS.find((provider) => provider === query.entfernt);
  return (
    <>
      <div className="title-row">
        <h1>Einstellungen</h1>
      </div>
      {query.fehler && <div className="notice error">{query.fehler}</div>}
      {query.gespeichert && SAVED[query.gespeichert] && (
        <div className="notice ok" role="status">
          {SAVED[query.gespeichert]}
        </div>
      )}
      {removed && (
        <div className="notice ok" role="status">
          Schlüssel für {PROVIDER_NAME[removed]} entfernt.
        </div>
      )}
      <section className="card" id="modelle">
        <div className="card-head">
          <div className="title-line">
            <h2>Modelle</h2>
            <Help label="Was bedeuten die Preise?">
              <p>
                Listenpreis je Million Tokens, Eingabe / Ausgabe; Suchen im Netz kosten extra. Was die Modelle im Monat gekostet haben,
                steht unter Abgleich.
              </p>
            </Help>
          </div>
        </div>
        <form className="card-body stack credentials" action={saveModels}>
          <fieldset className="plain" disabled={viewing}>
            {MODEL_TASKS.map((task) => (
              <div key={task}>
                <label className="row">
                  <span className="factor">{TASKS[task].title}</span>
                  <select name={task} defaultValue={selectedModel(task, db) ?? ""} aria-describedby={`${task}-text`}>
                    <option value="">Vorgabe: {optionLabel(defaultModel(task))}</option>
                    {MODELS.filter((model) => model.tasks.includes(task)).map((model) => (
                      <option key={model.id} value={model.id}>
                        {optionLabel(model.id)}
                      </option>
                    ))}
                  </select>
                </label>
                <span className="hint" id={`${task}-text`}>
                  {TASKS[task].text}
                  {!providerReady(providerOf(chosenModel(task))) && (
                    <span className="tag bad">Schlüssel für {PROVIDER_NAME[providerOf(chosenModel(task))]} fehlt</span>
                  )}
                </span>
              </div>
            ))}
            <div className="row">
              <PendingButton label="Speichern" pendingLabel="Speichert …" />
            </div>
          </fieldset>
        </form>
      </section>
      <section className="card" id="schluessel">
        <div className="card-head">
          <h2>Schlüssel</h2>
          <span className="meta">verschlüsselt, nie angezeigt</span>
        </div>
        {!storable && (
          <p className="card-body notice">
            Speichern nicht möglich: dem Server fehlt der Schlüssel (<code>CREDENTIALS_KEY</code>).
          </p>
        )}
        {KEY_PROVIDERS.map((provider) => {
          const state = keyState(db, provider);
          return (
            <div className="card-body stack credentials" key={provider}>
              <div className="row">
                <h3>{PROVIDER_NAME[provider]}</h3>
                <span className="meta">
                  {state === null
                    ? providerReady(provider)
                      ? "nicht nötig, angemeldet per ant auth login"
                      : "fehlt"
                    : state === "umgebung"
                      ? "aus der Umgebung des Servers"
                      : `hinterlegt am ${isoDate(state.saved.slice(0, 10))}`}
                </span>
              </div>
              <p className="meta">
                Anlegen auf{" "}
                <a href={KEYS[provider].href} target="_blank" rel="noreferrer">
                  {KEYS[provider].where}
                </a>
                ; abgerechnet wird dort nach Verbrauch.
              </p>
              <form action={saveProviderKey.bind(null, provider)}>
                <fieldset className="plain" disabled={viewing || !storable}>
                  <label className="row">
                    <span className="factor">API-Key</span>
                    <input
                      name="schluessel"
                      type="password"
                      autoComplete="off"
                      required
                      maxLength={500}
                      placeholder={state ? "zum Ersetzen neu eingeben" : undefined}
                    />
                  </label>
                  <div className="row">
                    <PendingButton label={state ? "Ersetzen" : "Speichern"} pendingLabel="Prüft den Schlüssel …" />
                  </div>
                </fieldset>
              </form>
              {state !== null && state !== "umgebung" && !viewing && (
                <form action={removeProviderKey.bind(null, provider)}>
                  <button className="quiet" type="submit">
                    Entfernen
                  </button>
                </form>
              )}
            </div>
          );
        })}
      </section>
    </>
  );
}
