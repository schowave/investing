"use client";

// Umschalter der Strategie für die ganze Oberfläche, in der Kopfleiste (am Telefon im Menü oben). Die Wahl landet in der
// Adresse; der Proxy merkt sie im Cookie (strategyChoice.ts), damit sie auf jeder Seite gilt.

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useSyncExternalStore } from "react";
import { knownStrategy, rememberedStrategy, switchHref, switchNote } from "./strategyChoice.ts";

// Das Cookie ändert sich nur mit einem Seitenwechsel, und der rendert den Umschalter ohnehin neu; abonnieren muss er nichts.
const subscribe = () => () => {};

type Choice = { strategies: { id: string; name: string }[]; remembered: string };

/** Die Strategie, die gerade gilt: aus der Adresse, sonst aus dem Cookie, sonst die erste. */
function useShownStrategy({ strategies, remembered }: Choice): string {
  const search = useSearchParams();
  // Das Layout rendert beim Seitenwechsel nicht neu, `remembered` stammt vom ersten Laden; im Browser gilt das Cookie von jetzt.
  const cookie = useSyncExternalStore(
    subscribe,
    () => rememberedStrategy(document.cookie),
    () => remembered,
  );
  const current = knownStrategy(search.get("strategie")) ?? cookie ?? remembered;
  return strategies.some((s) => s.id === current) ? current : strategies[0]!.id;
}

/** Am Telefon in der zugeklappten Kopfleiste: welche Strategie gilt, ohne das Menü zu öffnen. */
export function StrategyChip(choice: Choice) {
  const shown = useShownStrategy(choice);
  const name = choice.strategies.find((s) => s.id === shown)!.name;
  return (
    <span className="strategy-chip">
      <span className="sr-only">Strategie: </span>
      {name}
      <svg viewBox="0 0 12 12" aria-hidden="true">
        <path d="M3 4.5 6 7.5 9 4.5" />
      </svg>
    </span>
  );
}

export function StrategySwitch({ strategies, remembered }: Choice) {
  const pathname = usePathname();
  const search = useSearchParams();
  const shown = useShownStrategy({ strategies, remembered });
  const note = switchNote(pathname);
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
