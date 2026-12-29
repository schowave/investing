# Szenarien der Portfolio-Seite (`/portfolio/[id]`)

Wann geöffnet: nach dem Abgleich oder vor dem Handeln, um die Orders einzugeben. Aufgenommen am 19.12.2026, vom Nutzer bestätigt.

| Nr. | Frage oder Handgriff                                                       | Gewicht | Klicks               | ohne Scrollen                                                         | Antwort aus                                                   |
| --- | -------------------------------------------------------------------------- | ------- | -------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------- |
| P1  | Was muss ich jetzt verkaufen und kaufen, in welcher Reihenfolge, wie viel? | MUSS 3  | 0                    | „Zu tun“ direkt unter dem Titel; 1440×900 zehn Orders, 390×844 sieben | `orderSheet` (`src/portfolio/orders.ts`) über `loadPortfolio` |
| P2  | Warum dieser Vorschlag?                                                    | MUSS 3  | 0                    | Grund in derselben Zeile                                              | `row.reason`, bei Käufen `buyReason`                          |
| P3  | Wert, Positionen, Rendite, Baranteil gegen Ziel                            | SOLL 2  | 0                    | unter „Zu tun“                                                        | `loadPortfolio` (`view`)                                      |
| P4  | Ist und Ziel aller Titel                                                   | SOLL 2  | 0                    | nein, unter den Kennzahlen                                            | Tabelle „Ist gegen Ziel“                                      |
| P5  | Bestand pflegen                                                            | SOLL 2  | 1                    | Knopf im Titel                                                        | `saveHoldings`; rückgängig: alte Stückzahl eintragen          |
| P6  | Stückzahl eines Titels eintragen, der nicht oben steht                     | SOLL 2  | 1 (Vorschlag wählen) | Suchfeld oben in „Bestand pflegen“; springt zum Feld, Cursor darin    | `matchHoldings` (`src/app/portfolio/holdingFinder.tsx`)       |
| P7  | Order bei der Bank eingeben: ISIN, Stückzahl, Kurs, Gebühr                 | MUSS 3  | 1                    | in der aufgeklappten Zeile                                            | `orderList.tsx`                                               |
| P8  | Ausgeführte Order nachtragen                                               | MUSS 3  | 2                    | in der aufgeklappten Zeile, vorausgefüllt; rückgängig mit einem Klick | `executeOrder`, `revertOrder`                                 |
| P9  | Vorschlag bewusst nicht umsetzen                                           | SOLL 2  | 2                    | in der aufgeklappten Zeile; „Wieder zeigen“ unter der Liste           | `passOrder`                                                   |
| P10 | Was hat sich seit letzter Woche geändert?                                  | SOLL 2  | 0                    | unter „Zu tun“                                                        | `changesSince` (`src/portfolio/changes.ts`)                   |
| P11 | Welche Dividenden kommen?                                                  | KANN 1  | 1                    | Summe im Kopf der Karte                                               | `dividendOutlook` (`src/portfolio/dividends.ts`)              |
| P12 | Wikifolio abgleichen und sehen, wie weit es ist                            | SOLL 2  | 1                    | Knopf im Titel, Fortschritt darunter; Werte kommen von selbst         | `startWikifolioSync`, `wikifolioRun`                          |

„Zu tun“ fehlt bei Musterportfolios (sie handeln selbst) und wenn nichts zu tun ist; dann sagt die Feststellung unter dem Titel
das. Gehaltene Titel, die erst bewertet oder deren Zahlen erst geprüft werden müssen, stehen am Ende mit dem Weg zur Bewertung.
Verkäufe auf 0 % zeigen „alle n St.“, sonst die Stückzahl zum letzten Kurs gerundet. Tests: `src/portfolio/orders.test.ts`,
`src/app/orderActions.test.ts`, `src/portfolio/changes.test.ts`, `src/portfolio/dividends.test.ts`.
