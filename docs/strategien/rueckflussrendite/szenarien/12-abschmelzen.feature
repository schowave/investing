# language: de
Funktionalität: Abschmelzen und steigende Ausschüttungsquote
  Abschnitte: 4.4, 4.5
  Wie sich Wachstum und Ausschüttungsquote über die fünfzehn Jahre der Rechnung entwickeln.

  Regel: Das Wachstum schmilzt in 15 Jahren linear auf das Dauerwachstum von höchstens 3 % ab

    Szenario: Ein Wachstum an der Obergrenze
      Dann schmilzt ein Wachstum von 8,5 % so ab:
        | Jahr | Wachstum |
        | 1    | 8,5 %    |
        | 2    | 8,13 %   |
        | 8    | 5,93 %   |
        | 15   | 3,37 %   |

    Szenario: Ein Wachstum unter dem Dauerwachstum bleibt
      Dann schmilzt ein Wachstum von 2 % so ab:
        | Jahr | Wachstum |
        | 1    | 2 %      |
        | 15   | 2 %      |

  Regel: Wer wächst und einbehält, schüttet später mehr aus, soweit das Einbehaltene Wachstum gebracht hat

    Szenario: Das Einbehaltene bringt 10 %, die Quote steigt voll auf das Ziel
      Heute 2 / 5 = 40 %. Ziel 1 − (3 % − 2 %) / 10 % = 90 %; Rendite des Einbehaltenen (8 % − 2 %) / 60 % = 10 %.

      Angenommen eine Aktie hat ein Rückflussniveau von 2 je Aktie und ein Wachstum von 8 %
      Und das Gewinnniveau ist 5
      Dann steigt die Ausschüttungsquote bis zum Ende der Abschmelzphase auf etwa 90 %

    Szenario: Das Einbehaltene bringt 5 %, die Hälfte wird angerechnet
      (5 % − 2 %) / 60 % = 5 %, also die Hälfte von 10 %: 40 % + 0,5 · (90 % − 40 %).

      Angenommen eine Aktie hat ein Rückflussniveau von 2 je Aktie und ein Wachstum von 5 %
      Und das Gewinnniveau ist 5
      Dann steigt die Ausschüttungsquote bis zum Ende der Abschmelzphase auf etwa 65 %

    Szenario: Einbehalten ohne Wachstum über die Preissteigerung
      Angenommen eine Aktie hat ein Rückflussniveau von 2 je Aktie und ein Wachstum von 2 %
      Und das Gewinnniveau ist 5
      Dann bleibt die Ausschüttungsquote, wie sie ist

    Szenario: Wer schon mehr als den Gewinn ausschüttet
      Angenommen eine Aktie hat ein Rückflussniveau von 6 je Aktie und ein Wachstum von 5 %
      Und das Gewinnniveau ist 5
      Dann bleibt die Ausschüttungsquote, wie sie ist
