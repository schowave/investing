"use client";

import { useLinkStatus } from "next/link";

/**
 * Im umgebenden `<Link>`: zeigt sofort, dass die getippte Seite kommt. Ohne das bliebe beim Wechsel des Reiters, der nur die
 * Adresse ändert, die alte Seite ohne jedes Zeichen stehen, bis der Server fertig ist. Das Aussehen steht in globals.css.
 */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return <span aria-hidden className={`link-pending${pending ? " is-pending" : ""}`} />;
}
