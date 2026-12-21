# Standards für das Review

Ermessensfragen, die keine automatische Prüfung ersetzt. Was sich mechanisch prüfen lässt, gehört in Biome, Tests oder
`mise run check`, nicht hierher.

## Altdaten

Eine neue Spalte oder ein neues Feld ist für vorhandene Zeilen leer. Prüfe für jede solche Änderung:

- Wie verhält sich der Code mit den **Altdaten**, also mit Zeilen, die das Feld nie bekommen haben? Gibt es eine Nachpflege
  (Backfill aus gespeicherten Rohdaten, Lauf, Migration) oder einen Ersatzweg?
- Deckt ein Test genau diesen Fall ab, mit dem Feld leer, nicht nur mit sauber befüllten Fixtures?

Anlass: Die ISIN an `stocks` war für fast alle Aktien leer; die erste Übernahme aus der comdirect hätte gehaltene Titel als
weggefallen gelöscht, und die Notlösung dafür zählte sie doppelt.

## Daten von außen

Anbieterdaten (EODHD, Banken) sind oft formal gültig und inhaltlich falsch: Werte je Hinterlegungsschein statt je Aktie,
Dividenden nach Zahlungsjahr, Tilgungen als Rückkäufe. zod prüft die Form; prüfe im Review, ob eine neue Herleitung einen
solchen Fehler stillschweigend weiterrechnet oder ihn erkennt und benennt.

## Texte der Oberfläche

`mise run ui:audit` prüft Länge, Zahlenformat und Bedienbarkeit. Prüfe im Review, was er nicht sieht:

- Steht im sichtbaren Text nur, was Überschrift, Spalte oder Knopf nicht schon sagen? Erklärungen gehören hinter das „?“
  der Karte (`help.tsx`), Lesetexte (Dokumente, Szenarien, Was ist neu) tragen `data-lesetext`.
- Ist jeder gekürzte Satz noch ein ganzer Satz oder ein klares Stichwort? Abgehackte Reste („Leer.“) und Satzzeichen, die
  nach dem Kürzen nicht mehr passen, zählen als Fehler.
- Nennt ein Hinweis die Handlung und führt ein Link dorthin?

Anlass: Beim Kürzen aller Seiten rutschten „Leer.“ als Befund und „(je Titel einer) mehr erfragen“ ohne Satzzeichen durch.
