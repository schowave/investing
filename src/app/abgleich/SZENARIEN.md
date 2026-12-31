# Szenarien des Abgleichs (`/abgleich`)

Wann geöffnet: wenn die Kopfleiste einen alten Stand zeigt oder nach dem Aufnehmen von Titeln. Aufgenommen am 19.12.2026, vom
Nutzer bestätigt.

| Nr. | Frage oder Handgriff                             | Gewicht | Klicks | ohne Scrollen                                            | Antwort aus                                    |
| --- | ------------------------------------------------ | ------- | ------ | -------------------------------------------------------- | ---------------------------------------------- |
| S1  | Was ist als Nächstes zu tun?                     | MUSS 3  | 0      | Satz unter dem Titel, Link zum Schritt                   | `steps`/`first` in `src/app/abgleich/page.tsx` |
| S2  | Den empfohlenen Schritt starten                  | MUSS 3  | 1      | einziger dunkler Knopf der Seite                         | Server Action des Schritts; Lauf abbrechbar    |
| S3  | Läuft gerade etwas, wie weit ist es?             | MUSS 3  | 0      | Karte „Aktuell“ und Warteschlange                        | `activeJobs`                                   |
| S4  | Wie viele Abrufe bleiben heute?                  | SOLL 2  | 0      | erste Kennzahl                                           | `eodhdBudget`                                  |
| S5  | Sofort abgleichen oder neu rechnen               | KANN 1  | 1      | Knöpfe im Titel, hell, solange ein Schritt empfohlen ist | `startSync`, `startRecompute`                  |
| S6  | Was hat Gemini diesen Monat gekostet, und wofür? | SOLL 2  | 0      | vierte Kennzahl                                          | `monthCost`                                    |
