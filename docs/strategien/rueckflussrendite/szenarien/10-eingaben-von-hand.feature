# language: de
Funktionalität: Eingaben von Hand
  Abschnitte: 3.8, 6.1, 10.3
  Rückflussniveau, Wachstum und jeder Risikofaktor lassen sich von Hand setzen, das Gewinnniveau nicht. Grundlage ist das
  ruhige Unternehmen aus der Datengrundlage: Vorschlag für das Rückflussniveau 2,00, für das Wachstum etwa 1,9 %,
  Gewinnniveau 5,90.

  Regel: Der Wert von Hand geht dem Vorschlag vor

    Szenario: Ein Wachstum von Hand
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und von Hand gesetzt sind:
        | Eingabe  | Wert |
        | Wachstum | 4 %  |
      Wenn die Vorschläge bestimmt werden
      Und die Bewertung gerechnet wird
      Dann gilt für das Wachstum 4 %
      Und gilt das Wachstum als Wert von Hand
      Und gilt für das Rückflussniveau 2

    Szenario: Ein Risikofaktor von Hand ersetzt den Vorschlag
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und von Hand gesetzt sind:
        | Eingabe  | Wert |
        | Faktor 1 | 5 %  |
      Wenn die Vorschläge bestimmt werden
      Und die Bewertung gerechnet wird
      Dann schlägt Faktor 1 10 % Bonus vor
      Und gilt für Faktor 1 5 %

  Regel: Einem Rückflussniveau von Hand folgt das Wachstum nicht, wohl aber die Ausschüttungsquote

    Szenario: Rückflussniveau von Hand
      Die Ausschüttungsquote ist der Wert von Hand geteilt durch das Gewinnniveau: 3,00 / 5,90.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und von Hand gesetzt sind:
        | Eingabe         | Wert |
        | Rückflussniveau | 3    |
      Und der Kurs ist 50
      Wenn die Vorschläge bestimmt werden
      Und die Bewertung gerechnet wird
      Dann gilt für das Rückflussniveau 3
      Und folgt das Wachstum dem Vorschlag

    Szenario: Die Quote eines Rückflussniveaus von Hand
      Mit einem Wachstum von 6 % steigt die Quote später; sie beginnt bei 3,00 / 5,90.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und von Hand gesetzt sind:
        | Eingabe         | Wert |
        | Rückflussniveau | 3    |
        | Wachstum        | 6 %  |
      Und der Kurs ist 50
      Wenn die Vorschläge bestimmt werden
      Und die Bewertung gerechnet wird
      Dann beträgt die Ausschüttungsquote heute etwa 50,8 %

  Regel: Ein leeres Feld übernimmt den Vorschlag, ein gefülltes gilt als Wert von Hand

    Szenario: Nur ein Faktor ist eingetragen
      So rechnen Speichern und die Vorschau beim Tippen auf der Aktienseite.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Wenn die Vorschläge bestimmt werden
      Und im Formular eingetragen wird:
        | Eingabe  | Wert |
        | Wachstum |      |
        | Faktor 2 | 12,5 |
      Dann folgt das Wachstum dem Vorschlag
      Und gilt für Faktor 2 12,5 %

  Regel: Eingaben von Hand bleiben in ihren Grenzen

    Szenario: Das Wachstum darf höchstens 30 % betragen
      Die Grenzen `handwert.wachstum_min` und `handwert.wachstum_max` sind ein Eingabeschutz (10.3), keine Regel der Rechnung.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Wenn die Vorschläge bestimmt werden
      Und im Formular eingetragen wird:
        | Eingabe  | Wert |
        | Wachstum | 31   |
      Dann wird die Eingabe abgelehnt: "Wachstum: erlaubt sind −20 bis 30 %."

    Szenario: Die Grenze selbst ist erlaubt
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Wenn die Vorschläge bestimmt werden
      Und im Formular eingetragen wird:
        | Eingabe  | Wert |
        | Wachstum | 30   |
      Dann gilt für das Wachstum 30 %

    Szenario: In einer Währung mit höherer Inflation verschieben sich die Grenzen
      Die Grenzen gelten in Euro-Kaufkraft und werden wie alle Wachstumsgrenzen um den Inflationsabstand verschoben (4.6).

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und die Berichtswährung hat einen Inflationsabstand von 3 %
      Wenn die Vorschläge bestimmt werden
      Und im Formular eingetragen wird:
        | Eingabe  | Wert |
        | Wachstum | 34   |
      Dann wird die Eingabe abgelehnt: "Wachstum: erlaubt sind −17,6 bis 33,9 %."

    Szenario: Ein Risikofaktor bleibt zwischen größtem Bonus und Höchstabzug
      Faktor 2, Finanzierung, zieht höchstens 50 % ab und kennt keinen Bonus (6.1).

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Wenn die Vorschläge bestimmt werden
      Und im Formular eingetragen wird:
        | Eingabe  | Wert |
        | Faktor 2 | 60   |
      Dann wird die Eingabe abgelehnt: "Finanzierung: erlaubt sind 0 bis 50 %."

    Szenario: Ein Rückflussniveau ist nie negativ
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Wenn die Vorschläge bestimmt werden
      Und im Formular eingetragen wird:
        | Eingabe         | Wert |
        | Rückflussniveau | -1   |
      Dann wird die Eingabe abgelehnt: "Der Rückfluss darf nicht negativ sein."
