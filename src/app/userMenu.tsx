"use client";

// Menü hinter dem Personensymbol oben rechts: wer angemeldet ist, Läufe des Monats, Strategiewahl, Abgleich, Konto, Nutzer und
// Einstellungen (Verwalter) und „Was ist neu“. Am Rechner stehen Strategiewahl und Abgleich in der Menüleiste und fehlen hier.

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Icon } from "./icons.tsx";
import { MenuDetails } from "./menuDetails.tsx";

interface AbgleichState {
  sub: string;
  count: number;
  countLabel: string;
  /** „Kurse abgleichen“; fehlt, wer keine Läufe starten darf. */
  start?: ReactNode;
}

export interface UserMenuProps {
  name: string;
  email: string | null;
  admin: boolean;
  /** Läufe des Monats, etwa „3 von 20 Läufen genutzt“; `null` beim Verwalter. */
  runs: string | null;
  /** Neue Einträge unter „Was ist neu“ seit dem letzten Besuch. */
  news: number;
  version: string;
  /** Abgleich: Stand des letzten und Zahl laufender Läufe (beim Verwalter mit offenen Anfragen); nur am Telefon. */
  abgleich?: AbgleichState;
  /** Die Strategiewahl; nur am Telefon. */
  children?: ReactNode;
}

export function UserMenu({ name, email, admin, runs, news: unread, version, abgleich, children }: UserMenuProps) {
  // Auf der Seite selbst gilt alles als gesehen, auch wenn die Kopfleiste noch den alten Stand hatte.
  const news = usePathname() === "/neu" ? 0 : unread;
  const busy = abgleich?.count ?? 0;
  return (
    <MenuDetails
      className="user-menu"
      label={`Menü von ${name}${news > 0 ? `, ${news} Neuigkeiten` : ""}${busy > 0 ? `, ${busy} ${abgleich!.countLabel}` : ""}`}
      summary={
        <>
          <Icon name="konto" />
          {(news > 0 || busy > 0) && <span className="user-menu-dot" aria-hidden="true" />}
        </>
      }
    >
      <div className="user-menu-panel">
        <div className="user-menu-who">
          <strong>{name}</strong>
          {email && <small>{email}</small>}
          <small>{admin ? "Verwalter" : "Nutzer"}</small>
        </div>
        <p className="user-menu-runs">{runs ?? "Läufe: kein Kontingent als Verwalter"}</p>
        {children}
        <nav aria-label="Konto und Betrieb">
          {abgleich && (
            <>
              <Link href="/abgleich">
                <Icon name="abgleich" />
                <span>
                  Abgleich
                  <small>{abgleich.sub}</small>
                </span>
                {busy > 0 && (
                  <span className="count" title={abgleich.countLabel}>
                    {busy}
                  </span>
                )}
              </Link>
              {abgleich.start}
            </>
          )}
          <Link href="/konto">
            <Icon name="konto" />
            <span>
              Konto
              <small>Name, Zugangsdaten, Läufe</small>
            </span>
          </Link>
          {admin && (
            <Link href="/nutzer">
              <Icon name="nutzer" />
              <span>
                Nutzer
                <small>Alle Konten, Kontingente, Ansehen</small>
              </span>
            </Link>
          )}
          {admin && (
            <Link href="/einstellungen">
              <Icon name="einstellungen" />
              <span>
                Einstellungen
                <small>Sprachmodelle und ihre Schlüssel</small>
              </span>
            </Link>
          )}
          <Link href="/neu">
            <Icon name="neu" />
            <span>Was ist neu</span>
            {news > 0 && <span className="count">{news}</span>}
          </Link>
        </nav>
        <p className="user-menu-version">Version {version}</p>
      </div>
    </MenuDetails>
  );
}
