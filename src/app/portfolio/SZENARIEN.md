# Szenarien der Übersicht „Portfolios“ (`/portfolio`)

Wann geöffnet: jeden Handelstag nach dem Abgleich, um zu sehen, was in welchem Portfolio vorgeschlagen ist, und es gleich zu
erledigen. Aufgenommen am 30.12.2026. Klicks zählen ab dieser Seite; Klicks und Scrollen ab der Watchlist prüft `mise run ui:alltag`.

| Nr. | Frage oder Handgriff                                             | Gewicht | Klicks                    | ohne Scrollen                                                          | Antwort aus                                                            |
| --- | ---------------------------------------------------------------- | ------- | ------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| U1  | Wert, Positionen, Zahl der Vorschläge und Stand je Portfolio     | MUSS 3  | 0                         | Tabelle oben, beide Größen                                             | `loadPortfolio`, `orderSheet`                                          |
| U2  | Was ist in jedem Portfolio zu kaufen und zu verkaufen?           | MUSS 3  | 0                         | am Rechner zwei Karten nebeneinander                                   | `orderSheet`                                                           |
| U3  | Order buchen oder übergehen                                      | MUSS 3  | 2                         | in der aufgeklappten Zeile; danach steht man wieder an derselben Karte | `executeOrder`, `passOrder`, `orderReturn`; rückgängig mit einem Klick |
| U4  | Alle Orders eines Wikifolios aufgeben                            | MUSS 3  | 1                         | Knopf unter den Zeilen                                                 | `placeWikifolioOrders`; wartende Orders sind löschbar                  |
| U5  | Bestand abgleichen oder aus der comdirect holen                  | SOLL 2  | 1                         | Knopf im Kopf der Karte                                                | `startWikifolioSync`, `/portfolio/[id]/comdirect`                      |
| U7  | Welche Titel sind ohne bestätigte Daten vom Kauf gesperrt?       | SOLL 2  | 0 die Anzahl, 1 die Titel | Hinweis über den Zeilen, wie P15                                       | `UnconfirmedNotice`, `unconfirmed`                                     |
| U6  | Kandidaten suchen lassen und sehen, was die letzte Suche brachte | SOLL 2  | 1                         | Fuß der Karte                                                          | `prepareCandidatesFor`, `candidatesRun`                                |

Musterportfolios handeln selbst und stehen nur in der Tabelle.
