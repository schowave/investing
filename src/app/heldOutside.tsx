import Link from "next/link";
import type { Database } from "../data/db.ts";
import { rewatchStocks, setWatched } from "./actions.ts";
import { stockPath } from "./origin.ts";
import { PendingButton } from "./pendingButton.tsx";

/** Parameter der Watchlist, der die Liste offen hält, solange Titel einzeln aufgenommen werden. */
export const HELD_OPEN = "offen";

/**
 * Hinweis auf der Watchlist einer Strategie: gehaltene Titel, die nicht auf ihr stehen. Für ihr Portfolio bleiben sie Kandidat,
 * hier fehlten sie sonst ohne Erklärung (Szenario R8). Zugeklappt steht nur die Zahl; aufgeklappt jeder Titel mit seinem
 * Portfolio und „Aufnehmen“, daneben nimmt „Alle aufnehmen“ alle auf. Nach einem einzelnen bleibt die Liste offen.
 */
export function HeldOutsideNotice({ db, strategyId, open }: { db: Database; strategyId: string; open?: boolean }) {
  const outside = db.heldOutsideWatchlist(strategyId);
  if (outside.length === 0) return null;
  const back = `/?strategie=${strategyId}&bestand=${HELD_OPEN}`;
  return (
    <div className="notice held-outside">
      <div className="held-outside-head">
        <details open={open}>
          <summary>
            {outside.length === 1
              ? "1 Titel im Bestand steht nicht auf dieser Watchlist"
              : `${outside.length} Titel im Bestand stehen nicht auf dieser Watchlist`}
            ; für ihr Portfolio werden sie weiter gerechnet.
          </summary>
          <ul>
            {outside.map(({ stock, portfolios }) => (
              <li key={stock.id}>
                <span>
                  <Link href={stockPath(stock.id)}>{stock.name}</Link> <small>{portfolios.join(", ")}</small>
                </span>
                <form action={setWatched.bind(null, strategyId, stock.id, true, back)}>
                  <PendingButton className="quiet small" label="Aufnehmen" pendingLabel="…" />
                </form>
              </li>
            ))}
          </ul>
        </details>
        <form action={rewatchStocks}>
          <input type="hidden" name="strategie" value={strategyId} />
          {outside.map(({ stock }) => (
            <input key={stock.id} type="hidden" name="ids" value={stock.id} />
          ))}
          <PendingButton
            className="quiet"
            label={outside.length === 1 ? "Aufnehmen" : "Alle aufnehmen"}
            pendingLabel="Wird aufgenommen …"
          />
        </form>
      </div>
    </div>
  );
}
