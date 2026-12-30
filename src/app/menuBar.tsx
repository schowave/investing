"use client";

// Menüleiste am Rechner (Vorgabe 30.12.2026): jedes Ziel ein Link, der Pfeil daneben öffnet, was dahinter liegt. Zeigen genügt.
// Am Telefon bleiben die Tab-Leiste unten und das Menü hinter dem Personensymbol.

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { LinkPending } from "./linkPending.tsx";
import { MenuDetails } from "./menuDetails.tsx";
import type { NavItem } from "./nav.tsx";
import { navSection } from "./origin.ts";

export interface MenuEntry extends NavItem {
  /** Ziele hinter dem Pfeil. */
  links?: NavItem[];
  /** Mehr als Links: Strategiewahl, „Kurse abgleichen“. */
  extra?: ReactNode;
}

const Count = ({ item }: { item: NavItem }) =>
  item.count ? (
    <span className="count" title={item.countLabel}>
      {item.count}
      <span className="sr-only"> {item.countLabel}</span>
    </span>
  ) : null;

export function MenuBar({ items }: { items: MenuEntry[] }) {
  const pathname = usePathname();
  const section = navSection(pathname, useSearchParams().get("von"));
  return (
    <nav className="menubar" aria-label="Hauptnavigation">
      {items.map((item) => (
        <div className="menu" key={item.href}>
          <Link className="menu-link" href={item.href} aria-current={item.href === section ? "page" : undefined}>
            {item.label}
            <Count item={item} />
            <LinkPending />
          </Link>
          {(item.links || item.extra) && (
            <MenuDetails
              className="menu-more"
              label={`Mehr unter ${item.label}`}
              hover
              summary={
                <svg viewBox="0 0 12 12" aria-hidden="true">
                  <path d="M2.5 4.5 6 8l3.5-3.5" />
                </svg>
              }
            >
              <div className="menu-panel">
                {item.sub && <p className="menu-sub">{item.sub}</p>}
                {item.links?.map((link) => (
                  <Link key={link.href} href={link.href} aria-current={link.href === pathname ? "page" : undefined}>
                    <span>
                      {link.label}
                      {link.sub && <small>{link.sub}</small>}
                    </span>
                    <Count item={link} />
                  </Link>
                ))}
                {item.extra}
              </div>
            </MenuDetails>
          )}
        </div>
      ))}
    </nav>
  );
}
