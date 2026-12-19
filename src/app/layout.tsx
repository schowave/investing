import type { Metadata, Viewport } from "next";
import { Geist } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { STRATEGIES } from "../strategies/index.ts";
import { APP_NAME } from "./brand.ts";
import { isoDate } from "./format.ts";
import "./globals.css";
import type { NavItem } from "./nav.tsx";
import { Nav } from "./nav.tsx";
import { StockSearch } from "./search.tsx";
import { chosenStrategy, database, watchlistRanking } from "./server.ts";
import { StrategySwitch } from "./strategySwitch.tsx";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist", weight: ["400", "500", "600", "700"] });

export const metadata: Metadata = {
  title: APP_NAME,
  description: "Dividendenaktien bewerten und Portfolios gegen ihr Zielportfolio abgleichen",
};
// Die Leiste unten am Telefon braucht den Rand unter der Home-Leiste (env(safe-area-inset-bottom)).
export const viewport: Viewport = { viewportFit: "cover" };
export const dynamic = "force-dynamic";

export default async function RootLayout({ children }: { children: ReactNode }) {
  const db = database();
  const remembered = (await chosenStrategy()).id;
  const strategies = STRATEGIES.map(({ id, name }) => ({ id, name }));
  const { open, rows: watchlist } = watchlistRanking();
  const lastSync = db.latestSyncRun();
  const items: NavItem[] = [
    { href: "/", label: "Rangliste", count: open, countLabel: "offene oder zu prüfende Bewertungen" },
    { href: "/portfolio", label: "Portfolios" },
    { href: "/vorrat", label: "Datenvorrat" },
    { href: "/strategie", label: "Strategie" },
  ];
  // Der Abgleich ist Betrieb, keine Arbeit an Aktien: unten in der Seitenleiste, mit Stand und laufenden Läufen.
  const status: NavItem[] = [
    {
      href: "/abgleich",
      label: "Abgleich",
      sub: lastSync ? `zuletzt ${isoDate(lastSync.finishedAt.slice(0, 10))}${lastSync.ok ? "" : ", unvollständig"}` : "noch keiner",
      count: db.activeJobs().length,
      countLabel: "laufende oder wartende Läufe",
    },
  ];
  const scope = `Watchlist mit ${watchlist.length} ${watchlist.length === 1 ? "Titel" : "Titeln"}`;

  return (
    <html lang="de" className={geist.variable}>
      <body>
        <details className="topbar">
          <summary>
            {APP_NAME} <span>Suche und Strategie</span>
          </summary>
          <StockSearch />
          <StrategySwitch strategies={strategies} remembered={remembered} />
          <Nav items={status} label="Betrieb" className="nav status" />
        </details>
        <div className="shell">
          <aside className="sidebar">
            <Link href="/" className="brand">
              {APP_NAME}
            </Link>
            <span className="scope">{scope}</span>
            <StrategySwitch strategies={strategies} remembered={remembered} />
            <StockSearch />
            <Nav items={items} />
            <Nav items={status} label="Betrieb" className="nav status" />
          </aside>
          <main className="canvas">
            {children}
            <p className="legal">
              Eigene Rechnung auf Basis von Anbieterdaten. Keine Anlageberatung. Wechselkurse: EZB, ergänzt um{" "}
              <a href="https://www.exchangerate-api.com">Rates By Exchange Rate API</a>.
            </p>
          </main>
        </div>
        {/* Am Telefon die Hauptziele unten, mit Wortbeschriftung statt hinter einem Menü (NN/g, Apple HIG: höchstens fünf). */}
        <Nav items={items} label="Hauptnavigation unten" className="tabbar" />
      </body>
    </html>
  );
}
