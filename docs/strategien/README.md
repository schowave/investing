# Strategien

Die Anwendung kann mehrere Strategien nebeneinander fahren (GLOSSARY: Strategie). Jede leitet aus dem gemeinsamen Datenstamm
eine Kennzahl je Titel ab; mit einem ihrer Profile wird daraus das Zielportfolio. Watchlist, Datenvorrat (mit „Aufnehmen?“),
Strategie-Seite (Dokument, Szenarien, Änderungen, Tageswerte bei Hürde), Portfolios, Vorschau und Vergleich auf der
Portfolioseite, Musterportfolios, Rückblick und Vorwärtsprotokoll finden eine neue Strategie von selbst; sie zeigen jede Strategie gleich.

| Strategie                 | Kennung             | Code                                | Dokument, Protokoll, Szenarien       |
| ------------------------- | ------------------- | ----------------------------------- | ------------------------------------ |
| Rückflussrendite          | `rueckflussrendite` | `src/strategies/rueckflussrendite/` | `docs/strategien/rueckflussrendite/` |
| Höchste Dividendenrendite | `dividendenrendite` | `src/strategies/dividendenrendite/` | `docs/strategien/dividendenrendite/` |

Alle Strategien haben denselben Aufbau. Die Rückflussrendite gliedert ihren größeren Ordner in `calc/` (Rückfluss, Wachstum,
innere Rendite, Risiko, Profile), `valuation/` (Bewertung aus der Datenbank, Rangliste, Prüfung, Vorwärtsprotokoll),
`judgement/` (Vorschläge für die Urteilsfaktoren) und `imprints/`. Gemeinsam für alle sind `src/strategies/index.ts`
(Verzeichnis), `strategy.ts` (Schnittstelle), `ranking.ts` (Rangliste jeder Strategie), `document.ts` (Dokumente lesen) und
`src/portfolio/` (Verfahren zum Zielportfolio, Bestand gegen Ziel, Musterportfolio, Vergleich). Gemeinsamer Code greift auf
eine Strategie nur über das Verzeichnis zu.

## Eine neue Strategie anlegen

1. **Ordner** `src/strategies/<kennung>/` mit `index.ts`. Die Kennung besteht aus Kleinbuchstaben, Ziffern und Bindestrich und
   steht später in Adressen und in der Datenbank; sie ändert sich nicht mehr.
2. **`index.ts`** exportiert `export const VERSION = "1.0";` (genau diese Zeile liest der Hook) und ein Objekt mit der
   Schnittstelle `Strategy` aus `src/strategies/strategy.ts`:
   - `score(db, stock, date, cache)`: die Kennzahl heute aus der Datenbank; `doubtful` mit Grund, wenn der Wert nicht ernst zu
     nehmen ist (der Titel wird dann kein Kandidat). Wer teuer rechnet, legt Zwischenergebnisse in `cache` unter
     `<kennung>:<Aktie>` ab.
   - `explain(db, stock, date)` (wahlweise): was die Aktienseite zur Kennzahl zeigt (Befund, Kacheln, Herleitung). Ohne
     `explain` zeigt die gemeinsame Aktienseite Kennzahl, Rang und Gründe aus `score`, ohne Herleitung. Eine ganz eigene
     Aktienseite (wie die der Rückflussrendite mit Urteilen) ist eine Erweiterung in `OWN_STOCK_PAGES`
     (`src/app/aktie/[id]/strategyView.tsx`).
   - `scoreAt(input)`: dieselbe Kennzahl zu einem früheren Stichtag aus dem, was damals bekannt war (Rückblick). Am besten
     teilen sich beide eine reine Funktion.
   - `profiles`: mindestens ein Profil mit den Werten für `targetPortfolio` (Basislimit, Grenzen, Tauschschwelle, Untergrenze
     der Kennzahl); `hurdle: true`, wenn die Untergrenze der Anleiherendite folgen soll, dazu `hurdleSection` mit dem Abschnitt
     ihres Dokuments, der die Hürde regelt (Verweis in den Tageswerten); `judged`: ob sie je Titel ein Urteil
     verlangt (Risikofaktoren von Hand oder vom Einstufer).
   - `version` (aus `VERSION`) und `calcVersion`: die Version des Rechenmodells, die auch bei Änderungen der Rechnung ohne neue
     Regel steigt; der Rückblick hält sie fest.
   - Texte für die Oberfläche: `name`, `summary`, `metricLabel`, `metricNote`, `candidateRule`, `belowMinimum`; `claim`, wenn über
     dem Dokument ein Leitsatz statt der Kurzbeschreibung stehen soll.
   - `document` und `changelog`: `strategien/<kennung>/STRATEGIE.md` und `strategien/<kennung>/AENDERUNGEN.md`.
