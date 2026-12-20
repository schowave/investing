# Szenarien der Seiten „Szenarien“ (`/strategie/szenarien`, `/strategie/szenarien/[funktion]`)

Wann geöffnet: wenn der Nutzer verstehen will, auf welcher Grundlage eine Strategie entscheidet, vor einer Regeländerung oder
wenn ein Vorschlag überrascht. Die Seiten zeigen die Gherkin-Szenarien aus `docs/strategien/<id>/szenarien/*.feature`; jedes
läuft als Test (`src/strategies/<id>/szenarien.test.ts`), und `src/scenarios/gherkin.test.ts` prüft, dass die Seite dieselben
Szenarien und Schritte zeigt, die der Test ausführt.

Abgeleitet aus dem Wunsch des Nutzers vom 19.12.2026 („aus fachlicher Perspektive anschauen, auf welcher Basis Entscheidungen
getroffen werden“, „unter der Strategie-Seite mehrere Seiten“), ohne eigene Befragungsrunde; Gewichte und Budgets sind
Vorschlag und warten auf das Urteil des Nutzers.

| Nr. | Frage oder Handgriff                                                          | Gewicht | Klicks                                        | ohne Scrollen                                               | Antwort aus                                                  |
| --- | ----------------------------------------------------------------------------- | ------- | --------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------ |
| 1   | Auf welcher Grundlage entscheidet die Strategie? Welche Themen gibt es?       | MUSS 3  | 0 auf der Übersicht, 1 von `/strategie`       | Liste der Funktionalitäten (1440×900), erste zwei (Telefon) | `readScenarios` (`src/app/documents.ts`)                     |
| 2   | Was passiert im Fall X (etwa Sonderdividende, gehaltener Titel fällt heraus)? | MUSS 3  | 1 von der Übersicht                           | erstes Szenario mit Angenommen/Wenn/Dann                    | `parseFeature` (`src/scenarios/gherkin.ts`)                  |
| 3   | Zu welchem Abschnitt des Strategie-Dokuments gehört die Regel?                | SOLL 2  | 0 auf der Funktionalität, 1 bis zum Abschnitt | ja, in der Kopfzeile                                        | Zeile „Abschnitte:“ der Datei, Anker `abschnitt-<n>`         |
| 4   | Gelten die Beispiele für die heutige Version?                                 | SOLL 2  | 0                                             | ja, Hinweis unter dem Titel                                 | `strategy.version`; der Commit-Hook lässt nur grüne Tests zu |
| 5   | Dieselben Szenarien für die andere Strategie                                  | KANN 1  | 1 (Umschalter in der Kopfleiste)              | ja                                                          | `StrategySwitch`, `switchHref` (`src/app/strategyChoice.ts`) |
| 6   | Nächste oder vorige Funktionalität lesen                                      | KANN 1  | 1                                             | nein, am Ende der Seite                                     | Reihenfolge der Dateien                                      |

Handgriffe gibt es keine; die Seiten ändern nichts.

Ergänzt am 20.12.2026 (Wunsch des Nutzers): Szenario 3 geht auch umgekehrt. Unter jedem Abschnitt des Dokuments stehen
aufklappbar die Szenarien, die ihn belegen, und die Einträge des Änderungsprotokolls, die ihn nennen (`sectionNotes`,
`src/app/strategie/sectionNotes.ts`); ein Klick führt zum Szenario oder Eintrag. Abgrenzung: Das Dokument sagt, was gilt und
warum, und trägt die Werte; die Szenarien zeigen Beispiele, die als Tests laufen; die Änderungen, wie es dazu kam.
Die „Regel:“-Zeilen sind deshalb kurze Überschriften mit ihren Abschnitten in Klammern (`gherkin.test.ts` prüft: keine
Werte, höchstens 60 Zeichen, Abschnitt der Funktionalität); „Beispiele“ unter einem Abschnitt zeigt nur die Szenarien
seiner Regeln.
