"use client";

// Umschalter der Strategie für die ganze Oberfläche, in der Kopfleiste (am Telefon im Menü oben). Die Wahl landet in der
// Adresse; der Proxy merkt sie im Cookie (strategyChoice.ts), damit sie auf jeder Seite gilt.

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useSyncExternalStore } from "react";
import { knownStrategy, rememberedStrategy, switchHref, switchNote } from "./strategyChoice.ts";

// Das Cookie ändert sich nur mit einem Seitenwechsel, und der rendert den Umschalter ohnehin neu; abonnieren muss er nichts.
const subscribe = () => () => {};

export function StrategySwitch({ strategies, remembered }: { strategies: { id: string; name: string }[]; remembered: string }) {
  const pathname = usePathname();
  const search = useSearchParams();
  // Das Layout rendert beim Seitenwechsel nicht neu, `remembered` stammt vom ersten Laden; im Browser gilt das Cookie von jetzt.
  const cookie = useSyncExternalStore(
    subscribe,
    () => rememberedStrategy(document.cookie),
    () => remembered,
  );
  const current = knownStrategy(search.get("strategie")) ?? cookie ?? remembered;
  const note = switchNote(pathname);
  const shown = strategies.some((s) => s.id === current) ? current : strategies[0]!.id;
  return (
    <nav className="strategy-switch" aria-label="Strategie">
      <span className="switch-label">Strategie</span>
      <span className="segments">
        {strategies.map((strategy) => (
          <Link
            key={strategy.id}
            href={switchHref(pathname, search.toString() ? `?${search.toString()}` : "", strategy.id)}
            aria-current={strategy.id === shown ? "true" : undefined}
            prefetch={false}
          >
            {strategy.name}
          </Link>
        ))}
      </span>
      {note && <small className="switch-note">{note}</small>}
    </nav>
  );
}
