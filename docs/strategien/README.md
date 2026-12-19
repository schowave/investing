# Strategien

Die Anwendung kann mehrere Strategien nebeneinander fahren (GLOSSARY: Strategie). Jede leitet aus dem gemeinsamen Datenstamm
eine Kennzahl je Titel ab; mit einem ihrer Profile wird daraus das Zielportfolio. Rangliste, Portfolios, Vorschau und Vergleich
auf der Portfolioseite, Musterportfolios und Rückblick finden eine neue Strategie von selbst.

| Strategie                 | Kennung             | Dokument                                             |
| ------------------------- | ------------------- | ---------------------------------------------------- |
| Rückflussrendite          | `rueckflussrendite` | `docs/STRATEGIE.md`, `docs/STRATEGIE-AENDERUNGEN.md` |
| Höchste Dividendenrendite | `dividendenrendite` | `docs/strategien/dividendenrendite/`                 |

Die Rückflussrendite ist älter als das Verzeichnis: Ihre Dokumente liegen direkt unter `docs/`, ihre Version ist
`STRATEGY_VERSION` in `src/valuation/run.ts`, ihr Abdruck liegt in `src/valuation/imprints/`, ihre Rechnung in `src/calc` und
`src/valuation`. `src/strategies/rueckflussrendite/` schließt sie nur an.

## Eine neue Strategie anlegen

1. **Ordner** `src/strategies/<kennung>/` mit `index.ts`. Die Kennung besteht aus Kleinbuchstaben, Ziffern und Bindestrich und
   steht später in Adressen und in der Datenbank; sie ändert sich nicht mehr.
2. **`index.ts`** exportiert `export const VERSION = "1.0";` (genau diese Zeile liest der Hook) und ein Objekt mit der
   Schnittstelle `Strategy` aus `src/strategies/strategy.ts`:
   - `score(db, stock, date)`: die Kennzahl heute aus der Datenbank; `doubtful` mit Grund, wenn der Wert nicht ernst zu nehmen
     ist (der Titel wird dann kein Kandidat).
   - `scoreAt(input)`: dieselbe Kennzahl zu einem früheren Stichtag aus dem, was damals bekannt war (Rückblick). Am besten
     teilen sich beide eine reine Funktion.
   - `profiles`: mindestens ein Profil mit den Werten für `targetPortfolio` (Basislimit, Grenzen, Tauschschwelle, Untergrenze
     der Kennzahl); `hurdle: true`, wenn die Untergrenze der Anleiherendite folgen soll.
   - Texte für die Oberfläche: `name`, `summary`, `metricLabel`, `metricNote`, `candidateRule`, `belowMinimum`.
   - `document` und `changelog`: `strategien/<kennung>/STRATEGIE.md` und `strategien/<kennung>/AENDERUNGEN.md`.
3. **Eintrag** in `STRATEGIES` in `src/strategies/index.ts`. Die Reihenfolge ist die der Reiter; die erste ist der Standard.
4. **Dokument** `docs/strategien/<kennung>/STRATEGIE.md` mit der Kopfzeile `**Version 1.0** vom TT.MM.JJJJ` und je Regel den
   Rubriken Regel, Begründung, Herkunft, Schwächen (Vorlage: `docs/strategien/dividendenrendite/STRATEGIE.md`). Werte gehören
   in eine Tabelle mit den Spalten „Schlüssel“ und „Wert“, die ein eigener Test mit den Konstanten vergleicht.
5. **Änderungsprotokoll** `docs/strategien/<kennung>/AENDERUNGEN.md` mit dem Eintrag zur Einführung.
6. **Tests** in `src/strategies/<kennung>/index.test.ts`: die Kennzahl an Beispielen, der Abgleich mit der Tabelle des
   Dokuments, ein Portfolio nach der Strategie.
7. **Szenarien** in `docs/strategien/<kennung>/szenarien/*.feature` (Gherkin auf Deutsch, `# language: de`, je Thema eine
   Datei mit Nummer vorn, Zeile „Abschnitte:“ mit den belegten Abschnitten des Dokuments) und die Schritte dazu in
   `src/strategies/<kennung>/szenarien.test.ts` mit `runScenarios` und `portfolioSteps` aus `src/test/scenarios.ts`. Die
   Seite „Szenarien“ unter `/strategie` zeigt sie ohne weiteres Zutun. Vorlage: `src/strategies/dividendenrendite/`.
8. **Abdruck**: `mise run strategy:imprint` schreibt `src/strategies/<kennung>/imprints/strategie-1.0.json`.
9. **Rückblick**: `pnpm run backtest --strategie <kennung> --name <kennung>`, zum Vergleich mit der Rückflussrendite
   `--vergleich <lauf>`; die Kennzahlen gehören ins Änderungsprotokoll.

`src/strategies/index.test.ts` prüft für jede Strategie im Verzeichnis, dass sie das alles mitbringt. Das Image kopiert
`docs/strategien/` ganz; das Dockerfile muss für eine neue Strategie nicht angepasst werden.

## Eine Strategie ändern

Wie bei der Rückflussrendite (`AGENTS.md`): Vermutung unter „Offene Fragen“ des Dokuments, mit dem Rückblick gegen den
geltenden Stand prüfen, Ergebnis ins Änderungsprotokoll, bei Annahme Dokument, Code, Tests und `VERSION` in einem Commit und
`mise run strategy:imprint`. Eine geänderte Regel bekommt ein Szenario, das vorher scheitert; der Hook verlangt eine geänderte
`.feature` der Strategie. Rückmeldungen von Lesern der Seite „Szenarien“ arbeitet der Skill `szenario-rueckmeldungen` ein. Der Hook `commit-msg` verlangt bei Code im Ordner der Strategie ihr Dokument, bei neuer `VERSION`
zusätzlich Protokoll, neuen Abdruck und die Kennzahlen des Rückblicks in der Nachricht; ohne Wirkung genügt die Zeile
„Strategie: ohne Wirkung“.
