// Felder für die Art eines Portfolios: von Hand, Depot bei der comdirect (mit einem der bekannten Depots) oder eigenes
// Wikifolio (mit Symbol). Beim Anlegen und auf der Seite des Portfolios dieselben Felder.

import type { PortfolioSource } from "../../data/db.ts";

export const SOURCE_LABELS: Record<PortfolioSource, string> = {
  comdirect: "Depot bei der comdirect",
  wikifolio: "Eigenes Wikifolio",
  hand: "Von Hand",
};

export function SourceFields(props: {
  source: PortfolioSource;
  depots: readonly { id: string; displayId: string }[];
  depotId: string | null;
  wikifolio: string | null;
}) {
  const { source, depots, depotId, wikifolio } = props;
  return (
    <div className="source-fields">
      <label>
        <span className="meta">Art</span>
        <select name="art" defaultValue={source}>
          {(["comdirect", "wikifolio", "hand"] as const).map((key) => (
            <option key={key} value={key}>
              {SOURCE_LABELS[key]}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="meta">Depot, nur comdirect</span>
        <select name="depot" defaultValue={depotId ?? ""}>
          <option value="">{depots.length === 0 ? "beim ersten Abruf wählen (noch keins bekannt)" : "beim ersten Abruf wählen"}</option>
          {depots.map((depot) => (
            <option key={depot.id} value={depot.id}>
              Depot {depot.displayId}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span className="meta">Symbol, nur Wikifolio</span>
        <input type="text" name="wikifolio" placeholder="z. B. WF0SHYSEL" autoComplete="off" defaultValue={wikifolio ?? ""} />
      </label>
    </div>
  );
}
