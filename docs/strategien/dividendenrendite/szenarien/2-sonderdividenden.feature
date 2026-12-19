# language: de
Funktionalität: Sonderdividenden und Obergrenze
  Abschnitte: 2.3
  Eine einmalige Ausschüttung wiederholt sich nicht. Zählte sie mit, stünde der Titel ein Jahr lang an der Spitze, und das
  Portfolio kaufte eine Rendite, die es nie bekommt.

  Regel: Was die Datenquelle als Sonderzahlung führt, zählt nicht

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

  Regel: Eine Zahlung über dem Dreifachen des Medians der drei Jahre davor zählt nicht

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
        | 01.06.2025 | 1,00   | EUR     |
        | 01.12.2025 | 1,00   | EUR     |
        | 01.06.2026 | 5,00   | EUR     |
      Wenn die Dividendenrendite berechnet wird
      Dann zählen Dividenden von 5 EUR
      Und die Dividendenrendite beträgt 5 %

  Regel: Über 15 % gilt die Dividendenrendite als zweifelhaft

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
