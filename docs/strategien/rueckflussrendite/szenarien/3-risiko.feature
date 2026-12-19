# language: de
Funktionalität: Risikowert und Risikoklassen
  Abschnitte: 6.1, 6.5
  Der Risikowert ist die Summe der Abzüge der 15 Risikofaktoren abzüglich ihrer Boni. Er bestimmt die Ausfallwahrscheinlichkeit,
  das Positionslimit und ob eine Aktie überhaupt in Frage kommt.

  Regel: Abzüge und Boni werden addiert, der Risikowert ist mindestens 0

    Szenario: Drei gesetzte Faktoren
      Angenommen diese Risikofaktoren sind bewertet:
        | Faktor              | Abzug |
        | Größe               | 10 %  |
        | Land                | 5 %   |
        | Wettbewerbsvorteile | -10 % |
      Wenn der Risikowert berechnet wird
      Dann beträgt der Risikowert 5 %
      Und die Bewertung ist unvollständig

    Szenario: Boni drücken den Risikowert nicht unter 0
      Angenommen diese Risikofaktoren sind bewertet:
        | Faktor              | Abzug |
        | Wettbewerbsvorteile | -20 % |
        | Management          | -10 % |
        | Währung             | 5 %   |
      Wenn der Risikowert berechnet wird
      Dann beträgt der Risikowert 0 %

    Szenario: Ein Abzug über dem Höchstabzug des Faktors wird abgelehnt
      Angenommen diese Risikofaktoren sind bewertet:
        | Faktor  | Abzug |
        | Währung | 20 %  |
      Wenn der Risikowert berechnet wird
      Dann wird die Bewertung abgelehnt

  Regel: Die Einstufungen aus dem Buch (Kapitel 5.9) ergeben dieselbe Klasse

    Szenario: Wal-Mart ist hervorragend
      Angenommen diese Risikofaktoren sind bewertet:
        | Faktor                        | Abzug |
        | Gewinn- und Umsatzentwicklung | -10 % |
        | Finanzierung                  | 5 %   |
        | Wettbewerbsvorteile           | -5 %  |
        | EBIT-Marge                    | 10 %  |
      Wenn der Risikowert berechnet wird
      Dann beträgt der Risikowert 0 %
      Und die Risikoklasse ist hervorragend

    Szenario: Flughafen Wien ist durchschnittlich
      Die Einzelwerte des Buchs ergeben 35 %; das Buch nennt als Summe 40 %. Die Klasse ist in beiden Fällen dieselbe.

      Angenommen diese Risikofaktoren sind bewertet:
        | Faktor                           | Abzug |
        | Gewinn- und Umsatzentwicklung    | 10 %  |
        | Größe                            | 10 %  |
        | Finanzierung                     | 15 %  |
        | Rendite auf eingesetztes Kapital | 5 %   |
        | Free Cashflow und Ausschüttung   | 5 %   |
        | Wettbewerbsvorteile              | -10 % |
      Wenn der Risikowert berechnet wird
      Dann beträgt der Risikowert 35 %
      Und die Risikoklasse ist durchschnittlich

  Regel: Die Klasse folgt aus dem Risikowert; ab 75 % ist eine Aktie Spekulation

    Szenario: Grenzen der Klassen
      Dann gelten diese Risikoklassen:
        | Risikowert | Klasse           |
        | 0 %        | hervorragend     |
        | 20 %       | hervorragend     |
        | 21 %       | durchschnittlich |
        | 50 %       | durchschnittlich |
        | 51 %       | riskant          |
        | 74 %       | riskant          |
        | 75 %       | Spekulation      |
