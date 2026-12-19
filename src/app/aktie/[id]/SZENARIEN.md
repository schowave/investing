# Szenarien der Aktienseite (`/aktie/[id]`)

Wann geöffnet: aus der Rangliste zum Bewerten, aus einem Portfolio vor einem Kauf oder Verkauf, über die Suche. Aufgenommen am
19.12.2026 bei der Durchsicht der ganzen Anwendung, vom Nutzer bestätigt.

| Nr. | Frage oder Handgriff                                     | Gewicht | Klicks                        | ohne Scrollen                                             | Antwort aus                                                                                                         |
| --- | -------------------------------------------------------- | ------- | ----------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| A1  | Halte ich den Titel, und was schlägt das Portfolio vor?  | MUSS 3  | 0                             | Zeile über den Kennzahlen, beide Größen                   | `loadPortfolio` je Portfolio (`held`)                                                                               |
| A2  | Innere Rendite, Kurs, Risiko, Limit                      | MUSS 3  | 0                             | ja; am Telefon ohne die Erläuterungen zu Risiko und Limit | `computeValuation`                                                                                                  |
| B1  | Offenen Titel bewerten                                   | MUSS 3  | 1 („Jetzt bewerten“ im Titel) | Knopf in beiden Größen                                    | `v.missing`, `toReview` aus `rankWatchlist`                                                                         |
| B2  | Speichern und gleich den nächsten offenen Titel bewerten | MUSS 3  | 1 je Titel                    | Speicherleiste über der Tab-Leiste, beide Größen          | `nextToAssess` (`src/app/assessQueue.ts`), `saveInputs` mit `weiter`; rückgängig: Werte ändern und erneut speichern |
| B3  | Nur speichern und auf dem Titel bleiben                  | SOLL 2  | 1                             | wie B2                                                    | `saveInputs` ohne `weiter`                                                                                          |
| A3  | Vorheriger, nächster Titel derselben Liste               | KANN 1  | 1                             | ja, über dem Titel                                        | `watchlistRanking`, `stockpileNeighbours`                                                                           |

B2 geht immer vorwärts: Bleibt ein Titel nach dem Speichern offen (Feld leer gelassen), führt der Knopf nicht zu ihm zurück.
Nach dem letzten offenen Titel zeigt die Leiste nur „Bewertung speichern“. Tests: `src/app/assessQueue.test.ts`,
`src/app/actions.test.ts` („Speichern und weiter“).
