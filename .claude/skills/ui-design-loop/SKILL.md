---

name: ui-design-loop
description: Oberfläche und Bedienung einer Seite umbauen, ausgehend von den Fragen, die die Seite beantworten muss, geprüft im Browser gegen eine Kopie der Datenbank. Use before eine Seite neu gebaut, umgebaut oder neu gestaltet wird, zwei Entwürfe einer Seite verglichen werden oder die UI/UX insgesamt umgebaut werden soll („Seite neu bauen“, „Redesign“, „UI umbauen“, „UX verbessern“). Eine kleine Korrektur (ein Text, ein Abstand, ein Fehler) prüft nur die Szenarien der Seite erneut.
---

# UI-Design-Schleife

Eine Seite wird gegen **Szenarien** entworfen: die Fragen, die der Nutzer auf ihr beantworten, und die Handgriffe, die er auf
ihr erledigen will, jeweils mit der erwarteten Antwort, die sich aus der Datenbank oder einer Funktion im Code ergibt (etwa
`rankWatchlist`, `loadPortfolio`, `strategyRanking`). Das Aussehen beurteilt der Nutzer; ob eine Seite ihre Szenarien erfüllt,
wird im Browser geprüft. Die Urteile des Nutzers sind **Vorgaben** und stehen in `VORGABEN.md` neben dem Code der Seite
(z. B. `src/app/portfolio/[id]/VORGABEN.md`), neueste zuerst; die Szenarien in `SZENARIEN.md` daneben.

Seiten und ihre Namen kommen aus `GLOSSARY.md` (Watchlist, Aktienseite, Datenvorrat, Portfolio …): `/` Watchlist,
`/aktie/[id]` Aktienseite, `/portfolio` und `/portfolio/[id]`, `/vorrat` Datenvorrat, `/strategie`, `/abgleich`. Ein Begriff,
der dort fehlt oder anders gemeint ist, wird mit dem Skill `domain-modeling` geklärt, bevor er auf einer Seite steht.

## Welcher Zweig

- **Neue Seite oder Umbau** → alle Schritte.
- **Kleine Korrektur** an einer Seite mit `SZENARIEN.md` → Schritt 6 nur für die berührten Szenarien, dann Schritt 7.

## Schritte

1. **Fragen.** Den Nutzer mit dem Skill `grilling` befragen, in Runden nummerierter Fragen mit Empfehlung. Heraus kommt je
   Seite: wann er sie öffnet (täglicher Einstieg, vor einem Kauf, nach dem Abgleich …), die Fragen und Handgriffe, jeweils mit
   Gewicht (MUSS 3, SOLL 2, KANN 1), Klickbudget (0 = beim Laden lesbar), ob die Antwort ohne Scrollen sichtbar sein muss
   (1440×900 und am Telefon 390×844, die App liegt auf dem Home-Bildschirm) und woher die Antwort im Code kommt; ein Handgriff
   nennt seine Server Action (`src/app/actions.ts`) und wie er sich rückgängig machen lässt.
   Fertig, wenn jedes Szenario alle fünf Angaben hat und der Nutzer die Liste bestätigt hat.
2. **Szenarien festhalten** in `SZENARIEN.md` der Seite. Was sich rechnen lässt (welche Titel ins Ziel kommen, welche
   Vorschläge entstehen), bekommt einen Test gegen die Funktion, aus der die Seite liest, nicht gegen das HTML.
   Fertig, wenn die Datei steht und `mise run check` grün ist.
3. **Ausgangsstand.** Die Seite, wie sie heute ist, gegen jedes Szenario prüfen (Schritt 6) und Bildschirmfotos in beiden
   Größen in den Scratchpad legen. Das ist der Stand, den der neue Entwurf schlagen muss; ein Szenario, das die Seite heute
   nicht beantwortet, wird mit dieser Notiz als offen geführt.
4. **Richtung.** `impeccable` für die Richtung. Gibt es noch kein `DESIGN.md` im Wurzelverzeichnis, beschreibt die
   Richtung zuerst den heutigen Stand (`src/app/globals.css`, die Bausteine in `src/app/parts.tsx`), bis der Nutzer eine
   andere wählt. Zwei oder drei Entwürfe nebeneinander bauen, als eigene Route oder hinter einem Parameter (`?entwurf=a`),
   und den Nutzer paarweise vergleichen lassen; jedes Urteil in `VORGABEN.md`, bevor der nächste Entwurf entsteht.
5. **Bauen** des gewählten Entwurfs. Vorher den passenden Leitfaden in `node_modules/next/dist/docs/` lesen (AGENTS.md:
   diese Next.js-Version weicht ab). Subagenten laufen auf Sonnet, je einer pro Dateigruppe, in eigenen Worktrees
   (`.worktreeinclude` gibt jedem eine eigene Kopie der Datenbank).
6. **Prüfen**, bis jedes Szenario erfüllt ist: den Entwicklungsserver gegen eine Kopie der Datenbank starten, nie gegen
   `data/investing.sqlite` selbst (beim Öffnen laufen Migrationen):
   `sqlite3 data/investing.sqlite ".backup <scratchpad>/ui.sqlite"`, dann
   `INVESTING_DB=<scratchpad>/ui.sqlite pnpm exec next dev -p 3123` im Hintergrund. Im Orca-Browser (Skill `orca-cli`)
   je Szenario öffnen, in 1440×900 und 390×844 fotografieren und die Antwort mit der erwarteten vergleichen; Klicks zählen.
   Nur die berührten Szenarien, ein Server zur Zeit; danach den Server beenden (`pkill -f "next dev -p 3123"`).
   Ein Bildschirmfoto des Nutzers mit einer Beschwerde wird eine Vorgabe in `VORGABEN.md` und, wo es sich prüfen lässt,
   zuerst ein Szenario, das scheitert, bevor es behoben wird.
7. **Abschluss.** Der Leiter, nicht der Subagent, prüft einmal alle Szenarien der Arbeit in beiden Größen und den Druck
   (`/strategie` hat eine Druckansicht); dann die Abschlussprüfung von `impeccable`, `mise run ui:audit` (keine Verstöße),
   `mise run check`, und bei geänderter
   Startseite oder neuen Routen `mise run docker:smoke`.
   Fertig, wenn jedes Szenario erfüllt ist und der Nutzer das Ergebnis gesehen hat.
8. **Entscheidung und Auslieferung.** Zwischen zwei Entwürfen entscheidet der Nutzer nach dem Vergleich; eine Wahl, die
   schwer zurückzunehmen ist, wird eine ADR in `docs/adr/`. Danach schreibt `impeccable-documenter` `DESIGN.md` aus dem,
   was gebaut wurde, und die Entwurfsrouten verschwinden. Ein Push auf `main` ist ein Deployment (AGENTS.md, Betrieb):
   committen und pushen nur auf Ansage des Nutzers.
