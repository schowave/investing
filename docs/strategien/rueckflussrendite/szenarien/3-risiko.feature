# language: de
Funktionalität: Risikowert und Risikoklassen
  Abschnitte: 6.1, 6.5
  Der Risikowert ist die Summe der Abzüge der 12 Risikofaktoren abzüglich ihrer Boni. Er bestimmt die Ausfallwahrscheinlichkeit,
  das Positionslimit und ob eine Aktie überhaupt in Frage kommt.

  Regel: Risikowert aus Abzügen und Boni (6.1)

    Szenario: Drei gesetzte Faktoren
      Angenommen diese Risikofaktoren sind bewertet:
        | Faktor                        | Abzug |
        | Größe                         | 10 %  |
        | Land                          | 5 %   |
        | Gewinn- und Umsatzentwicklung | -10 % |
      Wenn der Risikowert berechnet wird
      Dann beträgt der Risikowert 5 %
      Und die Bewertung ist unvollständig

    Szenario: Boni drücken den Risikowert nicht unter 0
      Angenommen diese Risikofaktoren sind bewertet:
        | Faktor                        | Abzug |
        | Gewinn- und Umsatzentwicklung | -10 % |
        | EBIT-Marge                    | -5 %  |
        | Währung                       | 5 %   |
      Wenn der Risikowert berechnet wird
      Dann beträgt der Risikowert 0 %

    Szenario: Ein Bonus fürs Management wird abgelehnt
      Angenommen diese Risikofaktoren sind bewertet:
        | Faktor     | Abzug |
        | Management | -10 % |
      Wenn der Risikowert berechnet wird
      Dann wird die Bewertung abgelehnt

    Szenario: Ein Abzug über dem Höchstabzug des Faktors wird abgelehnt
      Angenommen diese Risikofaktoren sind bewertet:
        | Faktor  | Abzug |
        | Währung | 20 %  |
      Wenn der Risikowert berechnet wird
      Dann wird die Bewertung abgelehnt

  Regel: Einstufungen aus dem Buch (6.5)

    Szenario: Wal-Mart ist hervorragend
      Das Buch gibt zusätzlich 5 % Bonus für Wettbewerbsvorteile und kommt auf 0 %. Diesen Faktor kennt die Strategie nicht mehr.

      Angenommen diese Risikofaktoren sind bewertet:
        | Faktor                        | Abzug |
        | Gewinn- und Umsatzentwicklung | -10 % |
        | Finanzierung                  | 5 %   |
        | EBIT-Marge                    | 10 %  |
      Wenn der Risikowert berechnet wird
      Dann beträgt der Risikowert 5 %
      Und die Risikoklasse ist hervorragend

    Szenario: Flughafen Wien ist durchschnittlich
      Das Buch zieht 10 % Bonus für Wettbewerbsvorteile ab und nennt als Summe 40 %. Die Klasse ist in beiden Fällen dieselbe.

      Angenommen diese Risikofaktoren sind bewertet:
        | Faktor                           | Abzug |
        | Gewinn- und Umsatzentwicklung    | 10 %  |
        | Größe                            | 10 %  |
        | Finanzierung                     | 15 %  |
        | Rendite auf eingesetztes Kapital | 5 %   |
        | Free Cashflow und Ausschüttung   | 5 %   |
      Wenn der Risikowert berechnet wird
      Dann beträgt der Risikowert 45 %
      Und die Risikoklasse ist durchschnittlich

  Regel: Risikoklassen und Ausschluss (6.5)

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
