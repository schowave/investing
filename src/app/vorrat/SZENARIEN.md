# Szenarien des Datenvorrats (`/vorrat`)

Wann geöffnet: zum Stöbern nach neuen Titeln und zum Aufnehmen. Aufgenommen am 19.12.2026, vom Nutzer bestätigt.

| Nr. | Frage oder Handgriff                               | Gewicht | Klicks                      | ohne Scrollen                            | Antwort aus                                       |
| --- | -------------------------------------------------- | ------- | --------------------------- | ---------------------------------------- | ------------------------------------------------- |
| V1  | Welche Titel außerhalb der Watchlist rechnen sich? | MUSS 3  | 0                           | Liste beginnt in 1440×900 im ersten Bild | `screening` bzw. `strategyScreening`              |
| V2  | Titel per ISIN oder Symbol aufnehmen               | MUSS 3  | 1 von der Rangliste, 1 hier | Eingabefeld offen mit `?aufnehmen=1`     | `addStocks`; rückgängig: „Entfernen“ in der Liste |
| V3  | Nach Name, Symbol oder ISIN suchen                 | SOLL 2  | 0                           | Suchfeld immer sichtbar                  | `stockpileFilter` (`filter.ts`)                   |
| V4  | Nach Region, Risiko, Rendite, Bewertung filtern    | KANN 1  | 1 („Filter“ aufklappen)     | offen, sobald ein Filter gesetzt ist     | `stockpileFilter`                                 |
| V5  | Titel auf die Watchlist nehmen oder entfernen      | SOLL 2  | 1                           | Knopf je Zeile                           | `setWatched`; rückgängig mit demselben Knopf      |
