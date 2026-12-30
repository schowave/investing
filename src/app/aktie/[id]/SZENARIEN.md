# Szenarien der Aktienseite (`/aktie/[id]`)

Wann geöffnet: aus der Watchlist zum Bewerten, aus einem Portfolio vor einem Kauf oder Verkauf, über die Suche. Aufgenommen am
19.12.2026 bei der Durchsicht der ganzen Anwendung, vom Nutzer bestätigt.

| Nr. | Frage oder Handgriff                                     | Gewicht | Klicks                        | ohne Scrollen                                                                        | Antwort aus                                                                                                         |
| --- | -------------------------------------------------------- | ------- | ----------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| A1  | Halte ich den Titel, und was schlägt das Portfolio vor?  | MUSS 3  | 0                             | Zeile über den Kennzahlen, beide Größen                                              | `loadPortfolio` je Portfolio (`held`)                                                                               |
| A2  | Innere Rendite, Kurs, Risiko, Limit                      | MUSS 3  | 0                             | ja; am Telefon ohne die Erläuterungen zu Risiko und Limit                            | `computeValuation`                                                                                                  |
| B1  | Offenen Titel bewerten                                   | MUSS 3  | 1 („Jetzt bewerten“ im Titel) | Knopf in beiden Größen                                                               | `v.missing`, `toReview` aus `rankWatchlist`                                                                         |
| B2  | Speichern und gleich den nächsten offenen Titel bewerten | MUSS 3  | 1 je Titel                    | Speicherleiste: Telefon unten über der Tab-Leiste, Desktop oben unter der Kopfleiste | `nextToAssess` (`src/app/assessQueue.ts`), `saveInputs` mit `weiter`; rückgängig: Werte ändern und erneut speichern |
| B3  | Nur speichern und auf dem Titel bleiben                  | SOLL 2  | 1                             | wie B2                                                                               | `saveInputs` ohne `weiter`                                                                                          |
| A3  | Vorheriger, nächster Titel derselben Liste               | KANN 1  | 1                             | ja, über dem Titel                                                                   | `neighboursFrom` (`stockCrumbs.tsx`), `stockpileNeighbours`                                                         |

A4 (aufgenommen am 30.12.2026, vom Nutzer gewünscht), MUSS 3: Stimmen die Daten, und darf der Titel gekauft werden? 0 Klicks, in
jeder Ansicht gleich: bestätigt eine Zeile, sonst ein Hinweis mit Befunden, Aktienzahl, Gewinn und Dividende zum Vergleich mit dem
Geschäftsbericht. „Von Gemini prüfen lassen“ 1 Klick (`startDataCheck`, Bericht mit Link danach). Selbst bestätigen 1 Klick; aus Watchlist oder Portfolio
steht danach der nächste gesperrte Titel da. Aus einem Portfolio zeigt die Seite dessen Strategie; „Zurücknehmen“ macht es rückgängig. Antwort aus: `dataStatus` (`src/data/dataStatus.ts`),
`confirmStockData`, `withdrawStockData`. Tests: `src/data/dataStatus.test.ts`, `src/app/actions.test.ts`.

B5 (aufgenommen am 30.12.2026, vom Nutzer gewünscht), MUSS 3: Beim Bewerten die Zahlen sehen. Am Rechner 0 Klicks und ohne
Scrollen neben dem Formular (scrollt für sich), unter 1100 px Breite und am Telefon 1 Klick auf „Zahlen“ in der Speicherleiste.
Antwort aus: `YearsCompact` (`years.tsx`), Herleitung, `DividendSection`, `PriceSection`. Geprüft von `mise run ui:alltag`.

B4 (aufgenommen am 29.12.2026, vom Nutzer gewünscht), MUSS 3: Einen Titel des Datenvorrats bewerten, auch wenn er nicht auf der
Watchlist steht. 1 Klick, ohne Scrollen: in der Ansicht der Rückflussrendite „Jetzt bewerten“, solange Eingaben fehlen, in jeder
anderen „Zur Bewertung“ in der Zeile „Nach Rückflussrendite“ (`assessmentPath`); D5 bleibt. „Speichern, weiter zu …“ und
Vorheriger/Nächster gehen durch die Liste, aus der man kam, der Reiter bleibt. Antwort aus: `stockpileNeighbours`, `saveInputs`
mit `weiter` und `weiterVon`. Tests: `src/app/vorrat/filter.test.ts`, `src/app/actions.test.ts`.

