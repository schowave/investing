import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { runQuota } from "../data/runQuota.ts";
import { choiceLabel, STRATEGIES, strategyOf } from "../strategies/index.ts";
import { startSync } from "./actions.ts";
import { APP_NAME } from "./brand.ts";
import { isoDate } from "./format.ts";
import { AppMark } from "./icons.tsx";
import "./globals.css";
import { MenuBar, type MenuEntry } from "./menuBar.tsx";
import type { NavItem } from "./nav.tsx";
import { Nav } from "./nav.tsx";
import { NEWS, newsSeenSetting, unreadNews, visibleNews } from "./neu/entries.ts";
import { openOrderCounts } from "./openOrders.ts";
import { PendingButton } from "./pendingButton.tsx";
import { StockSearch } from "./search.tsx";
import { SearchToggle } from "./searchToggle.tsx";
import { chosenStrategy, database } from "./server.ts";
import { session } from "./session.ts";
import { StrategyName, StrategySwitch } from "./strategySwitch.tsx";
import { UserMenu } from "./userMenu.tsx";
import { ViewingBanner } from "./viewingBanner.tsx";
import { watchlistView } from "./watchlistView.tsx";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist", weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: APP_NAME,
  description: "Dividendenaktien bewerten und Portfolios gegen ihr Zielportfolio abgleichen",
  // Vom Home-Bildschirm als eigene App ohne Safari-Leisten (dazu app.webmanifest mit dem Bereich der ganzen Anwendung).
  appleWebApp: { capable: true, title: APP_NAME, statusBarStyle: "default" },
};
// Die Leiste unten am Telefon braucht den Rand unter der Home-Leiste (env(safe-area-inset-bottom)).
export const viewport: Viewport = { viewportFit: "cover", themeColor: "#f2f4f7" };
export const dynamic = "force-dynamic";

