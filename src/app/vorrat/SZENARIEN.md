# Szenarien des Datenvorrats (`/vorrat`)

Wann geöffnet: zum Stöbern nach neuen Titeln und zum Aufnehmen. Aufgenommen am 19.12.2026, vom Nutzer bestätigt.

| Nr. | Frage oder Handgriff                                            | Gewicht | Klicks                                        | ohne Scrollen                                 | Antwort aus                                                                                                                                      |
| --- | --------------------------------------------------------------- | ------- | --------------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| V1  | Welche Titel außerhalb der Watchlist rechnen sich?              | MUSS 3  | 0                                             | Liste beginnt in 1440×900 im ersten Bild      | `stockpileSource` (`src/app/vorrat/source.ts`): `screening` bzw. `strategyScreening`                                                             |
| V2  | Titel per ISIN oder Symbol aufnehmen                            | MUSS 3  | 1 von der Watchlist, 1 hier                   | Eingabefeld offen mit `?aufnehmen=1`          | `addStocks`; rückgängig: „Entfernen“ in der Liste                                                                                                |
| V3  | Nach Name, Symbol oder ISIN suchen, mit Vorschlägen beim Tippen | SOLL 2  | 0; ein Vorschlag öffnet die Aktienseite mit 1 | Suchfeld immer sichtbar, Vorschläge darunter  | `/suche` (`searchStocks`), Enter ohne Auswahl `stockpileFilter`                                                                                  |
| V4  | Nach Region, Risiko, Rendite, Bewertung filtern                 | KANN 1  | 1 („Filter“ aufklappen)                       | offen, sobald ein Filter gesetzt ist          | `stockpileFilter`                                                                                                                                |
| V5  | Titel auf die Watchlist nehmen oder entfernen                   | SOLL 2  | 1                                             | Knopf je Zeile                                | `setWatched`; rückgängig mit demselben Knopf                                                                                                     |
| V6  | Mehrere Titel auf einmal mit Gemini einstufen lassen            | MUSS 3  | 2 (Kästchen wählen, „Mit Gemini einstufen“)   | Knopf über der Liste, sobald Titel gewählt    | neu: Lauf „Einstufen“ in der Warteschlange (`enqueueJob`); Ergebnis nur Vorschläge, rückgängig: nichts gespeichert                               |
| V7  | Sehen, welche Titel auf die Watchlist gehören                   | SOLL 2  | 0                                             | Chip „Aufnehmen?“ vor dem Namen, beide Größen | `admissionPicks` aus den Kandidaten von `watchlistView`, `stockpileSource` und `targetPortfolio`, jede Strategie; rückgängig: nichts gespeichert |

V6 (aufgenommen am 20.12.2026, vom Nutzer bestätigt): mit Recherche im Netz (Kästchen, standardmäßig an; eine höchstens 30 Tage
alte Recherche wird wiederverwendet). Der Lauf schreibt nur Vorschläge; die Titel erscheinen danach als „Vorschlag liegt vor“
und werden am Fließband auf der Aktienseite geprüft und gespeichert (Szenarien B2, C4). Fortschritt und Abbruch auf `/abgleich`
wie bei den anderen Läufen.
V7 (aufgenommen am 20.12.2026, vom Nutzer gewünscht): Vor dem Namen ein Chip „Watchlist“ für Titel, die schon darauf stehen,
und „Aufnehmen?“ für Titel, deren vorläufige innere Rendite den schwächsten Titel schlägt, den das Zielportfolio (erstes Profil,
ohne Bestand) heute aus der Watchlist nähme, und deren bisheriges Risiko noch eine Position von mindestens der Mindestgröße
zulässt; deren Knopf „Aufnehmen“ ist hervorgehoben. Geändert am 20.12.2026 (Beschwerde des Nutzers: mit GQG allein auf der
Watchlist kein einziger Vorschlag, weil die Schwelle GQG selbst war): „Aufnehmen?“ trägt, wen das Zielportfolio aus Watchlist
und den besten Titeln des Datenvorrats nähme; eine fast leere Watchlist bekommt die Titel vorgeschlagen, die sie füllen.
Ergänzt am 20.12.2026: Während des Laufs ein Spinner am Namen jedes Titels, der darin wartet oder dran ist (die Seite lädt
sich alle fünf Sekunden neu), danach ein Funkeln, solange der Vorschlag jünger ist als die gespeicherte Bewertung.
Umgesetzt am 20.12.2026: Kästchen je Zeile der Hauptliste (über das Attribut `form`, weil die Zeilen eigene Formulare haben),
Knopf „Auswahl mit Gemini einstufen“ und Kästchen „mit Recherche im Netz“ über der Liste, immer sichtbar; ohne Auswahl
meldet die Seite „Bitte mindestens einen Titel wählen“. Lauf `judge` (`src/jobs/judge.ts`), höchstens 50 Titel.

V1 und V5 ergänzt am 20.12.2026 (Vorgabe des Nutzers): Merker „Watchlist“ und „im Bestand“ hinter dem Namen statt nur der
Beschriftung des Knopfs; unter „Filter“ das Kästchen „nur Titel außerhalb der Watchlist“ (`outsideWatchlist`, Parameter `neu=1`).

V5, V7 und der Filter geändert am 20.12.2026 (Vorgabe des Nutzers): sie gelten für die Watchlist der gewählten Strategie;
jede Strategie hat ihre eigene. „Aufnehmen“ setzt den Titel nur auf ihre.
