"use client";

// Umschalter der Strategie für die ganze Oberfläche, im Menü hinter dem Personensymbol oben rechts. Die Wahl landet in der
// Adresse; der Proxy merkt sie im Cookie (strategyChoice.ts), damit sie auf jeder Seite gilt.

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useSyncExternalStore } from "react";
import { knownStrategy, rememberedStrategy, switchHref, switchNote } from "./strategyChoice.ts";

// Das Cookie ändert sich nur mit einem Seitenwechsel, und der rendert den Umschalter ohnehin neu; abonnieren muss er nichts.
const subscribe = () => () => {};

type Choice = { strategies: { id: string; name: string; summary?: string }[]; remembered: string };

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

/** Name der Strategie, die gerade gilt; in der Kopfleiste unter dem Namen der Anwendung. */
export function StrategyName(choice: Choice) {
  const shown = useShownStrategy(choice);
  return <>{choice.strategies.find((s) => s.id === shown)!.name}</>;
}

/**
 * „Watchlist mit N Titeln“ der Strategie, die gerade gilt. Das Layout zählt jede Strategie vor; wie beim Namen rendert es
 * beim Seitenwechsel nicht neu, deshalb wählt hier der Browser.
 */
export function WatchlistScope({ counts, ...choice }: Choice & { counts: Record<string, number> }) {
  const count = counts[useShownStrategy(choice)] ?? 0;
  return <>{`Watchlist mit ${count} ${count === 1 ? "Titel" : "Titeln"}`}</>;
}

/** Auswahlliste wie in den Einstellungen von iOS: je Strategie eine Zeile mit Name und Kurzbeschreibung, die gewählte mit Haken. */
export function StrategySwitch({ strategies, remembered }: Choice) {
  const pathname = usePathname();
  const search = useSearchParams();
  const shown = useShownStrategy({ strategies, remembered });
  const note = switchNote(pathname);
  return (
    <nav className="strategy-switch" aria-label="Strategie">
      <span className="switch-label">Strategie</span>
      <span className="segments">
        {strategies.map((strategy) => {
          const current = strategy.id === shown;
          return (
            <Link
              key={strategy.id}
              href={switchHref(pathname, search.toString() ? `?${search.toString()}` : "", strategy.id)}
              aria-current={current ? "true" : undefined}
              prefetch={false}
            >
              <span className="switch-text">
                {strategy.name}
                {strategy.summary && <small>{strategy.summary}</small>}
              </span>
              <svg className="switch-check" viewBox="0 0 20 20" aria-hidden="true">
                {current && <path d="M4.5 10.5l3.5 3.5 7.5-8" />}
              </svg>
            </Link>
          );
        })}
      </span>
      {note && <small className="switch-note">{note}</small>}
    </nav>
  );
}
