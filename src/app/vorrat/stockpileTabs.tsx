// Unterseiten des Datenvorrats: die Titel selbst und welche Märkte sie abdecken.

import Link from "next/link";
import { LinkPending } from "../linkPending.tsx";

const PAGES = [
  { href: "/vorrat", label: "Titel" },
  { href: "/vorrat/maerkte", label: "Märkte" },
] as const;

export function StockpileTabs({ current }: { current: (typeof PAGES)[number]["href"] }) {
  return (
    <nav className="tabs" aria-label="Teile des Datenvorrats">
      {PAGES.map((page) => (
        <Link key={page.href} href={page.href} aria-current={page.href === current ? "page" : undefined}>
          {page.label}
          <LinkPending />
        </Link>
      ))}
    </nav>
  );
}
