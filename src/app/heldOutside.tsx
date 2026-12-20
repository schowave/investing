import Link from "next/link";
import type { Database } from "../data/db.ts";
import { rewatchStocks } from "./actions.ts";
import { stockPath } from "./origin.ts";
import { PendingButton } from "./pendingButton.tsx";

/**
 * Hinweis auf der Watchlist: gehaltene Titel, die nicht auf ihr stehen. Für ihr Portfolio bleiben sie Kandidat, hier fehlten sie
 * sonst ohne Erklärung (Szenario R8). „Auf die Watchlist“ nimmt alle genannten auf.
 */
export function HeldOutsideNotice({ db }: { db: Database }) {
  const outside = db.heldOutsideWatchlist();
  if (outside.length === 0) return null;
  return (
    <form action={rewatchStocks} className="notice row">
      <span>
        Im Bestand, aber nicht auf der Watchlist:{" "}
        {outside.map(({ stock, portfolios }, index) => (
          <span key={stock.id}>
            {index > 0 && ", "}
            <Link href={stockPath(stock.id)}>{stock.name}</Link> ({portfolios.join(", ")})
          </span>
        ))}
        . Für ihr Portfolio werden sie weiter gerechnet.
      </span>
      {outside.map(({ stock }) => (
        <input key={stock.id} type="hidden" name="ids" value={stock.id} />
      ))}
      <PendingButton className="quiet" label="Auf die Watchlist" pendingLabel="Wird aufgenommen …" />
    </form>
  );
}
