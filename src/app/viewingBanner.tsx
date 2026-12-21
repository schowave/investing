import type { User } from "../data/db.ts";
import { stopViewing } from "./userActions.ts";

/** Hinweis oben, solange ein Verwalter einen Nutzer ansieht (ADR 0003): wen, dass nichts zu ändern ist, und „Beenden“. */
export function ViewingBanner({ user }: { user: User }) {
  return (
    <form className="notice viewing" action={stopViewing}>
      <span>
        Du siehst die Anwendung, wie <strong>{user.name}</strong>
        {user.email ? ` (${user.email})` : ""} sie sieht. Nur lesen: Ändern geht erst nach dem Beenden.
      </span>
      <button type="submit">Ansehen beenden</button>
    </form>
  );
}
