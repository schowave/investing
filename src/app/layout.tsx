import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { runQuota } from "../data/runQuota.ts";
import { STRATEGIES } from "../strategies/index.ts";
import { APP_NAME } from "./brand.ts";
import { isoDate } from "./format.ts";
import { AppMark } from "./icons.tsx";
import "./globals.css";
import type { NavItem } from "./nav.tsx";
import { Nav } from "./nav.tsx";
import { NEWS, newsSeenSetting, unreadNews, visibleNews } from "./neu/entries.ts";
import { StockSearch } from "./search.tsx";
import { chosenStrategy, database } from "./server.ts";
import { session } from "./session.ts";
import { StrategyChip, StrategySwitch } from "./strategySwitch.tsx";
import { UserMenu } from "./userMenu.tsx";
import { ViewingBanner } from "./viewingBanner.tsx";
import { watchlistView } from "./watchlistView.tsx";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist", weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: APP_NAME,
  description: "Dividendenaktien bewerten und Portfolios gegen ihr Zielportfolio abgleichen",
};
// Die Leiste unten am Telefon braucht den Rand unter der Home-Leiste (env(safe-area-inset-bottom)).
export const viewport: Viewport = { viewportFit: "cover" };
export const dynamic = "force-dynamic";

/** Zähler am Abgleich: laufende oder wartende Läufe, beim Verwalter dazu offene Anfragen nach mehr Läufen. */
function abgleichCount(jobs: number, requests: number): { count: number; countLabel: string } {
  if (requests === 0) return { count: jobs, countLabel: "laufende oder wartende Läufe" };
  return {
    count: jobs + requests,
    countLabel: `laufende oder wartende Läufe und ${requests === 1 ? "eine offene Anfrage" : `${requests} offene Anfragen`}`,
  };
}

export default async function RootLayout({ children }: { children: ReactNode }) {
  const db = database();
  const { user, viewer, admin, viewing } = await session();
  const remembered = (await chosenStrategy()).id;
  const strategies = STRATEGIES.map(({ id, name }) => ({ id, name }));
  const { open } = await watchlistView(remembered);
  const lastSync = db.latestSyncRun();
  const items: NavItem[] = [
    { href: "/", label: "Watchlist", icon: "rangliste", count: open, countLabel: "offene oder zu prüfende Bewertungen" },
    { href: "/portfolio", label: "Portfolios", icon: "portfolio" },
    { href: "/vorrat", label: "Datenvorrat", icon: "vorrat" },
    { href: "/strategie", label: "Strategie", icon: "strategie" },
  ];
  // Der Abgleich ist Betrieb, keine Arbeit an Aktien: in der Kopfleiste, nicht unten bei den Zielen, mit Stand und laufenden Läufen.
  const status: NavItem[] = [
    {
      href: "/abgleich",
      label: "Abgleich",
      icon: "abgleich",
      sub: lastSync ? `zuletzt ${isoDate(lastSync.finishedAt.slice(0, 10))}${lastSync.ok ? "" : ", unvollständig"}` : "noch keiner",
      ...abgleichCount(db.activeJobs().length, admin && !viewing ? db.runRequests({ open: true }).length : 0),
    },
  ];
  // Konto, Nutzer und Was ist neu hinter dem Personensymbol oben rechts; es gilt der Angemeldete, auch beim Ansehen.
  const quota = admin ? null : runQuota(db, viewer.id);
  const account = (
    <UserMenu
      name={viewer.name}
      email={viewer.email}
      admin={admin}
      runs={quota && `Läufe diesen Monat: ${quota.used} von ${quota.base + quota.granted} genutzt`}
      news={unreadNews(visibleNews(admin, NEWS), db.setting(newsSeenSetting(viewer.id)), viewer.createdAt)}
      version={process.env.INVESTING_VERSION ?? "dev"}
    />
  );
  // Jeder Nutzer hat je Strategie seine eigene Watchlist; gezählt wird die der gemerkten.
  const watchCount = db.watchlistIds(remembered, user.id).size;
  const scope = `Watchlist mit ${watchCount} ${watchCount === 1 ? "Titel" : "Titeln"}`;

  return (
    <html lang="de" className={geist.variable}>
      <body>
        <div className="topbar-row">
          <details className="topbar">
            <summary>
              <span className="brand">
                <AppMark />
                {APP_NAME}
              </span>
              <span className="topbar-open">
                <StrategyChip strategies={strategies} remembered={remembered} />
                <svg className="search-glyph" viewBox="0 0 20 20" aria-hidden="true">
                  <circle cx="8.5" cy="8.5" r="5.5" />
                  <path d="m13 13 4 4" />
                </svg>
                <span className="sr-only">, Suche und Abgleich</span>
              </span>
            </summary>
            <StockSearch />
            <StrategySwitch strategies={strategies} remembered={remembered} />
            <Nav items={status} label="Betrieb" className="nav status" />
          </details>
          {account}
        </div>
        {/* Am Rechner wie die App am Telefon: Kopfleiste oben mit Strategie, Suche und Abgleich, die Ziele als Leiste unten. */}
        <header className="appbar">
          <Link href="/" className="brand">
            <AppMark />
            <span>
              {APP_NAME}
              <small>{scope}</small>
            </span>
          </Link>
          <StrategySwitch strategies={strategies} remembered={remembered} />
          <StockSearch />
          <Nav items={status} label="Betrieb" className="nav status" />
          {account}
        </header>
        <main className="canvas">
          {viewing && <ViewingBanner user={user} />}
          {children}
          <p className="legal">
            Eigene Rechnung auf Basis von Anbieterdaten. Keine Anlageberatung. Wechselkurse: EZB, ergänzt um{" "}
            <a href="https://www.exchangerate-api.com">Rates By Exchange Rate API</a>.
          </p>
        </main>
        {/* Die Hauptziele unten wie die Tab-Leiste von iOS, mit Symbol und Wort statt hinter einem Menü (NN/g, Apple HIG: höchstens fünf). */}
        <Nav items={items} label="Hauptnavigation unten" className="tabbar" />
      </body>
    </html>
  );
}
