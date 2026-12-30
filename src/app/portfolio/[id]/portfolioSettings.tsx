// „Einstellungen“ der Portfolio-Seite: alles, was man einmal einstellt und nicht täglich braucht, in einer Karte im Reiter
// „Strategie und Einstellungen“ (Art, Strategie, Auswahl, Kandidaten, Löschen). Die Handgriffe des Tages stehen unter „Zu tun“ und in der Übersicht.

import type { Database, Portfolio } from "../../../data/db.ts";
import { CANDIDATES_MAX } from "../../../jobs/candidates.ts";
import type { WikifolioRun } from "../../../jobs/wikifolioRun.ts";
import { choiceKey, strategyOf } from "../../../strategies/index.ts";
import { deletePortfolio, prepareCandidatesFor, setPortfolioSelection, setPortfolioSource, setPortfolioStrategy } from "../../actions.ts";
import { isoDate } from "../../format.ts";
import { Help } from "../../help.tsx";
import { SourceFields } from "../sourceFields.tsx";
import { StrategySelect } from "../strategySelect.tsx";

export function PortfolioSettings(props: {
  portfolio: Portfolio;
  depots: ReturnType<Database["comdirectDepots"]>;
  /** Lauf „Kandidaten vorbereiten“; `null`, wo es ihn nicht gibt (Spezifikation 6.7). */
  preparing: WikifolioRun | null;
}) {
  const { portfolio, preparing } = props;
  const isModel = portfolio.source === "muster";
  return (
    <section className="card" id="einstellungen">
      <div className="card-head">
        <h2>Einstellungen</h2>
      </div>
      <div className="settings">
        {!isModel && (
          <>
            <section>
              <div className="title-line">
                <h3>Art des Portfolios</h3>
                <Help label="Was bedeuten die Arten?">
                  <p>
                    Ein Depot bei der comdirect übernimmt den Bestand aus der Bank. Ein Wikifolio gleicht nachts ab, sobald Symbol und
                    Schlüssel da sind; Kandidaten sind dann nur Titel aus seinem Anlageuniversum. Bis dahin pflegst du beide von Hand.
                  </p>
                </Help>
              </div>
              <form className="stack" action={setPortfolioSource.bind(null, portfolio.id)}>
                <SourceFields
                  source={portfolio.source}
                  depots={props.depots}
                  depotId={portfolio.comdirectDepotId}
                  wikifolio={portfolio.wikifolio}
                />
                <button className="quiet" type="submit">
                  Speichern
                </button>
              </form>
            </section>
            <section>
              <div className="title-line">
                <h3>Strategie</h3>
                <Help label="Was bewirkt ein Wechsel?">
                  <p>
                    Ein Wechsel gilt ab sofort; die Tagesstände davor bleiben, wie sie entstanden sind. „Strategien im Vergleich“ zeigt
                    andere Strategien vorher als Vorschau.
                  </p>
                </Help>
              </div>
              <form className="row" action={setPortfolioStrategy.bind(null, portfolio.id)}>
                <StrategySelect value={choiceKey(strategyOf(portfolio))} />
                <button className="quiet" type="submit">
                  Übernehmen
                </button>
              </form>
            </section>
            <section>
              <div className="title-line">
                <h3>Auswahl</h3>
                <Help label="Was wählt die Auswahl?">
                  <p>
                    Welche Titel ins Zielportfolio dürfen: alle vollständig bewerteten der Watchlist oder nur die, die das Portfolio schon
                    hält (etwa um ein Wikifolio nachzubilden; der Rest des Ziels ist dann Bargeld).
                  </p>
                </Help>
              </div>
              <form className="row" action={setPortfolioSelection.bind(null, portfolio.id)}>
                <select name="auswahl" aria-label="Auswahl" defaultValue={portfolio.selection}>
                  <option value="watchlist">Watchlist</option>
                  <option value="bestand">nur Bestand</option>
                </select>
                <button className="quiet" type="submit">
                  Übernehmen
                </button>
              </form>
            </section>
          </>
        )}
        {preparing && (
          <section id="kandidaten">
            <div className="title-line">
              <h3>Neue Kandidaten</h3>
              <Help label="Was tut „Kandidaten vorbereiten“?">
                <p>
                  Der Lauf nimmt die renditestärksten Titel des Datenvorrats, die nicht auf der Watchlist stehen
                  {portfolio.wikifolio ? " und im Wikifolio handelbar sind" : ""}, lädt ihre Abschlüsse, Dividenden und Splits neu, lässt
                  sie mit Recherche einstufen und speichert die Bewertung. Auf die Watchlist kommt nur, was danach vollständig bewertet,
                  nicht ausgeschlossen und besser als der schwächste Titel des Zielportfolios ist. Vorher stuft er ein, was im Portfolio nur
                  noch auf das Urteil wartet.
                </p>
                <p>Orders gibt er nicht auf: Die stehen danach unter „Zu tun“.</p>
              </Help>
            </div>
            <form className="stack" action={prepareCandidatesFor.bind(null, portfolio.id)}>
              <div className="row">
                <label className="field">
                  Neue Titel je Lauf
                  <input
                    name="anzahl"
                    type="number"
                    min={0}
                    max={CANDIDATES_MAX}
                    step={1}
                    inputMode="numeric"
                    required
                    defaultValue={portfolio.autoCandidates > 0 ? portfolio.autoCandidates : 5}
                  />
                </label>
                <button className="quiet" type="submit" name="nachts" value="1">
                  Jede Nacht so viele (0 = aus)
                </button>
                <button className="quiet" type="submit" disabled={preparing.active !== null}>
                  {preparing.active ? "Läuft …" : "Jetzt vorbereiten"}
                </button>
              </div>
              <p className="meta">
                {portfolio.autoCandidates > 0 ? `Jede Nacht bis zu ${portfolio.autoCandidates}` : "Nachts aus"}
                {preparing.latest?.finishedAt ? `, zuletzt am ${isoDate(preparing.latest.finishedAt.slice(0, 10))}` : ""}
                {preparing.latest?.summary ? `: ${preparing.latest.summary}` : ""}.
              </p>
            </form>
          </section>
        )}
        <section>
          <h3>Portfolio löschen</h3>
          <form className="stack" action={deletePortfolio.bind(null, portfolio.id)}>
            <label className="row meta">
              <input type="checkbox" name="confirm" required /> Ja, „{portfolio.name}“ mit allen Positionen löschen
            </label>
            <button className="danger" type="submit">
              Endgültig löschen
            </button>
          </form>
        </section>
      </div>
    </section>
  );
}
