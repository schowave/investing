# language: de
Funktionalität: Wachstumsgrenzen in Euro-Kaufkraft
  Abschnitte: 4.6
  In einer Währung mit höherer Inflation als der Euro werden alle Wachstumsgrenzen verschoben:
  Grenze lokal = (1 + Grenze) · (1 + Abstand) − 1.

  Regel: Alle Grenzen gelten in Euro-Kaufkraft

    Szenario: Türkische Lira mit 17,5 Punkten Inflationsabstand
      Angenommen die Berichtswährung hat einen Inflationsabstand von 17,5 %
      Dann liegen die Wachstumsgrenzen in der Berichtswährung bei:
        | Grenze                    | in Euro-Kaufkraft | lokal    |
        | Obergrenze                | 8,5 %             | 27,49 %  |
        | Untergrenze               | -5 %              | 11,63 %  |
        | Preissteigerung           | 2 %               | 19,85 %  |
        | Obergrenze aus dem Umsatz | 3 %               | 21,03 %  |
        | Dauerwachstum             | 3 %               | 21,03 %  |
        | Schwelle bei 0            | 0 %               | 17,5 %   |

    Szenario: Nominal wachsend, real schrumpfend
      10 % nominal liegen unter dem Abstand von 17,5 %: Der Gewinn schrumpft real, und es gilt die verschobene Untergrenze.

      Angenommen die Berichtswährung hat einen Inflationsabstand von 17,5 %
      Und das Gewinnwachstum ist 10 %
      Und das Umsatzwachstum ist 20 %
      Wenn der Wachstumsvorschlag bestimmt wird
      Dann gilt der Gewinn als schrumpfend
      Und beträgt der Wachstumsvorschlag etwa 11,63 %

    Szenario: Real wachsend in der Lira
      Angenommen die Berichtswährung hat einen Inflationsabstand von 17,5 %
      Und das Gewinnwachstum ist 25 %
      Und das Umsatzwachstum ist 40 %
      Wenn der Wachstumsvorschlag bestimmt wird
      Dann gilt der Gewinn nicht als schrumpfend
      Und beträgt der Wachstumsvorschlag etwa 25 %

    Szenario: Dasselbe Unternehmen in Euro und in Lira
      Mit verschobenen Grenzen ist der Rückfluss des kommenden Jahres in der Lira 5 · 1,175 = 5,875, das Wachstum 27,5 %
      nominal. Ohne Verschiebung bliebe es bei Rückfluss 5 und 8,5 % nominal, und danach würde die volle Inflation abgezogen.

      Angenommen eine Aktie hat einen Rückfluss von 5 % des Kurses, ein Wachstum von 8,5 % in Euro-Kaufkraft und eine Ausfallwahrscheinlichkeit von 2 %
      Dann beträgt die vergleichbare Rendite in Euro etwa 7,4 %
      Und beträgt sie bei einem Inflationsabstand von 17,5 % mit verschobenen Grenzen etwa 7,4 %
      Und beträgt sie bei einem Inflationsabstand von 17,5 % mit nominalen Grenzen etwa -8,6 %