B2 geht immer vorwärts: Bleibt ein Titel nach dem Speichern offen (Feld leer gelassen), führt der Knopf nicht zu ihm zurück.
Nach dem letzten offenen Titel zeigt die Leiste nur „Bewertung speichern“. Tests: `src/app/assessQueue.test.ts`,
`src/app/actions.test.ts` („Speichern und weiter“).

## Bewertung mit sichtbarer Grundlage (aufgenommen am 20.12.2026, vom Nutzer bestätigt)

Wann geöffnet: am Fließband beim Bewerten neuer Titel (häufigster Fall), seltener zum Prüfen einer bestehenden Bewertung.
„Vorschlag“ heißt hier: der Wert des Einstufers (Gemini oder Jev) mit Begründung und Belegen, gespeichert je Titel und Faktor.
Ob Gemini Jev als Einstufer ersetzt, entscheidet der Vergleich (`pnpm run einstufer-vergleich`); bleibt Jev, kommt die
Begründung je Faktor aus dem passenden Abschnitt der Recherche.
Offene Szenarien vor dem Umbau (Ausgangsstand 20.12.2026): C1, C2, C3, C4, C5, C6 und C7 beantwortet die Seite heute nicht;
C8 nur als Summe im Kopf („Risikowert“) und im zugeklappten Teil „Risikofaktoren aus Zahlen“.
Umgesetzt am 20.12.2026 als Karten je Faktor (`judgementCards.tsx`, Daten aus `factorViews`, `openBases` und `riskDrivers` in
`assessment.ts`); erfüllt C1–C8. C7 seit dem 20.12.2026 mit dem Verlauf der Werte von Hand (`manual_input_history`,
`historyLines`). Offen: Die Vorbelegung „Vorschlag X, ich Y“ aus C5 steht als Platzhalter, weil das Feld sonst eine Notiz
von Opus überschriebe.

| Nr. | Frage oder Handgriff                                                                 | Gewicht | Klicks               | ohne Scrollen                                         | Antwort aus                                                                            |
| --- | ------------------------------------------------------------------------------------ | ------- | -------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------- |
| C1  | Warum gilt dieser Wert? Stufe in Worten, Wert, Herkunft und Begründung in einem Satz | MUSS 3  | 0                    | die ersten drei Faktoren am Desktop                   | Vorschlag je Faktor (neu: Begründung) und geltender Wert aus `computeValuation`        |
| C2  | Belege, Stufenleiter mit Wahrscheinlichkeiten und passender Abschnitt der Recherche  | MUSS 3  | 1 (Zeile aufklappen) | nein                                                  | Vorschlag je Faktor (Belege, `probabilities`), Recherche nach Überschriften            |
| C3  | Was braucht meine Aufmerksamkeit? Unsichere Vorschläge und solche mit Abzug zuerst   | SOLL 2  | 0                    | ja, oberste Zeilen aufgeklappt                        | Sicherheit < 70 % oder Abzug > 0 im Vorschlag                                          |
| C4  | Alle sicheren Vorschläge übernehmen                                                  | SOLL 2  | 1                    | Knopf über den zugeklappten Zeilen                    | `saveInputs` mit den Vorschlägen; rückgängig: Werte ändern und erneut speichern        |
| C5  | Vom Vorschlag abweichen und kurz begründen                                           | MUSS 3  | 1 (Wert eingeben)    | Feld in der aufgeklappten Zeile                       | `saveInputs` speichert Wert und Begründung je Faktor; Vorbelegung „Vorschlag X, ich Y“ |
| C6  | Vorschlag bleibt sichtbar, auch nachdem ein Wert gespeichert ist                     | MUSS 3  | 0                    | in der Zeile                                          | Vorschlag je Faktor, unabhängig vom geltenden Wert                                     |
| C7  | Wer hat wann welchen Wert gesetzt (Verlauf je Faktor)                                | SOLL 2  | 1 (Zeile aufklappen) | nein                                                  | neu: Verlauf der Eingaben je Faktor statt Überschreiben                                |
| C8  | Was treibt den Risikowert? Beitrag je Faktor, Klick springt zur Zeile                | SOLL 2  | 0 Desktop, 1 Telefon | neben dem Formular am Desktop, am Telefon in „Zahlen“ | `computeValuation` (Risikofaktoren)                                                    |

