# Szenarien der Portfolio-Seite (`/portfolio/[id]`)

Wann geöffnet: nach dem Abgleich oder vor dem Handeln, um die Orders einzugeben. Aufgenommen am 19.12.2026, vom Nutzer bestätigt.

| Nr. | Frage oder Handgriff                                                       | Gewicht | Klicks               | ohne Scrollen                                                         | Antwort aus                                                   |
| --- | -------------------------------------------------------------------------- | ------- | -------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------- |
| P1  | Was muss ich jetzt verkaufen und kaufen, in welcher Reihenfolge, wie viel? | MUSS 3  | 0                    | „Zu tun“ direkt unter dem Titel; 1440×900 zehn Orders, 390×844 sieben | `todoRows` (`src/app/portfolio/todo.ts`) über `loadPortfolio` |
| P2  | Warum dieser Vorschlag?                                                    | MUSS 3  | 0                    | Grund in derselben Zeile                                              | `row.reason`                                                  |
| P3  | Wert, Positionen, Rendite, Baranteil gegen Ziel                            | SOLL 2  | 0                    | unter „Zu tun“                                                        | `loadPortfolio` (`view`)                                      |
| P4  | Ist und Ziel aller Titel                                                   | SOLL 2  | 0                    | nein, unter den Kennzahlen                                            | Tabelle „Ist gegen Ziel“                                      |
| P5  | Bestand pflegen                                                            | SOLL 2  | 1                    | Knopf im Titel                                                        | `saveHoldings`; rückgängig: alte Stückzahl eintragen          |
| P6  | Stückzahl eines Titels eintragen, der nicht oben steht                     | SOLL 2  | 1 (Vorschlag wählen) | Suchfeld oben in „Bestand pflegen“; springt zum Feld, Cursor darin    | `matchHoldings` (`src/app/portfolio/holdingFinder.tsx`)       |

„Zu tun“ fehlt bei Musterportfolios (sie handeln selbst) und wenn nichts zu tun ist; dann sagt die Feststellung unter dem Titel
das. Gehaltene Titel, die erst bewertet oder deren Zahlen erst geprüft werden müssen, stehen am Ende mit dem Weg zur Bewertung.
Verkäufe auf 0 % zeigen „alle n St.“, sonst die Stückzahl zum letzten Kurs gerundet. Test: `src/app/portfolio/todo.test.ts`.
