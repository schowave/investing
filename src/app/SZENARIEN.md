# Szenarien der Rangliste (`/`) und des Rahmens

Wann geöffnet: täglicher Einstieg, am Rechner und am Telefon (Home-Bildschirm). Aufgenommen am 19.12.2026 bei der Durchsicht der
ganzen Anwendung; Gewichte und Budgets hat der Nutzer mit seinen Antworten bestätigt.

| Nr. | Frage oder Handgriff                                    | Gewicht | Klicks | ohne Scrollen                                              | Antwort aus                                                                               |
| --- | ------------------------------------------------------- | ------- | ------ | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| R1  | Welche Titel führen gerade, wer ist Kandidat?           | MUSS 3  | 0      | 1440×900: sechs Zeilen; 390×844: drei Zeilen               | `rankWatchlist` (`watchlistRanking`, `src/app/server.ts`)                                 |
| R2  | Was wartet auf mein Urteil? Den nächsten Titel bewerten | MUSS 3  | 1      | Knopf „… bewerten“ in beiden Größen                        | `next` aus `rankWatchlist`                                                                |
| R3  | Hürde, Zahl der Kandidaten, offene, Stand der Kurse     | SOLL 2  | 0      | Karten (1440×900), eine Zeile (390×844)                    | `rankWatchlist`, `referenceRate(BOND_KEY)`                                                |
| R4  | Titel aufnehmen                                         | SOLL 2  | 1      | Eingabefeld offen auf `/vorrat?aufnehmen=1`                | `addStocks` (`src/app/actions.ts`); rückgängig: von der Watchlist nehmen                  |
| R5  | Abgleich anstoßen                                       | KANN 1  | 2      | in der Kopfleiste (am Telefon unter „Suche und Strategie“) | `startSync`; Lauf lässt sich auf `/abgleich` abbrechen                                    |
| R6  | Alle offenen Titel mit Gemini einstufen lassen          | SOLL 2  | 1      | Knopf bei den unvollständigen Titeln, beide Größen         | neu: Lauf „Einstufen“ (`enqueueJob`) für `incomplete` aus `rankWatchlist`; nur Vorschläge |

Rahmen: Die Tab-Leiste unten verdeckt nichts, was klickbar sein muss; Leisten mit `position: sticky; bottom` halten
`--tabbar-clear` Abstand (`src/app/globals.css`).

R6 (aufgenommen am 20.12.2026, vom Nutzer bestätigt): wie V6 im Datenvorrat, für alle unvollständigen Titel der Watchlist auf
einmal; einzelne Titel lassen sich dort ebenfalls per Kästchen wählen.
Umgesetzt am 20.12.2026: über der Liste „n offene ohne Vorschlag mit Gemini einstufen“ (beide Größen) und „Auswahl mit
Gemini einstufen“ (nur breit, weil die Kästchen am Telefon fehlen); Titel mit Vorschlag zeigen in der Spalte Stand
„Vorschlag liegt vor“.