## Aktienseite nach Höchster Dividendenrendite (aufgenommen am 20.12.2026, vom Nutzer bestätigt)

Wann geöffnet: aus der Watchlist oder einem Portfolio der Dividendenrendite, um zu sehen, warum ein Titel dort steht oder fehlt,
und vor einem Kauf oder Verkauf. Die Seite folgt der gewählten Strategie (`?strategie=`, sonst die gemerkte); gemeinsam bleiben
Kopf, Bestandszeile, Kursverlauf und Zahlen. Was die Strategie zeigt, liefert sie selbst über das Verzeichnis
(`Strategy.explain`), damit die Seite nichts aus ihrem Ordner importiert; ohne `explain` zeigt sie Kennzahl und Gründe aus
`Strategy.score` (`scoreExplanation`). Eine eigene Seite hat nur, wer in `OWN_STOCK_PAGES` steht (heute die Rückflussrendite);
D6 gilt auf jeder Seite. Ausgangsstand 20.12.2026: Die Seite rechnet immer nach
der Rückflussrendite (Hinweis unter dem Umschalter); D1 bis D7 beantwortet sie nicht, die Rendite der letzten zwölf Monate steht
nur klein in der Karte „Dividende“ und zählt dort Sonderdividenden nicht anders als die Strategie.

| Nr. | Frage oder Handgriff                                                                                             | Gewicht | Klicks              | ohne Scrollen                       | Antwort aus                                                               |
| --- | ---------------------------------------------------------------------------------------------------------------- | ------- | ------------------- | ----------------------------------- | ------------------------------------------------------------------------- |
| D1  | Dividendenrendite, Dividenden der letzten zwölf Monate, Kurs                                                     | MUSS 3  | 0                   | ja, beide Größen                    | `Strategy.explain` (Dividendenrendite: `dividendDerivation`)              |
| D2  | Rang und ob der Titel in den Top 10 steht; wenn nicht, wie weit Platz 10 entfernt ist                            | MUSS 3  | 0                   | ja, beide Größen                    | `strategyRanking` (Rang, `targetWeight`), Rendite des Zehnten             |
| D3  | Warum ist der Titel kein Kandidat? Keine Dividende, zweifelhaft hoch, Zahlungen in anderer Währung, nie geladen  | MUSS 3  | 0                   | im Befund unter dem Namen           | `Strategy.score` (`metric`, `doubtful`) und `explain`                     |
| D4  | Welche Zahlungen zählen, welche nicht und warum (Sonderzahlung laut Quelle, über dem Dreifachen, andere Währung) | MUSS 3  | 0                   | Desktop links neben der Dividende   | `dividendDerivation` je Zahlung der letzten zwölf Monate mit Grund        |
| D5  | Kein Urteil zu fällen: kein Reiter Bewertung, kein „Jetzt bewerten“, keine Speicherleiste                        | MUSS 3  | 0                   | –                                   | `Strategy.judgementBonus` 0, kein `explain`-Teil für Eingaben             |
| D6  | Wie steht der Titel nach den anderen Strategien? Rang je Strategie, ein Klick wechselt die Ansicht               | KANN 1  | 0 lesen, 1 wechseln | Zeile je Strategie unter dem Befund | `OtherStrategies`: `strategyRanking`, bei eigener Seite deren `rank`      |
| D7  | Bei welchem Kurs käme der Titel auf Platz 10?                                                                    | KANN 1  | 0                   | Linie im Kursverlauf                | Dividenden der letzten zwölf Monate geteilt durch die Rendite des Zehnten |

Der Umschalter zeigt auf der Aktienseite keinen Hinweis mehr; er wechselt die Ansicht. Tests: `dividendDerivation` in
`src/strategies/dividendenrendite/index.test.ts`, Szenario „Herleitung nennt jede Zahlung mit Grund“ in
`docs/strategien/dividendenrendite/szenarien/2-sonderdividenden.feature`.
