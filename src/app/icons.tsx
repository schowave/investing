// Symbole der Navigation, gezeichnet wie die SF Symbols von iOS: 24er Raster, Linie 1,75, runde Enden. Ausgewählt füllt sich
// die Fläche leicht (`.icon-fill`), wie iOS ein ausgewähltes Ziel in der Leiste gefüllt zeigt. Rein schmückend: Das Wort daneben
// trägt die Bedeutung, deshalb `aria-hidden`.

import type { ReactNode } from "react";

export type IconName = "rangliste" | "portfolio" | "vorrat" | "strategie" | "abgleich" | "konto" | "nutzer" | "einstellungen" | "neu";

const PATHS: Record<IconName, ReactNode> = {
  // Watchlist: drei Balken, nach Rang kürzer, vorne die Plätze.
  rangliste: (
    <>
      <rect className="icon-fill" x="8" y="4.5" width="12.5" height="3.5" rx="1.75" />
      <rect className="icon-fill" x="8" y="10.25" width="9" height="3.5" rx="1.75" />
      <rect className="icon-fill" x="8" y="16" width="5.5" height="3.5" rx="1.75" />
      <rect x="8" y="4.5" width="12.5" height="3.5" rx="1.75" />
      <rect x="8" y="10.25" width="9" height="3.5" rx="1.75" />
      <rect x="8" y="16" width="5.5" height="3.5" rx="1.75" />
      <path d="M4 6.25h.01M4 12h.01M4 17.75h.01" strokeWidth="2.5" />
    </>
  ),
  // Portfolios: Kreis mit einem herausgezogenen Stück.
  portfolio: (
    <>
      <path className="icon-fill" d="M12 3.5v8.5h8.5A8.5 8.5 0 0 0 12 3.5Z" />
      <path d="M12 3.5v8.5h8.5A8.5 8.5 0 0 0 12 3.5Z" />
      <path d="M9.5 5.4A8.5 8.5 0 1 0 18.6 14.5" />
    </>
  ),
  // Datenvorrat: Archivkiste.
  vorrat: (
    <>
      <path className="icon-fill" d="M4.5 9h15v9a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2Z" />
      <rect x="3" y="4.5" width="18" height="4.5" rx="1.5" />
      <path d="M4.5 9v9a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V9M10 13h4" />
    </>
  ),
  // Strategie: aufgeschlagenes Buch.
  strategie: (
    <>
      <path className="icon-fill" d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5Z" />
      <path d="M12 6.5C10 5 7 4.5 3.5 5v13c3.5-.5 6.5 0 8.5 1.5M12 6.5c2-1.5 5-2 8.5-1.5v13c-3.5-.5-6.5 0-8.5 1.5M12 6.5v13" />
    </>
  ),
  // Abgleich: zwei Pfeile im Kreis.
  abgleich: (
    <>
      <path d="M19.5 12a7.5 7.5 0 0 1-13 5.1M4.5 12a7.5 7.5 0 0 1 13-5.1" />
      <path d="M17.5 3.5v3.4h-3.4M6.5 20.5v-3.4h3.4" />
    </>
  ),
  // Konto: Person im Kreis.
  konto: (
    <>
      <circle className="icon-fill" cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="10" r="3" />
      <path d="M6.7 18.4c1.2-2 3-3.1 5.3-3.1s4.1 1.1 5.3 3.1" />
    </>
  ),
  // Nutzer: zwei Personen.
  nutzer: (
    <>
      <circle className="icon-fill" cx="9" cy="8.5" r="3.25" />
      <circle cx="9" cy="8.5" r="3.25" />
      <path d="M3.5 19c.6-3 2.7-4.75 5.5-4.75s4.9 1.75 5.5 4.75" />
      <path d="M15.5 5.6a3.25 3.25 0 0 1 0 5.8M17.25 14.6c1.7.6 2.8 2.1 3.25 4.4" />
    </>
  ),
  // Einstellungen: Schieberegler.
  einstellungen: (
    <>
      <path d="M4 7.5h8.5M17.5 7.5H20M4 16.5h2.5M11.5 16.5H20" />
      <circle className="icon-fill" cx="15" cy="7.5" r="2.5" />
      <circle cx="15" cy="7.5" r="2.5" />
      <circle className="icon-fill" cx="9" cy="16.5" r="2.5" />
      <circle cx="9" cy="16.5" r="2.5" />
    </>
  ),
  // Was ist neu: Funkeln.
  neu: (
    <>
      <path className="icon-fill" d="M11 3.5l1.9 4.6 4.6 1.9-4.6 1.9L11 16.5l-1.9-4.6L4.5 10l4.6-1.9z" />
      <path d="M11 3.5l1.9 4.6 4.6 1.9-4.6 1.9L11 16.5l-1.9-4.6L4.5 10l4.6-1.9z" />
      <path d="M18 15.5v4M16 17.5h4" />
    </>
  ),
};

export function Icon({ name }: { name: IconName }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}

/** App-Symbol im Kleinen, wie auf dem Home-Bildschirm (`apple-icon.tsx`): drei steigende Säulen auf Schwarz. */
export function AppMark() {
  return (
    <svg className="app-mark" viewBox="0 0 180 180" width="28" height="28" aria-hidden="true" focusable="false">
      <rect width="180" height="180" rx="40" fill="#141414" />
      <rect x="37" y="95" width="28" height="51" rx="5" fill="#fff" />
      <rect x="76" y="67" width="28" height="79" rx="5" fill="#fff" />
      <rect x="115" y="33" width="28" height="113" rx="5" fill="#4d8ff0" />
    </svg>
  );
}
