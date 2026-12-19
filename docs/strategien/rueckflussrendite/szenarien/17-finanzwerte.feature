# language: de
Funktionalität: Finanzwerte
  Abschnitte: 6.4
  Banken, Versicherer und andere Finanzdienstleister. Grundlage ist das ruhige Unternehmen aus der Datengrundlage, hier als
  Finanzwert: Gewinnniveau 5,90, Dividende 2,00, Gewinn jedes Jahr gestiegen (Faktor 1: 10 % Bonus).

  Regel: Finanzierung, Kapitalrendite und EBIT-Marge sind ein Urteil; bis dahin zählt ein Ersatzabzug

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

  Regel: Der Rückflussdeckel eines Finanzwerts ist das Gewinnniveau

    Szenario: Deckel aus dem Gewinn
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das Unternehmen ist ein Finanzwert
      Wenn die Vorschläge bestimmt werden
      Dann kommt der Rückflussdeckel aus dem Gewinnniveau
      Und beträgt der Rückflussdeckel etwa 5,90
