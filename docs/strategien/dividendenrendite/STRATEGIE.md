# Strategie „Höchste Dividendenrendite“

**Version 1.3** vom 30.12.2026

Eine bewusst einfache zweite Strategie neben der Rückflussrendite (`docs/strategien/rueckflussrendite/STRATEGIE.md`). Sie dient als Messlatte: Bringt die
aufwendige Rechnung der Rückflussrendite mit Rückfluss, Wachstum, Risikoraster und Urteil mehr als die schlichte Regel, die
Titel mit der höchsten Dividendenrendite zu kaufen?

**Keine Anlageberatung.** Das Dokument beschreibt eine private Rechenmethode, keine Empfehlung, Wertpapiere zu kaufen oder zu
verkaufen.

## 1. Kurzfassung

Aus der Watchlist kommen die zehn Titel mit der höchsten Dividendenrendite der letzten zwölf Monate ins Zielportfolio, jeder
mit bis zu 10 %. Sonderdividenden zählen nicht, und eine Rendite über 15 % gilt als Sonderfall oder Datenfehler. Es gibt keine
Bewertung, kein Urteil, keine Eingabe von Hand, keine Grenzen je Branche oder Region und keine Tauschschwelle.

## 2. Regeln

### 2.1 Dividendenrendite

**Regel.** Dividendenrendite = Summe der regelmäßigen Dividenden (2.3) eines Jahres / letzter Kurs. Das Jahr endet mit der
letzten regelmäßigen Zahlung und ist um `zeitraum.toleranz` (2.3) verkürzt: Es zählt, was nach dem Tag liegt, der zwölf Monate
weniger die Toleranz vor ihr liegt. Liegt die letzte Zahlung länger zurück als zwölf Monate und die Toleranz, zahlt der Titel
nicht mehr, und die Dividendenrendite ist null. Es zählen nur Zahlungen in der Kurswährung; Zahlungen in Pence oder Cent (GBX, ZAC, ILA) werden in die Hauptwährung
umgerechnet; nennt die Datenquelle keine Währung, gilt die Kurswährung. Ohne Kurs gibt es keine Dividendenrendite, ebenso wenn in den letzten zwölf Monaten und der Toleranz nur Zahlungen in anderen Währungen liegen; ein Titel ohne
Zahlung in dieser Zeit hat die Dividendenrendite null. Wurden die Dividenden nie geladen, ist sie unbekannt, nicht null (2.2). Maßgeblich ist der Ex-Tag (ab ihm wird die Aktie ohne Anspruch auf die Zahlung
gehandelt), denn nur ihn nennt die Datenquelle verlässlich; der Zahltag liegt meist wenige Wochen danach.

**Begründung.** Die einfachste Kennzahl, die jeder nachrechnen kann. Der Ex-Tag eines Jahreszahlers wandert von Jahr zu Jahr
um Tage; zwölf Monate bis heute enthielten dann kurz vor dem Ex-Tag keine Zahlung und kurz danach zwei, und der Titel fiele für
Tage aus dem Portfolio oder gälte als zweifelhaft. Vom letzten Ex-Tag aus gerechnet zählt jede Zahlung des Jahres genau einmal.
Zahlungen in anderen Währungen bräuchten den Wechselkurs
zum Ex-Tag; sie wegzulassen ist einfacher als sie falsch umzurechnen.

**Herkunft.** Eigene Setzung, angelehnt an „Dogs of the Dow“.

**Schwächen.** Die Kennzahl schaut zurück: Eine gekürzte Dividende zählt noch zwölf Monate mit. Stellt ein Titel die
Dividende ein, bleibt seine Rendite voll stehen, bis die Zahlung um die Toleranz überfällig ist, und fällt dann auf null;
vorher sank sie mit jeder ausgebliebenen Zahlung. Wer zwölfmal im Jahr zahlt und den Ex-Tag um mehr als etwa eine Woche
vorzieht, verliert die älteste Zahlung aus der Summe. Ein fallender Kurs treibt sie
nach oben, auch wenn die Dividende wackelt (Dividendenfalle). Hinterlegungsscheine, deren Dividende der Anbieter in der
Heimatwährung meldet, fallen heraus.

### 2.2 Zielportfolio

**Regel.** Kandidat ist jeder Titel der Watchlist dieser Strategie und jeder Titel, den das Portfolio hält, mit einer Dividendenrendite über
null, die nicht zweifelhaft ist (2.3). Wie bei jeder Strategie muss das Portfolio den Titel kaufen können (bei einem Wikifolio
steht er im Anlageuniversum; was es hält, gilt als handelbar), und ein Portfolio kann seine Auswahl auf die Titel beschränken,
die es schon hält; gekauft wird nur, wessen Daten bestätigt sind (Rückflussrendite 7.1). Die
`profil.positionen` mit der höchsten Rendite bilden das Zielportfolio, jeder mit bis zu `profil.gewicht` (2.3). Gibt es weniger,
bleibt der Rest Bargeld.

