// Felder für die Art eines Portfolios: von Hand, Depot bei der comdirect (mit einem der bekannten Depots), eigenes Wikifolio
// (mit Symbol) oder Musterportfolio (mit Startkapital, nur beim Anlegen). Beim Anlegen und auf der Seite des Portfolios dieselben
// Felder. Sichtbar ist nur das Feld der gewählten Art (`data-art`, CSS mit `:has()`); ohne CSS stehen alle da und werden
// nach der Art ausgewertet.

import { PORTFOLIO_SOURCES, type PortfolioSource } from "../../data/db.ts";
import { DEFAULT_START_EUR } from "../../portfolio/musterportfolio.ts";

export const SOURCE_LABELS: Record<PortfolioSource, string> = {
  comdirect: "Depot bei der comdirect",
  wikifolio: "Eigenes Wikifolio",
  hand: "Von Hand",
  muster: "Musterportfolio",
};

export function SourceFields(props: {
  source: PortfolioSource;
  depots: readonly { id: string; displayId: string }[];
  depotId: string | null;
  wikifolio: string | null;
  /** Feld für das Startkapital eines Musterportfolios (nur beim Anlegen). */
  withStart?: boolean;
  /** comdirect und wikifolio anbieten: nur dem Verwalter, dessen Zugangsdaten in der Umgebung stehen (Spezifikation 6). */
  brokers: boolean;
}) {
  const { source, depots, depotId, wikifolio, withStart = false, brokers } = props;
  const offered = (key: PortfolioSource) => brokers || key === source || (key !== "comdirect" && key !== "wikifolio");
  return (
    <div className="source-fields">
      <label>
        <span className="meta">Art</span>
        <select name="art" defaultValue={source}>
          {PORTFOLIO_SOURCES.filter((key) => offered(key) && (withStart || key !== "muster" || source === "muster")).map((key) => (
            <option key={key} value={key}>
              {SOURCE_LABELS[key]}
            </option>
          ))}
        </select>
      </label>
      <label data-art="comdirect">
        <span className="meta">Depot</span>
        <select name="depot" defaultValue={depotId ?? ""}>
          <option value="">{depots.length === 0 ? "beim ersten Abruf wählen (noch keins bekannt)" : "beim ersten Abruf wählen"}</option>
          {depots.map((depot) => (
            <option key={depot.id} value={depot.id}>
              Depot {depot.displayId}
            </option>
          ))}
        </select>
      </label>
      <label data-art="wikifolio">
        <span className="meta">Symbol des Wikifolios</span>
        <input type="text" name="wikifolio" placeholder="z. B. WF0SHYSEL" autoComplete="off" defaultValue={wikifolio ?? ""} />
      </label>
      {withStart && (
        <label data-art="muster">
          <span className="meta">Startkapital</span>
          <span className="field">
            <input
              type="number"
              name="start"
              min={1}
              step="any"
              inputMode="decimal"
              autoComplete="off"
              placeholder={String(DEFAULT_START_EUR)}
            />
            <span className="unit">€</span>
          </span>
        </label>
      )}
    </div>
  );
}
