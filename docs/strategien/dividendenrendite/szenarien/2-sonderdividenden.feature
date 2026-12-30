# language: de
Funktionalität: Sonderdividenden und Obergrenze
  Abschnitte: 2.3
  Eine einmalige Ausschüttung wiederholt sich nicht. Zählte sie mit, stünde der Titel ein Jahr lang an der Spitze, und das
  Portfolio kaufte eine Rendite, die es nie bekommt.

  Regel: Gekennzeichnete Sonderzahlungen (2.3)

    Szenario: Eine als „Special“ gekennzeichnete Zahlung
      Angenommen der Stichtag ist der 15.12.2026
      Und eine Aktie notiert zu 50 USD
      Und sie hat diese Dividenden gezahlt:
        | Ex-Tag     | Betrag | Währung | Art       |
        | 15.06.2026 | 1,00   | USD     | Quarterly |
        | 15.09.2026 | 1,00   | USD     | Quarterly |
        | 01.10.2026 | 1,00   | USD     | Special   |
      Wenn die Dividendenrendite berechnet wird
      Dann zählen Dividenden von 2 USD
      Und die Dividendenrendite beträgt 4 %

  Regel: Ungewöhnlich hohe Zahlungen (2.3)

    Szenario: Eine einmalige hohe Zahlung neben den Quartalsdividenden
      Angenommen der Stichtag ist der 15.12.2026
      Und eine Aktie notiert zu 100 USD
      Und sie hat seit dem 15.03.2024 jedes Quartal 0,50 USD gezahlt
      Und sie hat am 01.11.2026 einmalig 12 USD gezahlt
      Wenn die Dividendenrendite berechnet wird
      Dann zählen Dividenden von 2 USD
      Und die Dividendenrendite beträgt 2 %

    Szenario: Eine Erhöhung bis zum Dreifachen zählt
      Angenommen der Stichtag ist der 15.12.2026
      Und eine Aktie notiert zu 100 EUR
      Und sie hat seit dem 15.03.2024 jedes Quartal 0,50 EUR gezahlt
      Und sie hat am 01.11.2026 einmalig 1,50 EUR gezahlt
      Wenn die Dividendenrendite berechnet wird
      Dann zählen Dividenden von 3,5 EUR
      Und die Dividendenrendite beträgt 3,5 %

    Szenario: Mit weniger als drei Zahlungen davor zählt jede Zahlung
      Angenommen der Stichtag ist der 15.12.2026
      Und eine Aktie notiert zu 100 EUR
      Und sie hat diese Dividenden gezahlt:
        | Ex-Tag     | Betrag | Währung |
        | 01.06.2024 | 1,00   | EUR     |
        | 01.06.2025 | 1,00   | EUR     |
        | 01.06.2026 | 5,00   | EUR     |
      Wenn die Dividendenrendite berechnet wird
      Dann zählen Dividenden von 5 EUR
      Und die Dividendenrendite beträgt 5 %

  Regel: Zweifelhaft hohe Dividendenrendite (2.3)

    Szenario: Eine Rendite von 20 % deutet auf einen Sonderfall oder Datenfehler
      Angenommen der Stichtag ist der 15.12.2026
      Und eine Aktie notiert zu 10 EUR
      Und sie hat diese Dividenden gezahlt:
        | Ex-Tag     | Betrag | Währung |
        | 01.06.2026 | 2,00   | EUR     |
      Wenn die Dividendenrendite berechnet wird
      Dann gibt es keine Dividendenrendite
      Und die Rendite gilt als zweifelhaft

    Szenario: Genau 15 % gilt noch
      Angenommen der Stichtag ist der 15.12.2026
      Und eine Aktie notiert zu 10 EUR
      Und sie hat diese Dividenden gezahlt:
        | Ex-Tag     | Betrag | Währung |
        | 01.06.2026 | 1,50   | EUR     |
      Wenn die Dividendenrendite berechnet wird
      Dann beträgt die Dividendenrendite 15 %

    Szenario: Genau 15 % aus drei Zahlungen gilt ebenfalls noch
      Drei Zahlungen zu 0,05 ergeben in der Rechnung des Computers eine Spur mehr als 0,15.

      Angenommen der Stichtag ist der 15.12.2026
      Und eine Aktie notiert zu 1 EUR
      Und sie hat diese Dividenden gezahlt:
        | Ex-Tag     | Betrag | Währung |
        | 01.02.2026 | 0,05   | EUR     |
        | 01.05.2026 | 0,05   | EUR     |
        | 01.08.2026 | 0,05   | EUR     |
      Wenn die Dividendenrendite berechnet wird
      Dann beträgt die Dividendenrendite 15 %

  Regel: Herleitung je Zahlung auf der Aktienseite (2.3)

    Szenario: Herleitung nennt jede Zahlung mit Grund
      Angenommen der Stichtag ist der 15.12.2026
      Und eine Aktie notiert zu 100 USD
      Und sie hat seit dem 15.03.2024 jedes Quartal 0,50 USD gezahlt
      Und sie hat diese Dividenden gezahlt:
        | Ex-Tag     | Betrag | Währung | Art     |
        | 01.07.2026 | 1,00   | USD     | Special |
        | 01.10.2026 | 40     | GBX     |         |
      Und sie hat am 01.11.2026 einmalig 12 USD gezahlt
      Wenn die Herleitung für die Aktienseite erstellt wird
      Dann zeigt sie diese Zahlungen:
        | Ex-Tag     | Betrag | Währung | Zählt | Grund                                                        |
        | 15.12.2026 | 0,5    | USD     | ja    |                                                              |
        | 01.11.2026 | 12     | USD     | nein  | mehr als das 3-Fache des Medians der 3 Jahre davor (0,5 USD) |
        | 01.10.2026 | 0,4    | GBP     | nein  | in GBP, der Kurs in USD                                      |
        | 15.09.2026 | 0,5    | USD     | ja    |                                                              |
        | 01.07.2026 | 1      | USD     | nein  | Sonderzahlung laut Datenquelle („Special“)                   |
        | 15.06.2026 | 0,5    | USD     | ja    |                                                              |
        | 15.03.2026 | 0,5    | USD     | ja    |                                                              |
      Und der Befund nennt eine Dividendenrendite von 2,0 % und 3 Zahlungen, die nicht zählen
      Und eine Dividendenrendite von 4 % erreicht sie bei einem Kurs von 50 USD

    Szenario: Der Befund nennt die eine Zahlung, die nicht zählt
      Angenommen der Stichtag ist der 15.12.2026
      Und eine Aktie notiert zu 50 USD
      Und sie hat diese Dividenden gezahlt:
        | Ex-Tag     | Betrag | Währung | Art       |
        | 15.06.2026 | 1,00   | USD     | Quarterly |
        | 01.10.2026 | 1,00   | USD     | Special   |
      Wenn die Herleitung für die Aktienseite erstellt wird
      Dann nennt der Befund eine Dividendenrendite von 2,0 % und eine Zahlung, die nicht zählt
