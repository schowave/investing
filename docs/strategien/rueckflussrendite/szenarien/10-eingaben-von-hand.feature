# language: de
Funktionalität: Eingaben von Hand
  Abschnitte: 3.8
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