3. **Eintrag** in `STRATEGIES` in `src/strategies/index.ts` und ihre Kennung in `STRATEGY_IDS` (`src/strategies/ids.ts`, ein Test
   hält beide gleich). Die Reihenfolge ist die des Umschalters in der Kopfleiste; die erste ist der Standard. Beim nächsten Abgleich
   rechnet sie den Datenvorrat nach ihrer Kennzahl (`strategy_screening`). Eigene Spalten, Filter oder Knöpfe auf Watchlist und
   Datenvorrat sind freiwillig: als Erweiterung in `src/app/watchlistView.tsx` bzw. `src/app/vorrat/stockpileView.tsx`
   (Vorlage: die der Rückflussrendite).
4. **Dokument** `docs/strategien/<kennung>/STRATEGIE.md` mit der Kopfzeile `**Version 1.0** vom TT.MM.JJJJ` und je Regel den
   Rubriken Regel, Begründung, Herkunft, Schwächen (Vorlage: `docs/strategien/dividendenrendite/STRATEGIE.md`). Werte gehören
   in eine Tabelle mit den Spalten „Schlüssel“ und „Wert“, die ein eigener Test mit den Konstanten vergleicht.
5. **Änderungsprotokoll** `docs/strategien/<kennung>/AENDERUNGEN.md` mit dem Eintrag zur Einführung.
6. **Tests** in `src/strategies/<kennung>/index.test.ts`: die Kennzahl an Beispielen, der Abgleich mit der Tabelle des
   Dokuments, ein Portfolio nach der Strategie.
7. **Szenarien** in `docs/strategien/<kennung>/szenarien/*.feature` (Gherkin auf Deutsch, `# language: de`, je Thema eine
   Datei mit Nummer vorn, Zeile „Abschnitte:“ mit den belegten Abschnitten des Dokuments, „Regel:“ als kurze Überschrift ohne Werte mit
   ihren Abschnitten in Klammern) und die Schritte dazu in
   `src/strategies/<kennung>/szenarien.test.ts` mit `runScenarios` und `portfolioSteps` aus `src/test/scenarios.ts`. Die
   Seite „Szenarien“ unter `/strategie` zeigt sie ohne weiteres Zutun. Vorlage: `src/strategies/dividendenrendite/`.
8. **Abdruck**: `mise run strategy:imprint` schreibt `src/strategies/<kennung>/imprints/strategie-1.0.json`.
9. **Rückblick**: `pnpm run backtest --strategie <kennung> --name <kennung>`, zum Vergleich mit der Rückflussrendite
   `--vergleich <lauf>`; die Kennzahlen gehören ins Änderungsprotokoll.

`src/strategies/index.test.ts` prüft für jede Strategie im Verzeichnis, dass sie das alles mitbringt.
`src/app/newStrategy.test.ts` führt eine Beispielstrategie, die es nur im Test gibt, durch Watchlist, Datenvorrat mit
„Aufnehmen?“ und Zielportfolio. `src/repo/strategyIds.test.ts` lehnt im gemeinsamen Code feste Kennungen einer Strategie ab
(etwa `strategy.id === "…"`) und Importe aus ihrem Ordner in `src/portfolio/` und den gemeinsamen Dateien von
`src/strategies/`; was eine Strategie mehr zeigt, gehört in ihre Erweiterung. Das Image kopiert
`docs/strategien/` ganz; das Dockerfile muss für eine neue Strategie nicht angepasst werden.

## Eine Strategie ändern

Für jede Strategie gleich (`AGENTS.md`): Vermutung unter „Offene Fragen“ des Dokuments, mit dem Rückblick gegen den
geltenden Stand prüfen, Ergebnis ins Änderungsprotokoll, bei Annahme Dokument, Code, Tests und `VERSION` in einem Commit und
`mise run strategy:imprint`. Eine geänderte Regel bekommt ein Szenario, das vorher scheitert; der Hook verlangt eine geänderte
`.feature` der Strategie. Rückmeldungen von Lesern der Seite „Szenarien“ arbeitet der Skill `szenario-rueckmeldungen` ein. Der Hook
`commit-msg` verlangt bei Code im Ordner der Strategie ihr Dokument, bei neuer `VERSION` zusätzlich Protokoll, neuen Abdruck und die Kennzahlen des Rückblicks in der Nachricht; ohne Wirkung genügt die Zeile
„Strategie: ohne Wirkung“.
