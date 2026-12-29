// Abschnitt „Nachricht bei neuen Aufgaben“ der Seite „Konto“ (Spezifikation 6.6): das eigene Thema bei ntfy, ein- und ausschalten.

import { Help } from "../help.tsx";
import { PendingButton } from "../pendingButton.tsx";
import { saveNotifications } from "../userActions.ts";

export function Notifications(props: { topic: string | null; suggestion: string; viewing: boolean; result: string | undefined }) {
  const { topic, suggestion, viewing, result } = props;
  return (
    <section className="card" id="nachricht">
      <div className="card-head">
        <div className="title-line">
          <h2>Nachricht bei neuen Aufgaben</h2>
          <Help label="Wie bekomme ich sie aufs Telefon?">
            <p>
              App „ntfy“ installieren und dort dasselbe Thema abonnieren. Es ist wie ein Passwort: Wer es kennt, liest mit; deshalb nennt
              die Nachricht nur Anzahlen, keine Titel und Beträge.
            </p>
          </Help>
        </div>
        <span className="meta">{topic ? "an" : "aus"}</span>
      </div>
      <div className="card-body stack">
        <p>Höchstens eine je Nacht, nur wenn ein Vorschlag oder eine Prüfung dazukommt.</p>
        {(result === "an" || result === "aus") && (
          <div className="notice ok" role="status">
            {result === "an" ? "Eingeschaltet, die Probe ist unterwegs." : "Ausgeschaltet."}
          </div>
        )}
        {/* Das Thema ist ein Geheimnis des Nutzers; beim Ansehen steht nur, ob die Nachricht an ist. */}
        {!viewing && (
          <div className="row">
            <form className="row" action={saveNotifications}>
              <label htmlFor="thema">Thema bei ntfy</label>
              <input
                id="thema"
                className="wide"
                type="text"
                name="thema"
                defaultValue={topic ?? suggestion}
                minLength={12}
                maxLength={64}
                pattern="[A-Za-z0-9_\-]+"
                required
                autoComplete="off"
              />
              <PendingButton
                className={topic ? "quiet" : ""}
                label={topic ? "Ändern" : "Einschalten"}
                pendingLabel="Probe wird geschickt …"
              />
            </form>
            {topic && (
              <form action={saveNotifications}>
                <input type="hidden" name="aus" value="1" />
                <PendingButton className="quiet" label="Ausschalten" pendingLabel="Wird gespeichert …" />
              </form>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
