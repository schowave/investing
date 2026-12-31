# language: de
Funktionalität: Finanzwerte
  Abschnitte: 6.4
  Banken, Versicherer und andere Finanzdienstleister. Grundlage ist das ruhige Unternehmen aus der Datengrundlage, hier als
  Finanzwert: Gewinnniveau 5,90, Dividende 2,00, Gewinn jedes Jahr gestiegen (Faktor 1: 10 % Bonus).

  Regel: Ersatzabzug bis zum Urteil (6.4)

    Szenario: Keine Vorschläge, aber Ersatzabzüge
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das Unternehmen ist ein Finanzwert
      Wenn die Vorschläge bestimmt werden
      Dann gibt es für Faktor 2 keinen Vorschlag
      Und gibt es für Faktor 8 keinen Vorschlag
      Und gibt es für Faktor 9 keinen Vorschlag
      Und zählt für Faktor 2 vorläufig ein Ersatzabzug von 10 %
      Und zählt für Faktor 8 vorläufig ein Ersatzabzug von 5 %
      Und zählt für Faktor 9 vorläufig ein Ersatzabzug von 2,5 %

    Szenario: Der vorläufige Risikowert enthält die Ersatzabzüge, der Ausschluss prüft ohne sie
      Vorläufig −10 % + 10 % + 5 % + 2,5 % = 7,5 %; ohne Ersatzabzüge bleibt der Bonus, und der Risikowert ist mindestens 0.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das Unternehmen ist ein Finanzwert
      Und alle Urteilsfaktoren sind mit 0 % bewertet
      Und der Kurs ist 50
      Wenn die Vorschläge bestimmt werden
      Und die Bewertung gerechnet wird
      Dann beträgt der vorläufige Risikowert 7,5 %
      Und beträgt der Risikowert ohne Ersatzabzüge 0 %
      Und ist die Bewertung der Aktie unvollständig

    Szenario: Ein gesetzter Wert ersetzt den Ersatzabzug
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das Unternehmen ist ein Finanzwert
      Und alle Urteilsfaktoren sind mit 0 % bewertet
      Und von Hand gesetzt sind:
        | Eingabe  | Wert |
        | Faktor 2 | 20 % |
        | Faktor 8 | 0 %  |
        | Faktor 9 | 0 %  |
      Und der Kurs ist 50
      Wenn die Vorschläge bestimmt werden
      Und die Bewertung gerechnet wird
      Dann beträgt der vorläufige Risikowert 10 %
      Und ist die Bewertung der Aktie vollständig

  Regel: Stufen der drei Urteile (6.4)

    Szenario: Die Stufen von Finanzierung, Kapitalrendite und Marge
      Dann hat der Urteilsfaktor "Finanzierung" diese Stufen:
        | Stufe | Abzug      |
        | 1     | ohne Abzug |
        | 2     | 5 %        |
        | 3     | 10 %       |
        | 4     | 20 %       |
        | 5     | 35 %       |
        | 6     | 50 %       |
      Und hat der Urteilsfaktor "Rendite auf eingesetztes Kapital" diese Stufen:
        | Stufe | Abzug      |
        | 1     | Bonus 5 %  |
        | 2     | ohne Abzug |
        | 3     | 5 %        |
        | 4     | 10 %       |
        | 5     | 15 %       |
      Und hat der Urteilsfaktor "EBIT-Marge" diese Stufen:
        | Stufe | Abzug      |
        | 1     | Bonus 5 %  |
        | 2     | ohne Abzug |
        | 3     | 5 %        |
        | 4     | 10 %       |
        | 5     | 15 %       |

    Szenario: Der Einstufer schlägt die drei Faktoren nur bei einem Finanzwert vor
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Dann fragt die Einstufung nach 3 Faktoren
      Und fragt die Einstufung nicht nach dem Faktor "Finanzierung"
      Angenommen das Unternehmen ist ein Finanzwert
      Dann fragt die Einstufung nach 6 Faktoren
      Und fragt die Einstufung nach dem Faktor "Finanzierung"
      Und fragt die Einstufung nach dem Faktor "Rendite auf eingesetztes Kapital"
      Und fragt die Einstufung nach dem Faktor "EBIT-Marge"

    Szenario: Zwischen ausreichendem und dünnem Kapital
      Angenommen Jev hält für den Faktor "Finanzierung" diese Stufen für wahrscheinlich:
        | Stufe | Wahrscheinlichkeit |
        | 2     | 50 %               |
        | 3     | 50 %               |
      Dann schlägt Jev einen Abzug von 7,5 % vor

  Regel: Rückflussdeckel eines Finanzwerts (6.4)

    Szenario: Deckel aus dem Gewinn
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das Unternehmen ist ein Finanzwert
      Wenn die Vorschläge bestimmt werden
      Dann kommt der Rückflussdeckel aus dem Gewinnniveau
      Und beträgt der Rückflussdeckel etwa 5,90
