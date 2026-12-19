# language: de
Funktionalität: Innere Rendite
  Abschnitte: 5.1, 5.3, 6.5
  Die innere Rendite ist der Zinssatz, bei dem der Barwert aller erwarteten Rückflüsse dem Kurs entspricht. Nach ihr ordnet
  die Strategie die Kandidaten. In diesen Beispielen wächst der Rückfluss nicht schneller als das Dauerwachstum von 3 %, und
  die Ausschüttungsquote bleibt fest; dann gilt r = R0 · (1 − p) / P + (1 + g) · (1 − p) − 1.

  Regel: Die Rechnung trifft das Beispiel der Folien
    Imperial Brands auf Folie 7: Dividende 1,59 und Rückkäufe 1,50 GBP je Aktie, Wachstum 2,3 %, Ausfallwahrscheinlichkeit
    1,8 % (das entspricht einem Risikowert von 26 %). Die Folie nennt 10,6 % bei 30 GBP und 12,7 % bei 25 GBP.

    Szenario: Imperial Brands zu 30 GBP
      Angenommen eine Aktie hat ein Rückflussniveau von 3,09 je Aktie, ein Wachstum von 2,3 % und einen Risikowert von 26 %
      Und der Kurs ist 30
      Wenn die innere Rendite berechnet wird
      Dann beträgt die innere Rendite etwa 10,6 %

    Szenario: Imperial Brands zu 25 GBP
      Die Rechnung ergibt 12,6 %, einen Zehntelpunkt unter der Folie.

      Angenommen eine Aktie hat ein Rückflussniveau von 3,09 je Aktie, ein Wachstum von 2,3 % und einen Risikowert von 26 %
      Und der Kurs ist 25
      Wenn die innere Rendite berechnet wird
      Dann beträgt die innere Rendite etwa 12,6 %

  Regel: Je niedriger der Kurs, desto höher die innere Rendite

    Szenario: Rückfluss von 5 bei einem Kurs von 100
      Angenommen eine Aktie hat ein Rückflussniveau von 5 je Aktie, ein Wachstum von 2 % und einen Risikowert von 0 %
      Und der Kurs ist 100
      Wenn die innere Rendite berechnet wird
      Dann beträgt die innere Rendite etwa 6,5 %

    Szenario: Derselbe Rückfluss bei einem Kurs von 80
      Angenommen eine Aktie hat ein Rückflussniveau von 5 je Aktie, ein Wachstum von 2 % und einen Risikowert von 0 %
      Und der Kurs ist 80
      Wenn die innere Rendite berechnet wird
      Dann beträgt die innere Rendite etwa 7,7 %

    Szenario: Ohne Rückfluss gibt es keine innere Rendite
      Angenommen eine Aktie hat ein Rückflussniveau von 0 je Aktie, ein Wachstum von 2 % und einen Risikowert von 0 %
      Und der Kurs ist 100
      Wenn die innere Rendite berechnet wird
      Dann gibt es keine innere Rendite

  Regel: Ein riskanter Titel muss mehr abwerfen

    Szenario: Die Ausfallwahrscheinlichkeit wächst mit dem Risikowert
      Dann gelten diese Ausfallwahrscheinlichkeiten pro Jahr:
        | Risikowert | Ausfallwahrscheinlichkeit |
        | 0 %        | 0,5 %                     |
        | 26 %       | 1,8 %                     |
        | 50 %       | 3 %                       |

    Szenario: Derselbe Rückfluss bei einem Risikowert von 50 %
      Angenommen eine Aktie hat ein Rückflussniveau von 5 je Aktie, ein Wachstum von 2 % und einen Risikowert von 50 %
      Und der Kurs ist 100
      Wenn die innere Rendite berechnet wird
      Dann beträgt die innere Rendite etwa 3,8 %

  Regel: Renditen in Währungen mit höherer Inflation werden vergleichbar gemacht

    Szenario: Eine Währung mit 4,3 % mehr Inflation als der Euro
      Angenommen eine Aktie hat in ihrer Berichtswährung eine innere Rendite von 10 %
      Und die Berichtswährung hat einen Inflationsabstand von 4,3 % zum Euro
      Wenn die Rendite vergleichbar gemacht wird
      Dann beträgt die vergleichbare Rendite etwa 5,5 %

    Szenario: Ohne Inflationsabstand bleibt die Rendite gleich
      Angenommen eine Aktie hat in ihrer Berichtswährung eine innere Rendite von 10 %
      Und die Berichtswährung hat einen Inflationsabstand von 0 % zum Euro
      Wenn die Rendite vergleichbar gemacht wird
      Dann beträgt die vergleichbare Rendite etwa 10 %
