# Szenarien der Watchlist (`/`) und des Rahmens

Wann geöffnet: täglicher Einstieg, am Rechner und am Telefon (Home-Bildschirm). Aufgenommen am 19.12.2026 bei der Durchsicht der
ganzen Anwendung; Gewichte und Budgets hat der Nutzer mit seinen Antworten bestätigt.

| Nr. | Frage oder Handgriff                                                            | Gewicht | Klicks                                        | ohne Scrollen                                                                                                     | Antwort aus                                                                                                                                                         |
| --- | ------------------------------------------------------------------------------- | ------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R1  | Welche Titel führen gerade, wer ist Kandidat?                                   | MUSS 3  | 0                                             | 1440×900: sechs Zeilen; 390×844: drei Zeilen                                                                      | `strategyRanking` über `watchlistView` (`src/app/watchlistView.tsx`), für jede Strategie                                                                            |
| R2  | Was wartet auf mein Urteil? Einen offenen Titel bewerten                        | MUSS 3  | 1                                             | Punkt vor dem Namen jeder Zeile mit offener oder zu prüfender Bewertung; Zahl im Abzeichen der Tab-Leiste         | `incomplete` und `toReview` aus `rankWatchlist`; Klick auf „… offen, bewerten“ oder „prüfen“ in der Zeile                                                           |
| R3  | Hürde, Zahl der Kandidaten, offene, Stand der Kurse                             | SOLL 2  | 0                                             | Karten (1440×900), eine Zeile (390×844)                                                                           | `watchlistView`, `rankingMinimum` (Hürde oder Untergrenze)                                                                                                          |
| R4  | Titel aufnehmen                                                                 | SOLL 2  | 1                                             | Eingabefeld offen auf `/vorrat?aufnehmen=1`                                                                       | `addStocks` (`src/app/actions.ts`); rückgängig: von der Watchlist nehmen                                                                                            |
| R5  | Abgleich anstoßen                                                               | KANN 1  | 2                                             | in der Menüleiste (am Telefon im Menü oben rechts)                                                                | `startSync`; Lauf lässt sich auf `/abgleich` abbrechen                                                                                                              |
| R6  | Alle offenen Titel mit Gemini einstufen lassen                                  | SOLL 2  | 1                                             | Knopf bei den unvollständigen Titeln, beide Größen                                                                | neu: Lauf „Einstufen“ (`enqueueJob`) für `incomplete` aus `rankWatchlist`; nur Vorschläge                                                                           |
| R7  | Watchlist ausmisten: eine Gruppe oder einzelne Titel entfernen                  | SOLL 2  | 2 (Gruppe wählen, „Aus der Watchlist nehmen“) | Leiste über der Tabelle, klebt oben, sobald gewählt                                                               | `pruneGroup` (`src/app/pruneGroups.ts`) auf `strategyRanking`; `unwatchStocks`; rückgängig: „Rückgängig“ in der Meldung (`rewatchStocks`)                           |
| R8  | Was halte ich schon, und fehlt ein gehaltener Titel auf der Watchlist?          | SOLL 2  | 0                                             | Merker „im Bestand“ beim Namen; Hinweis über der Tabelle, wenn ein gehaltener Titel nicht auf der Watchlist steht | `heldStockIds`, `heldOutsideWatchlist` (`src/data/db.ts`); „Aufnehmen“ je Titel (`setWatched`) oder „Alle aufnehmen“ (`rewatchStocks`); rückgängig: Titel ausmisten |
| R9  | Welchen Kandidaten kauft kein Portfolio, weil seine Daten nicht bestätigt sind? | SOLL 2  | 0                                             | Satz oben und „Daten offen“ unter dem Zielgewicht                                                                 | `confirmedData` (`src/portfolio/portfolioRun.ts`)                                                                                                                   |

Arbeitsalltag (aufgenommen am 30.12.2026, vom Nutzer gewünscht): Alles, was an einem Handelstag anfällt, steht mit Höchstzahl an
Klicks und Bildschirmen in `src/app/workday.ts`; `mise run ui:alltag` misst jeden Weg von hier aus in beiden Größen. Der Tag findet
auf drei Seiten statt: Watchlist, Bewertung, Portfolios. Die Grenzen sind eine Sperrklinke: Sie sinken, wenn ein Weg kürzer wird.

Rahmen: Am Rechner Menüleiste oben, am Telefon Tab-Leiste unten. Die Tab-Leiste verdeckt nichts, was klickbar sein muss; Leisten mit `position: sticky; bottom` halten
`--tabbar-clear` Abstand (`src/app/globals.css`).

R6 (aufgenommen am 20.12.2026, vom Nutzer bestätigt): wie V6 im Datenvorrat, für alle unvollständigen Titel der Watchlist auf
einmal; einzelne Titel lassen sich dort ebenfalls per Kästchen wählen.
Ergänzt am 20.12.2026: Spinner und Funkeln am Namen wie V6 im Datenvorrat.
Umgesetzt am 20.12.2026: über der Liste „n offene ohne Vorschlag mit Gemini einstufen“ (beide Größen) und „Auswahl mit
Gemini einstufen“ (nur breit, weil die Kästchen am Telefon fehlen); Titel mit Vorschlag zeigen in der Spalte Stand
„Vorschlag liegt vor“.

R7 (aufgenommen am 20.12.2026, vom Nutzer gewählt: Ausmisten statt Leeren): Gruppen „Ausgeschlossene“, „Zahlen passen nicht“
und „Unter der Anleiherendite“ (auch vorläufig bei offenen Bewertungen) wählen alle ihre Titel auf einmal; Kandidaten und offene
Titel über der Hürde gehören in keine Gruppe. Die Leiste nennt, wie viele gewählt sind und wie viele davon im Bestand eines
Portfolios liegen. Danach meldet die Watchlist die Zahl und bietet „Rückgängig“ an. Die Kästchen stehen jetzt in beiden Größen,
damit auch „Auswahl mit Gemini einstufen“ (R6) am Telefon geht.

R2 geändert am 20.12.2026 (Vorgabe des Nutzers): kein Knopf „… bewerten“ und kein Satz „… zu prüfen“ mehr oben; was zu tun
ist, zeigt ein Punkt vor dem Namen in der Zeile.

R8 (aufgenommen am 20.12.2026, vom Nutzer bestätigt): gehaltene Titel müssen nicht auf der Watchlist stehen, sie bleiben für
ihr Portfolio Kandidat (Strategie 7.1). Damit die Watchlist den Überblick behält, trägt jeder gehaltene Titel den Merker „im
Bestand“, und ein gehaltener Titel außerhalb der Watchlist wird mit seinem Portfolio genannt. Geändert am 20.12.2026 (Vorgabe des
Nutzers): jede Strategie hat ihre eigene Watchlist; der Hinweis nennt zugeklappt die Zahl, aufgeklappt jeden Titel mit
„Aufnehmen“, daneben „Alle aufnehmen“ für die Watchlist der gewählten Strategie. Nach einem einzelnen bleibt die Liste offen
(`?bestand=offen`).