/** Zähler am Abgleich: laufende oder wartende Läufe, beim Verwalter dazu offene Anfragen nach mehr Läufen und Titeln. */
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
  const strategies = STRATEGIES.map(({ id, name, summary }) => ({ id, name, summary }));
  const { open } = await watchlistView(remembered);
  const lastSync = db.latestSyncRun();
  const proposals = await openOrderCounts();
  const items: NavItem[] = [
    { href: "/", label: "Watchlist", icon: "rangliste", count: open, countLabel: "offene oder zu prüfende Bewertungen" },
    {
      href: "/portfolio",
      label: "Portfolios",
      icon: "portfolio",
      count: [...proposals.values()].reduce((sum, count) => sum + count, 0),
      countLabel: "offene Vorschläge",
    },
    { href: "/vorrat", label: "Datenvorrat", icon: "vorrat" },
    { href: "/strategie", label: "Strategie", icon: "strategie" },
  ];
  const abgleich = {
    sub: lastSync ? `zuletzt ${isoDate(lastSync.finishedAt.slice(0, 10))}${lastSync.ok ? "" : ", unvollständig"}` : "noch keiner",
    ...abgleichCount(
      db.activeJobs().length,
      admin && !viewing ? db.runRequests({ open: true }).length + db.stockRequests({ open: true }).length : 0,
    ),
    // Von jeder Seite aus; der Lauf und sein Fortschritt stehen danach auf der Seite „Abgleich“.
    start:
      admin && !viewing ? (
        <form className="menu-act" action={startSync.bind(null, "/abgleich")}>
          <PendingButton className="quiet" label="Kurse abgleichen" pendingLabel="Wird eingestellt …" />
        </form>
      ) : undefined,
  };
  const choice = <StrategySwitch strategies={strategies} remembered={remembered} />;
  // Am Rechner dieselben Ziele als Menüleiste, dazu der Abgleich; hinter dem Pfeil, was je Ziel dahinter liegt.
  const own = db.portfolios(user.id);
  const behind: Record<string, Pick<MenuEntry, "links" | "extra">> = {
    "/portfolio": {
      links: [
        ...own.map((portfolio) => ({
          href: `/portfolio/${portfolio.id}`,
          label: portfolio.name,
          sub: choiceLabel(strategyOf(portfolio)),
          count: proposals.get(portfolio.id) ?? 0,
          countLabel: "offene Vorschläge",
        })),
        ...(viewing ? [] : [{ href: "/portfolio?neu=1#neu", label: "Neues Portfolio" }]),
      ],
    },
    "/vorrat": {
      links: [
        { href: "/vorrat", label: "Alle Aktien" },
        ...(admin && !viewing ? [{ href: "/vorrat?aufnehmen=1#aufnehmen", label: "Titel aufnehmen" }] : []),
        { href: "/vorrat/maerkte", label: "Märkte" },
      ],
    },
    "/strategie": {
      links: [
        { href: "/strategie", label: "Regeln" },
        { href: "/strategie/szenarien", label: "Szenarien" },
        { href: "/strategie/aenderungen", label: "Änderungen" },
      ],
      extra: choice,
    },
  };
  const menu: MenuEntry[] = [
    ...items.map((item) => ({ ...item, ...behind[item.href] })),
    {
      href: "/abgleich",
      label: "Abgleich",
      count: abgleich.count,
      countLabel: abgleich.countLabel,
      sub: abgleich.sub,
      extra: abgleich.start,
    },
  ];
  // Konto, Nutzer und Was ist neu hinter dem Personensymbol oben rechts; es gilt der Angemeldete, auch beim Ansehen. Am Telefon
  // stehen dort auch Strategiewahl und Abgleich: Der ist Betrieb, keine Arbeit an Aktien, und unten sind höchstens fünf Ziele.
  const quota = admin ? null : runQuota(db, viewer.id);
  const account = (phone: boolean) => (
    <UserMenu
      name={viewer.name}
      email={viewer.email}
      admin={admin}
      runs={quota && `Läufe diesen Monat: ${quota.used} von ${quota.base + quota.granted} genutzt`}
      news={unreadNews(visibleNews(admin, NEWS), db.setting(newsSeenSetting(viewer.id)), viewer.createdAt)}
      version={process.env.INVESTING_VERSION ?? "dev"}
      abgleich={phone ? abgleich : undefined}
    >
      {phone && choice}
    </UserMenu>
  );

  return (
    <html lang="de" className={geist.variable}>
      <head>
        <link rel="manifest" href="/app.webmanifest" crossOrigin="use-credentials" />
      </head>
      <body>
        {/* Am Telefon: Name und Strategie links, rechts die Lupe (nur das Suchfeld) und das Personensymbol mit dem Menü. */}
        <div className="topbar-row">
          <Link href="/" className="brand">
            <AppMark />
            <span>
              {APP_NAME}
              <small>
                <StrategyName strategies={strategies} remembered={remembered} />
              </small>
            </span>
          </Link>
          <SearchToggle>
            <StockSearch />
          </SearchToggle>
          {account(true)}
        </div>
        {/* Am Rechner eine Menüleiste: jedes Ziel mit dem, was dahinter liegt, dazu Suche und Konto (Vorgabe 30.12.2026). */}
        <header className="appbar">
          <Link href="/" className="brand">
            <AppMark />
            <span>
              {APP_NAME}
              <small>
                <StrategyName strategies={strategies} remembered={remembered} />
              </small>
            </span>
          </Link>
          <MenuBar items={menu} />
          <StockSearch />
          {account(false)}
        </header>
        <main className="canvas">
          {viewing && <ViewingBanner user={user} />}
          {children}
          <p className="legal">
            Eigene Rechnung auf Basis von Anbieterdaten. Keine Anlageberatung. Wechselkurse: EZB, ergänzt um{" "}
            <a href="https://www.exchangerate-api.com">Rates By Exchange Rate API</a>.
          </p>
        </main>
        {/* Am Telefon die Hauptziele unten wie die Tab-Leiste von iOS, mit Symbol und Wort statt hinter einem Menü (NN/g, Apple HIG: höchstens fünf). */}
        <Nav items={items} label="Hauptnavigation unten" className="tabbar" />
      </body>
    </html>
  );
}
