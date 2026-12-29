# Strategie „Höchste Dividendenrendite“

**Version 1.2** vom 29.12.2026

Eine bewusst einfache zweite Strategie neben der Rückflussrendite (`docs/strategien/rueckflussrendite/STRATEGIE.md`). Sie dient als Messlatte: Bringt die
aufwendige Rechnung der Rückflussrendite mit Rückfluss, Wachstum, Risikoraster und Urteil mehr als die schlichte Regel, die
Titel mit der höchsten Dividendenrendite zu kaufen?

**Keine Anlageberatung.** Das Dokument beschreibt eine private Rechenmethode, keine Empfehlung, Wertpapiere zu kaufen oder zu
verkaufen.

## 1. Kurzfassung

Aus der Watchlist kommen die zehn Titel mit der höchsten Dividendenrendite der letzten zwölf Monate ins Zielportfolio, jeder
mit 10 %. Sonderdividenden zählen nicht, und eine Rendite über 15 % gilt als Sonderfall oder Datenfehler. Es gibt keine
Bewertung, kein Urteil, keine Eingabe von Hand, keine Grenzen je Branche oder Region und keine Tauschschwelle.

## 2. Regeln

### 2.1 Dividendenrendite

**Regel.** Dividendenrendite = Summe der regelmäßigen Dividenden (2.3) mit Ex-Tag in den letzten zwölf Monaten / letzter
Kurs. Es zählen nur Zahlungen in der Kurswährung; Zahlungen in Pence oder Cent (GBX, ZAC, ILA) werden in die Hauptwährung
umgerechnet; nennt die Datenquelle keine Währung, gilt die Kurswährung. Ohne Kurs oder mit Zahlungen nur in anderen Währungen gibt es keine Dividendenrendite; ein Titel ohne jede
Zahlung hat die Dividendenrendite null. Wurden die Dividenden nie geladen, ist sie unbekannt, nicht null (2.2). Maßgeblich ist der Ex-Tag (ab ihm wird die Aktie ohne Anspruch auf die Zahlung
gehandelt), denn nur ihn nennt die Datenquelle verlässlich; der Zahltag liegt meist wenige Wochen danach.

**Begründung.** Die einfachste Kennzahl, die jeder nachrechnen kann. Zahlungen in anderen Währungen bräuchten den Wechselkurs
zum Ex-Tag; sie wegzulassen ist einfacher als sie falsch umzurechnen.

**Herkunft.** Eigene Setzung, angelehnt an „Dogs of the Dow“.

**Schwächen.** Die Kennzahl schaut zurück: Eine gekürzte Dividende zählt noch zwölf Monate mit. Ein fallender Kurs treibt sie
nach oben, auch wenn die Dividende wackelt (Dividendenfalle). Hinterlegungsscheine, deren Dividende der Anbieter in der
Heimatwährung meldet, fallen heraus.

### 2.2 Zielportfolio

**Regel.** Kandidat ist jeder Titel der Watchlist dieser Strategie und jeder Titel, den das Portfolio hält, mit einer Dividendenrendite über
null, die nicht zweifelhaft ist (2.3). Die
zehn mit der höchsten kommen hinein, jeder mit 10 %. Gibt es weniger als zehn, bleibt der Rest Bargeld. Anlagen außerhalb der
Strategie (Fonds, ETF, Anleihen im Bestand) belegen ihren Anteil vorab; die letzten Titel bekommen dann weniger oder keinen Platz. Ein gehaltener Titel,
der aus den zehn fällt, wird verkauft; eine gewachsene Position wird nicht gekürzt. Ein gehaltener Titel, dessen Dividenden nie
geladen wurden, bleibt stehen, bis sie da sind, und belegt seinen Anteil ebenfalls vorab.

**Begründung.** Gleiche Gewichte sind die einfachste Aufteilung und vermeiden, dass ein einzelner Titel das Ergebnis trägt.
Fehlende Daten sagen nichts über die Dividende und sind deshalb kein Grund zu verkaufen.

**Herkunft.** Eigene Setzung.

**Schwächen.** Ohne Tauschschwelle schlägt jede Verschiebung um Platz zehn als Vorschlag durch. Wer die Vorschläge nur einmal
im Jahr umsetzt, kommt der Vorlage am nächsten.

### 2.3 Sonderdividenden und Obergrenze

**Regel.** Eine Zahlung zählt nicht, wenn die Datenquelle sie als Sonderzahlung führt (Art „Special“, „Extra“ oder
„Supplemental“) oder wenn sie mehr als das Dreifache des Medians der Zahlungen aus den drei Jahren davor beträgt; liegen davor
weniger als drei Zahlungen, zählt sie. Liegt die Dividendenrendite danach über 15 %, gilt sie als zweifelhaft: Der Titel wird
kein Kandidat, ein gehaltener wird verkauft, und die Rangliste nennt den Grund.

| Schlüssel                        | Wert    | Bedeutung                                                      |
| -------------------------------- | ------- | -------------------------------------------------------------- |
| `sonderzahlung.faktor`           | 3-fach  | Zahlung über so viel mal dem Median gilt als Sonderdividende   |
| `sonderzahlung.zeitraum`         | 3 Jahre | Zeitraum vor der Zahlung, aus dem der Median stammt            |
| `sonderzahlung.mindestzahlungen` | 3       | so viele Zahlungen braucht der Median, sonst zählt die Zahlung |
| `rendite.obergrenze`             | 15 %    | darüber gilt die Rendite als Sonderfall oder Datenfehler       |
| `profil.positionen`              | 10      | Titel im Zielportfolio                                         |
| `profil.gewicht`                 | 10 %    | Gewicht je Titel                                               |

**Begründung.** Eine einmalige Ausschüttung (Verkauf einer Sparte, aufgestaute Gewinne) wiederholt sich nicht; mitgezählt
würde sie einen Titel für ein Jahr an die Spitze heben, und das Portfolio kaufte eine Rendite, die es nie bekommt. Die
Kennzeichnung der Datenquelle fehlt oft, daher zusätzlich der Vergleich mit den eigenen früheren Zahlungen. Der Median ist
unempfindlich gegen einzelne Ausreißer davor. Renditen über 15 % kommen bei Dividendentiteln kaum vor, die meist kurz vor
einer Kürzung stehen oder auf einem Datenfehler (falsche Einheit, unbereinigter Split) beruhen.

**Herkunft.** Eigene Setzung; die Werte sind gewählt, nicht ermittelt (siehe 3).

**Schwächen.** Ein Wechsel von jährlicher auf halbjährliche Zahlung ist unkritisch, umgekehrt (von vierteljährlich auf eine
Jahreszahlung) kann eine regelmäßige Zahlung als Sonderdividende herausfallen, bis drei Jahreszahlungen vorliegen. Eine
dauerhaft erhöhte Dividende zählt erst mit, sobald der Median nachgezogen hat.

## 3. Rückblick

Die Strategie läuft durch denselben Rückblick wie die Rückflussrendite (Spezifikation 8.1):
`pnpm run backtest --strategie dividendenrendite --name dividende`, zum Vergleich mit der Rückflussrendite zusätzlich
`--vergleich <lauf der Rückflussrendite>`. Ergebnisse stehen im Änderungsprotokoll (`AENDERUNGEN.md`).

## 4. Offene Fragen

- Umschichtung: jährlich statt bei jedem Lauf?
- Werte in 2.3: Faktor 2 oder 4, Obergrenze 10 % oder 20 % im Rückblick prüfen.