Ein gehaltener Titel unter den zehn behält sein Gewicht: Eine gewachsene Position wird nicht gekürzt, und für Käufe steht nur
zur Verfügung, was die gehaltenen unter den zehn nicht belegen. Dieses Geld geht der Reihe nach an die Titel mit der höchsten
Rendite, bis jeder sein Gewicht hat; ein neuer Titel, für den nichts übrig ist, wird nicht gekauft. Ein gehaltener Titel, der
aus den zehn fällt, wird verkauft. Anlagen außerhalb der Strategie (Fonds, ETF, Anleihen im Bestand) belegen ihren Anteil
vorab; reicht der Platz dann nicht einmal für die gehaltenen, bekommen die letzten weniger oder keinen, und der Teil darüber
wird verkauft. Ein gehaltener Titel, dessen Dividenden nie geladen wurden, bleibt stehen, bis sie da sind, und belegt seinen
Anteil ebenfalls vorab.

Der Rückblick (3) nimmt nur Titel mit Abschlüssen und einem Marktwert ab `rueckblick.marktwert` und von mehreren Notizen
eines Unternehmens eine (Rückflussrendite 10.3, Spezifikation 8.1).

**Begründung.** Gleiche Gewichte sind die einfachste Aufteilung und vermeiden, dass ein einzelner Titel das Ergebnis trägt.
Die zehn sind eine Zahl von Titeln, nicht zehnmal 10 %: Stockte das Ziel die neun kleineren auf 10 % auf, während einer
gewachsen ist, müsste dafür der zehnte verkauft werden, obwohl er zu den zehn gehört.
Fehlende Daten sagen nichts über die Dividende und sind deshalb kein Grund zu verkaufen.

**Herkunft.** Eigene Setzung.

**Schwächen.** Ohne Tauschschwelle schlägt jede Verschiebung um Platz zehn als Vorschlag durch. Die Gewichte laufen mit den
Kursen auseinander, denn zurück auf 10 % führt nur neues Geld oder ein Verkauf. Wer die Vorschläge nur einmal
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
| `zeitraum.toleranz`              | 21 Tage | so weit darf ein Ex-Tag von Jahr zu Jahr wandern (2.1)         |
| `rendite.obergrenze`             | 15 %    | darüber gilt die Rendite als Sonderfall oder Datenfehler       |
| `profil.positionen`              | 10      | Titel im Zielportfolio                                         |
| `profil.gewicht`                 | 10 %    | Gewicht je Titel beim Kauf                                     |

**Begründung.** Eine einmalige Ausschüttung (Verkauf einer Sparte, aufgestaute Gewinne) wiederholt sich nicht; mitgezählt
würde sie einen Titel für ein Jahr an die Spitze heben, und das Portfolio kaufte eine Rendite, die es nie bekommt. Die
Kennzeichnung der Datenquelle fehlt oft, daher zusätzlich der Vergleich mit den eigenen früheren Zahlungen. Der Median ist
unempfindlich gegen einzelne Ausreißer davor. Renditen über 15 % kommen bei Dividendentiteln kaum vor, die meist kurz vor
einer Kürzung stehen oder auf einem Datenfehler (falsche Einheit, unbereinigter Split) beruhen.

**Herkunft.** Eigene Setzung; die Werte sind gewählt, nicht ermittelt (siehe 3).

**Schwächen.** Ein Wechsel von jährlicher auf halbjährliche Zahlung ist unkritisch, umgekehrt (von vierteljährlich auf eine
Jahreszahlung) kann eine regelmäßige Zahlung als Sonderdividende herausfallen, bis drei Jahreszahlungen vorliegen. Eine
dauerhaft erhöhte Dividende zählt erst mit, sobald der Median nachgezogen hat. Eine regelmäßige Schlussdividende über dem
Dreifachen der Zwischendividenden gilt als Sonderdividende, solange die Zwischendividenden im Median überwiegen; die naheliegende
Ausnahme hat der Rückblick verworfen (4).

## 3. Rückblick

Die Strategie läuft durch denselben Rückblick wie die Rückflussrendite (Spezifikation 8.1):
`pnpm run backtest --strategie dividendenrendite --name dividende`, zum Vergleich mit der Rückflussrendite zusätzlich
`--vergleich <lauf der Rückflussrendite>`. Ergebnisse stehen im Änderungsprotokoll (`AENDERUNGEN.md`).

## 4. Offene Fragen

- Werte in 2.3: Faktor 2 oder 4, Obergrenze 10 % oder 20 % im Rückblick prüfen.
- Regelmäßige Schlussdividenden. **Vermutung.** Eine Zahlung über dem Dreifachen des Medians ist regelmäßig, wenn in den drei
  Jahren davor schon eine mindestens halb so hohe floss (Schlussdividende neben kleinen Zwischendividenden); sie mitzuzählen,
  ordnet solche Titel richtig ein. **Stand.** Geprüft und verworfen (Änderungsprotokoll vom 30.12.2026): in 3 % der Fenster
  besser. Offen bleibt eine Regel, die nach dem Rhythmus der Zahlungen unterscheidet statt nach ihrer Höhe.
- Toleranz in 2.3: 21 Tage sind gesetzt, nicht ermittelt; 14 und 30 Tage im Rückblick prüfen.
