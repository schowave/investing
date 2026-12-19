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
