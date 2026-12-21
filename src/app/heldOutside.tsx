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
export function HeldOutsideNotice({ db, strategyId, user, open }: { db: Database; strategyId: string; user: number; open?: boolean }) {
  const outside = db.heldOutsideWatchlist(strategyId, user);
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
          {/* Am Telefon steht „Alle aufnehmen“ aufgeklappt hier, damit es nicht unter der ganzen Liste landet. */}
          <AddAll strategyId={strategyId} ids={outside.map(({ stock }) => stock.id)} className="add-all-inside" />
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
        <AddAll strategyId={strategyId} ids={outside.map(({ stock }) => stock.id)} className="add-all" />
      </div>
    </div>
  );
}

/** „Alle aufnehmen“: nimmt alle genannten Titel auf die Watchlist der Strategie. */
function AddAll({ strategyId, ids, className }: { strategyId: string; ids: string[]; className: string }) {
  return (
    <form action={rewatchStocks} className={className}>
      <input type="hidden" name="strategie" value={strategyId} />
      {ids.map((id) => (
        <input key={id} type="hidden" name="ids" value={id} />
      ))}
      <PendingButton className="quiet" label={ids.length === 1 ? "Aufnehmen" : "Alle aufnehmen"} pendingLabel="Wird aufgenommen …" />
    </form>
  );
}
