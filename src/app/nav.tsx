"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Icon, type IconName } from "./icons.tsx";
import { LinkPending } from "./linkPending.tsx";
import { navSection } from "./origin.ts";

export interface NavItem {
  href: string;
  label: string;
  icon?: IconName;
  /** Anzahl offener Aufgaben hinter diesem Punkt; 0 zeigt nichts. */
  count?: number;
  countLabel?: string;
  /** Zweite Zeile unter der Beschriftung, etwa der Stand des letzten Abgleichs. */
  sub?: string;
}

export function Nav({ items, label = "Hauptnavigation", className = "nav" }: { items: NavItem[]; label?: string; className?: string }) {
  const pathname = usePathname();
  // Eine Aktienseite gehört zu der Seite, von der man kam: aus dem Portfolio bleibt „Portfolios“ markiert.
  const section = navSection(pathname, useSearchParams().get("von"));
  const isActive = (href: string) => href === section;
  return (
    <nav className={className} aria-label={label}>
      {items.map((item) => (
        <Link key={item.href} href={item.href} aria-current={isActive(item.href) ? "page" : undefined}>
          {item.icon && <Icon name={item.icon} />}
          <LinkPending />
          <span className="label">
            {item.label}
            {item.sub && <small>{item.sub}</small>}
          </span>
          {item.count ? (
            <span className="count" title={item.countLabel}>
              {item.count}
              <span className="sr-only"> {item.countLabel}</span>
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}
