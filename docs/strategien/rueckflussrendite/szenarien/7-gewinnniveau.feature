# language: de
Funktionalität: Wachstum und Gewinnniveau
  Abschnitte: 3.2, 3.3
  Wie schnell der Gewinn je Aktie gewachsen ist und welchen Gewinn die Strategie als nachhaltig ansieht. Grundlage ist der
  Gewinn je Aktie jedes Geschäftsjahrs, ältestes zuerst; die Beispiele stammen aus dem Buch (Kapitel 5.2).

  Regel: Das Wachstum vergleicht den Durchschnitt der ersten mit dem der letzten Hälfte der Reihe
    Bei zehn Jahren: (Ø der letzten 5 / Ø der ersten 5) hoch 1/5, minus 1.

    Szenario: BASF, Gewinn je Aktie 2002 bis 2011
      Angenommen der Gewinn je Aktie der Geschäftsjahre ist:
        | 2002 | 2003 | 2004 | 2005 | 2006 | 2007 | 2008 | 2009 | 2010 | 2011 |
        | 1,30 | 0,81 | 1,83 | 2,87 | 3,19 | 4,16 | 3,13 | 1,54 | 4,96 | 6,74 |
      Wenn das Gewinnniveau bestimmt wird
      Dann beträgt das Wachstum etwa 15,5 %

    Szenario: Ohne positiven Durchschnitt gibt es kein Wachstum und kein Gewinnniveau
      Angenommen der Gewinn je Aktie der Geschäftsjahre ist:
        | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
        | -1   | -1   | -1   | -1   | -1   | 1    | 1    | 1    | 1    | 1    |
      Wenn das Gewinnniveau bestimmt wird
      Dann gibt es kein Wachstum
      Und es gibt kein Gewinnniveau

  Regel: Sonst gilt der niedrigste Wert aus Hochrechnung, Kontrolle über fünf Jahre und höchstem Gewinn der letzten drei Jahre
    Hochrechnung: Ø der ganzen Reihe · (1 + Wachstum · 5); Kontrolle: Ø der letzten 5 Jahre · (1 + Wachstum · 2). Das Buch
    rundet das Wachstum vor der Hochrechnung auf 15,5 %; „etwa“ heißt hier auf 0,01 genau.

    Szenario: BASF, ein schwankender Gewinn
      Angenommen der Gewinn je Aktie der Geschäftsjahre ist:
        | 2002 | 2003 | 2004 | 2005 | 2006 | 2007 | 2008 | 2009 | 2010 | 2011 |
        | 1,30 | 0,81 | 1,83 | 2,87 | 3,19 | 4,16 | 3,13 | 1,54 | 4,96 | 6,74 |
      Wenn das Gewinnniveau bestimmt wird
      Dann ergibt die Hochrechnung aus der ganzen Reihe etwa 5,42
      Und ergibt die Kontrolle über fünf Jahre etwa 5,38
      Und ist der höchste Gewinn der letzten drei Jahre 6,74
      Und das Gewinnniveau beträgt etwa 5,38

  Regel: Ist der Gewinn jedes Jahr gestiegen, gilt der letzte

    Szenario: Wal-Mart, ein stetig steigender Gewinn
      Die Hochrechnung ergäbe etwa 4,6; sie wird nicht gebraucht.

      Angenommen der Gewinn je Aktie der Geschäftsjahre ist:
        | 2002 | 2003 | 2004 | 2005 | 2006 | 2007 | 2008 | 2009 | 2010 | 2011 |
        | 1,79 | 2,08 | 2,46 | 2,72 | 2,92 | 3,15 | 3,35 | 3,73 | 4,18 | 4,54 |
      Wenn das Gewinnniveau bestimmt wird
      Dann ist der Gewinn jedes Jahr gestiegen
      Und das Gewinnniveau beträgt 4,54
