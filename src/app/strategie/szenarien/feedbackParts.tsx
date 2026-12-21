import type { ScenarioFeedback } from "../../../data/db.ts";
import type { Strategy } from "../../../strategies/index.ts";
import { submitScenarioFeedback } from "../../actions.ts";
import { isoDate } from "../../format.ts";
import { STATUS_LABEL, VERDICT_LABEL } from "../../scenarioFeedback.ts";

const VERDICT_TONE = { passt: "ok", "passt-nicht": "bad", fehlt: "warn" } as const;

/** Bisherige Rückmeldungen mit Urteil, Stand und Antwort. */
export function FeedbackList({ items }: { items: readonly ScenarioFeedback[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="feedback-list">
      {items.map((item) => (
        <li key={item.id}>
          <div className="feedback-head">
            <span className={`tag ${VERDICT_TONE[item.verdict]}`}>{VERDICT_LABEL[item.verdict]}</span>
            <span className="meta">
              {item.author}, {isoDate(item.createdAt.slice(0, 10))}, Version {item.version} · {STATUS_LABEL[item.status]}
            </span>
          </div>
          {item.text && <p>{item.text}</p>}
          {item.answer && (
            <p className="feedback-answer">
              <span className="meta">Antwort{item.answeredAt ? ` vom ${isoDate(item.answeredAt.slice(0, 10))}` : ""}:</span> {item.answer}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

interface FormProps {
  strategy: Strategy;
  feature: string;
  author: string;
}

/** Rückmeldung zu einem Szenario: passt oder passt nicht, mit Begründung. */
export function ScenarioFeedbackForm({ strategy, feature, author, scenario }: FormProps & { scenario: string }) {
  return (
    <details className="feedback-form no-print">
      <summary>Rückmeldung geben</summary>
      <form action={submitScenarioFeedback}>
        <Hidden strategy={strategy} feature={feature} scenario={scenario} />
        <fieldset className="verdicts">
          <legend className="meta">Entspricht das Szenario der Strategie?</legend>
          <label>
            <input type="radio" name="urteil" value="passt" defaultChecked /> passt
          </label>
          <label>
            <input type="radio" name="urteil" value="passt-nicht" /> passt nicht
          </label>
        </fieldset>
        <FeedbackFields author={author} placeholder="Was soll anders herauskommen, und warum? Bei „passt“ freiwillig." required={false} />
      </form>
    </details>
  );
}

/** Rückmeldung zum ganzen Thema: ein Szenario, das fehlt. */
export function MissingScenarioForm({ strategy, feature, author }: FormProps) {
  return (
    <form action={submitScenarioFeedback} className="card card-body feedback-missing no-print" id="rueckmeldung">
      <h2>Fehlt ein Szenario?</h2>
      <p className="hint">Beschreib den Fall mit Zahlen, wenn möglich: was gegeben ist und was die Strategie dann tun soll.</p>
      <Hidden strategy={strategy} feature={feature} scenario="" />
      <input type="hidden" name="urteil" value="fehlt" />
      <FeedbackFields author={author} placeholder="Angenommen … Wenn … Dann …" required />
    </form>
  );
}

function Hidden({ strategy, feature, scenario }: { strategy: Strategy; feature: string; scenario: string }) {
  return (
    <>
      <input type="hidden" name="strategie" value={strategy.id} />
      <input type="hidden" name="thema" value={feature} />
      <input type="hidden" name="szenario" value={scenario} />
    </>
  );
}

function FeedbackFields({ author, placeholder, required }: { author: string; placeholder: string; required: boolean }) {
  return (
    <>
      <textarea name="text" rows={3} maxLength={4000} placeholder={placeholder} required={required} aria-label="Begründung" />
      <div className="feedback-submit">
        {/* Der Name kommt aus der Anmeldung; ändern lässt er sich auf der Seite „Konto“. */}
        <span className="meta">als {author}</span>
        <button type="submit">Absenden</button>
      </div>
    </>
  );
}
