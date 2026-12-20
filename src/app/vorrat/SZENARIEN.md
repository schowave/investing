# Szenarien des Datenvorrats (`/vorrat`)

Wann geöffnet: zum Stöbern nach neuen Titeln und zum Aufnehmen. Aufgenommen am 19.12.2026, vom Nutzer bestätigt.

| Nr. | Frage oder Handgriff                                            | Gewicht | Klicks                                        | ohne Scrollen                                | Antwort aus                                                                                                        |
| --- | --------------------------------------------------------------- | ------- | --------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| V1  | Welche Titel außerhalb der Watchlist rechnen sich?              | MUSS 3  | 0                                             | Liste beginnt in 1440×900 im ersten Bild     | `screening` bzw. `strategyScreening`                                                                               |
| V2  | Titel per ISIN oder Symbol aufnehmen                            | MUSS 3  | 1 von der Watchlist, 1 hier                   | Eingabefeld offen mit `?aufnehmen=1`         | `addStocks`; rückgängig: „Entfernen“ in der Liste                                                                  |
| V3  | Nach Name, Symbol oder ISIN suchen, mit Vorschlägen beim Tippen | SOLL 2  | 0; ein Vorschlag öffnet die Aktienseite mit 1 | Suchfeld immer sichtbar, Vorschläge darunter | `/suche` (`searchStocks`), Enter ohne Auswahl `stockpileFilter`                                                    |
| V4  | Nach Region, Risiko, Rendite, Bewertung filtern                 | KANN 1  | 1 („Filter“ aufklappen)                       | offen, sobald ein Filter gesetzt ist         | `stockpileFilter`                                                                                                  |
| V5  | Titel auf die Watchlist nehmen oder entfernen                   | SOLL 2  | 1                                             | Knopf je Zeile                               | `setWatched`; rückgängig mit demselben Knopf                                                                       |
| V6  | Mehrere Titel auf einmal mit Gemini einstufen lassen            | MUSS 3  | 2 (Kästchen wählen, „Mit Gemini einstufen“)   | Knopf über der Liste, sobald Titel gewählt   | neu: Lauf „Einstufen“ in der Warteschlange (`enqueueJob`); Ergebnis nur Vorschläge, rückgängig: nichts gespeichert |

V6 (aufgenommen am 20.12.2026, vom Nutzer bestätigt): mit Recherche im Netz (Kästchen, standardmäßig an; eine höchstens 30 Tage
alte Recherche wird wiederverwendet). Der Lauf schreibt nur Vorschläge; die Titel erscheinen danach als „Vorschlag liegt vor“
und werden am Fließband auf der Aktienseite geprüft und gespeichert (Szenarien B2, C4). Fortschritt und Abbruch auf `/abgleich`
wie bei den anderen Läufen.
Umgesetzt am 20.12.2026: Kästchen je Zeile der Hauptliste (über das Attribut `form`, weil die Zeilen eigene Formulare haben),
Knopf „Auswahl mit Gemini einstufen“ und Kästchen „mit Recherche im Netz“ über der Liste, immer sichtbar; ohne Auswahl
meldet die Seite „Bitte mindestens einen Titel wählen“. Lauf `judge` (`src/jobs/judge.ts`), höchstens 50 Titel.

V1 und V5 ergänzt am 20.12.2026 (Vorgabe des Nutzers): Merker „Watchlist“ und „im Bestand“ hinter dem Namen statt nur der
Beschriftung des Knopfs; unter „Filter“ das Kästchen „nur Titel außerhalb der Watchlist“ (`outsideWatchlist`, Parameter `neu=1`).
