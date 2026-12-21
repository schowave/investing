"use client";

// Menü hinter dem Personensymbol oben rechts: wer angemeldet ist, Läufe des Monats, Strategiewahl, Abgleich, Konto, Nutzer
// (Verwalter) und „Was ist neu“.
// Ein <details>, damit es ohne JavaScript aufgeht; das Skript schließt es bei Klick daneben, Escape und Seitenwechsel.

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useRef } from "react";
import { Icon } from "./icons.tsx";

export interface UserMenuProps {
  name: string;
  email: string | null;
  admin: boolean;
  /** Läufe des Monats, etwa „3 von 20 Läufen genutzt“; `null` beim Verwalter. */
  runs: string | null;
  /** Neue Einträge unter „Was ist neu“ seit dem letzten Besuch. */
  news: number;
  version: string;
  /** Abgleich: Stand des letzten und Zahl laufender Läufe (beim Verwalter mit offenen Anfragen). */
  abgleich: { sub: string; count: number; countLabel: string };
  /** Die Strategiewahl. */
  children: ReactNode;
}

export function UserMenu({ name, email, admin, runs, news: unread, version, abgleich, children }: UserMenuProps) {
  const ref = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();
  // Die Strategiewahl bleibt auf derselben Seite und ändert nur `?strategie=`; auch dann schließt das Menü.
  const query = useSearchParams().toString();
  // Auf der Seite selbst gilt alles als gesehen, auch wenn die Kopfleiste noch den alten Stand hatte.
  const news = pathname === "/neu" ? 0 : unread;
  // biome-ignore lint/correctness/useExhaustiveDependencies: Schließen bei jedem Seitenwechsel und jeder neuen Wahl.
  useEffect(() => {
    ref.current?.removeAttribute("open");
  }, [pathname, query]);
  useEffect(() => {
    const close = (event: Event) => {
      const menu = ref.current;
      if (!menu?.open) return;
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !menu.contains(event.target as Node)) {
        menu.removeAttribute("open");
        if (event instanceof KeyboardEvent) menu.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  const close = () => ref.current?.removeAttribute("open");
  return (
    <details className="user-menu" ref={ref}>
      <summary
        aria-label={`Menü von ${name}${news > 0 ? `, ${news} Neuigkeiten` : ""}${abgleich.count > 0 ? `, ${abgleich.count} ${abgleich.countLabel}` : ""}`}
      >
        <Icon name="konto" />
        {(news > 0 || abgleich.count > 0) && <span className="user-menu-dot" aria-hidden="true" />}
      </summary>
      <div className="user-menu-panel">
        <div className="user-menu-who">
          <strong>{name}</strong>
          {email && <small>{email}</small>}
          <small>{admin ? "Verwalter" : "Nutzer"}</small>
        </div>
        <p className="user-menu-runs">{runs ?? "Läufe: kein Kontingent als Verwalter"}</p>
        {children}
        <nav aria-label="Konto und Betrieb">
          <Link href="/abgleich" onClick={close}>
            <Icon name="abgleich" />
            <span>
              Abgleich
              <small>{abgleich.sub}</small>
            </span>
            {abgleich.count > 0 && (
              <span className="count" title={abgleich.countLabel}>
                {abgleich.count}
              </span>
            )}
          </Link>
          <Link href="/konto" onClick={close}>
            <Icon name="konto" />
            <span>
              Konto
              <small>Name, Zugangsdaten, Läufe</small>
            </span>
          </Link>
          {admin && (
            <Link href="/nutzer" onClick={close}>
              <Icon name="nutzer" />
              <span>
                Nutzer
                <small>Alle Konten, Kontingente, Ansehen</small>
              </span>
            </Link>
          )}
          <Link href="/neu" onClick={close}>
            <Icon name="neu" />
            <span>
              Was ist neu
              <small>Neuerungen der Anwendung</small>
            </span>
            {news > 0 && <span className="count">{news}</span>}
          </Link>
        </nav>
        <p className="user-menu-version">Version {version}</p>
      </div>
    </details>
  );
}
