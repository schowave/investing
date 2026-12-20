// Wähler zwischen den Strategien und die Reiter der Strategie-Seite; die Watchlist selbst ist page.tsx für alle Strategien.

import Link from "next/link";
import { STRATEGIES, type Strategy } from "../strategies/index.ts";
import { LinkPending } from "./linkPending.tsx";

/** Adresse einer Seite für eine Strategie. Immer mit Parameter: ohne ihn gälte die gemerkte Strategie (strategyChoice.ts). */
export function strategyHref(path: string, strategy: Strategy): string {
  return `${path}?strategie=${strategy.id}`;
}

const SECTIONS = [
  { path: "/strategie", label: "Dokument" },
  { path: "/strategie/szenarien", label: "Szenarien" },
  { path: "/strategie/aenderungen", label: "Änderungen" },
] as const;

/** Unterseiten der Strategie: ihr Dokument, ihre Szenarien und ihr Änderungsprotokoll. Die Strategie selbst wählt die Kopfleiste. */
export function StrategySections({ strategy, current }: { strategy: Strategy; current: (typeof SECTIONS)[number]["path"] }) {
  return (
    <nav className="tabs no-print" aria-label={`Teile der Strategie ${strategy.name}`}>
      {SECTIONS.map((section) => (
        <Link key={section.path} href={strategyHref(section.path, strategy)} aria-current={section.path === current ? "page" : undefined}>
          {section.label}
          <LinkPending />
        </Link>
      ))}
    </nav>
  );
}

/** Zeile unter dem Titel der Watchlist: nach welcher Strategie sie ordnet, mit Verweis auf deren Regeln. */
export function StrategyLine({ strategy }: { strategy: Strategy }) {
  return (
    <p className="meta">
      Nach der Strategie <Link href={strategyHref("/strategie", strategy)}>{strategy.name}</Link>, Version {strategy.version}
      {STRATEGIES.length > 1 && (
        <>
          ; wechseln <span className="wide-only">oben in der Kopfleiste</span>
          <span className="narrow-only">oben rechts über den Namen der Strategie</span>
        </>
      )}
      .
    </p>
  );
}
