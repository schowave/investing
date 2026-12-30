# language: de
Funktionalität: Dividendenrendite der letzten zwölf Monate
  Abschnitte: 2.1
  Wie die Kennzahl entsteht, nach der die Strategie ihre Titel ordnet: regelmäßige Dividenden eines Jahres, gerechnet bis zur
  letzten Zahlung, geteilt durch den letzten Kurs.

  Regel: Welche Zahlungen zählen (2.1)

    Szenario: Vier Quartalsdividenden geteilt durch den Kurs
      Angenommen der Stichtag ist der 15.12.2026
      Und eine Aktie notiert zu 50 EUR
      Und sie hat diese Dividenden gezahlt:
        | Ex-Tag     | Betrag | Währung |
        | 15.03.2026 | 0,50   | EUR     |
        | 15.06.2026 | 0,50   | EUR     |
        | 15.09.2026 | 0,50   | EUR     |
        | 15.12.2026 | 0,50   | EUR     |
      Wenn die Dividendenrendite berechnet wird
      Dann zählen Dividenden von 2 EUR
      Und die Dividendenrendite beträgt 4 %

    Szenario: Eine Zahlung vor mehr als zwölf Monaten zählt nicht mehr
      Angenommen der Stichtag ist der 15.12.2026
      Und eine Aktie notiert zu 50 EUR
      Und sie hat diese Dividenden gezahlt:
        | Ex-Tag     | Betrag | Währung |
        | 15.03.2025 | 1,00   | EUR     |
        | 15.06.2026 | 1,00   | EUR     |
      Wenn die Dividendenrendite berechnet wird
      Dann zählen Dividenden von 1 EUR
      Und die Dividendenrendite beträgt 2 %

  Regel: Der Zeitraum richtet sich nach der letzten Zahlung (2.1)

    Szenario: Ein Jahreszahler kurz vor seinem Ex-Tag
      Der Ex-Tag liegt dieses Jahr sechs Tage später als im Vorjahr. Zwölf Monate bis zum Stichtag enthielten keine Zahlung.

      Angenommen der Stichtag ist der 13.05.2026
      Und eine Aktie notiert zu 60 EUR
      Und sie hat diese Dividenden gezahlt:
        | Ex-Tag     | Betrag | Währung |
        | 08.05.2025 | 3,00   | EUR     |
      Wenn die Dividendenrendite berechnet wird
      Dann zählen Dividenden von 3 EUR
      Und die Dividendenrendite beträgt 5 %

    Szenario: Ein Jahreszahler, dessen Ex-Tag früher liegt als im Vorjahr
      Zwölf Monate bis zum Stichtag enthielten beide Zahlungen.

      Angenommen der Stichtag ist der 10.05.2026
      Und eine Aktie notiert zu 60 EUR
      Und sie hat diese Dividenden gezahlt:
        | Ex-Tag     | Betrag | Währung |
        | 14.05.2025 | 3,00   | EUR     |
        | 08.05.2026 | 3,00   | EUR     |
      Wenn die Dividendenrendite berechnet wird
      Dann zählen Dividenden von 3 EUR
      Und die Dividendenrendite beträgt 5 %

    Szenario: Eine Halbjahreszahlung, die noch aussteht, zählt mit der des Vorjahres
      Angenommen der Stichtag ist der 15.12.2026
      Und eine Aktie notiert zu 50 EUR
      Und sie hat diese Dividenden gezahlt:
        | Ex-Tag     | Betrag | Währung |
        | 15.12.2025 | 1,00   | EUR     |
        | 15.06.2026 | 1,00   | EUR     |
      Wenn die Dividendenrendite berechnet wird
      Dann zählen Dividenden von 2 EUR
      Und die Dividendenrendite beträgt 4 %

    Szenario: Bleibt die Zahlung länger als die Toleranz aus, zahlt der Titel nicht mehr
      Angenommen der Stichtag ist der 15.12.2026
      Und eine Aktie notiert zu 50 EUR
      Und sie hat diese Dividenden gezahlt:
        | Ex-Tag     | Betrag | Währung |
        | 15.11.2025 | 1,00   | EUR     |
      Wenn die Dividendenrendite berechnet wird
      Dann beträgt die Dividendenrendite 0 %

    Szenario: Pence werden in Pfund umgerechnet
      Angenommen der Stichtag ist der 15.12.2026
      Und eine Aktie notiert zu 20 GBP
      Und sie hat diese Dividenden gezahlt:
        | Ex-Tag     | Betrag | Währung |
        | 01.04.2026 | 40     | GBX     |
        | 01.10.2026 | 40     | GBX     |
      Wenn die Dividendenrendite berechnet wird
      Dann zählen Dividenden von 0,8 GBP
      Und die Dividendenrendite beträgt 4 %

    Szenario: Nennt die Datenquelle keine Währung, gilt die Kurswährung
      Angenommen der Stichtag ist der 15.12.2026
      Und eine Aktie notiert zu 40 THB
      Und sie hat diese Dividenden gezahlt:
        | Ex-Tag     | Betrag | Währung |
        | 01.05.2026 | 1,20   | THB     |
        | 01.11.2026 | 0,80   |         |
      Wenn die Dividendenrendite berechnet wird
      Dann beträgt die Dividendenrendite 5 %

    Szenario: Zahlungen in einer anderen Währung zählen nicht
      Angenommen der Stichtag ist der 15.12.2026
      Und eine Aktie notiert zu 40 EUR
      Und sie hat diese Dividenden gezahlt:
        | Ex-Tag     | Betrag | Währung |
        | 01.05.2026 | 1,20   | EUR     |
        | 01.06.2026 | 0,50   | USD     |
      Wenn die Dividendenrendite berechnet wird
      Dann beträgt die Dividendenrendite 3 %

  Regel: Keine Rendite ohne Kurs oder Zahlung (2.1)

    Szenario: Nur Zahlungen in einer anderen Währung
      Angenommen der Stichtag ist der 15.12.2026
      Und eine Aktie notiert zu 40 EUR
      Und sie hat diese Dividenden gezahlt:
        | Ex-Tag     | Betrag | Währung |
        | 01.06.2026 | 0,50   | USD     |
      Wenn die Dividendenrendite berechnet wird
      Dann gibt es keine Dividendenrendite

    Szenario: Früher in der Kurswährung gezahlt, heute nur noch in einer anderen
      Angenommen der Stichtag ist der 15.12.2026
      Und eine Aktie notiert zu 40 EUR
      Und sie hat diese Dividenden gezahlt:
        | Ex-Tag     | Betrag | Währung |
        | 01.06.2019 | 1,00   | EUR     |
        | 01.06.2026 | 0,30   | USD     |
        | 01.09.2026 | 0,30   | USD     |
      Wenn die Dividendenrendite berechnet wird
      Dann gibt es keine Dividendenrendite

    Szenario: Kein Kurs
      Angenommen der Stichtag ist der 15.12.2026
      Und für eine Aktie in EUR liegt kein Kurs vor
      Und sie hat diese Dividenden gezahlt:
        | Ex-Tag     | Betrag | Währung |
        | 01.06.2026 | 0,50   | EUR     |
      Wenn die Dividendenrendite berechnet wird
      Dann gibt es keine Dividendenrendite

    Szenario: Ein Titel ohne jede Zahlung hat die Dividendenrendite null
      Angenommen der Stichtag ist der 15.12.2026
      Und eine Aktie notiert zu 40 EUR
      Und sie hat nie eine Dividende gezahlt
      Wenn die Dividendenrendite berechnet wird
      Dann beträgt die Dividendenrendite 0 %
