# language: de
Funktionalität: Dividendenrendite im Rückblick
  Abschnitte: 2.2, 3
  Der Rückblick bewertet jeden Titel zum Stichtag mit derselben Kennzahl wie die Rangliste, aus dem Schlusskurs und den bis
  dahin gezahlten Dividenden. Kandidat ist nur, wer zum Stichtag eine Dividendenrendite über null hat.

  Regel: Zum Stichtag zählt dieselbe Kennzahl wie in der Rangliste

    Szenario: Vier Quartalsdividenden zum Stichtag
      Angenommen der Stichtag ist der 15.12.2026
      Und eine Aktie notiert zu 50 EUR
      Und sie hat seit dem 15.03.2026 jedes Quartal 0,50 EUR gezahlt
      Wenn der Rückblick die Aktie bewertet
      Dann beträgt die Kennzahl im Rückblick 4 %

  Regel: Ohne Dividende kein Kandidat

    Szenario: Eine Aktie ohne Dividende fällt heraus
      Sonst verdrängte im Rückblick eine Zweitnotiz ohne Dividende die zahlende Notiz desselben Unternehmens.

      Angenommen der Stichtag ist der 15.12.2026
      Und eine Aktie notiert zu 50 EUR
      Und sie hat nie eine Dividende gezahlt
      Wenn der Rückblick die Aktie bewertet
      Dann fällt die Aktie im Rückblick heraus

    Szenario: Nie geladene Dividenden heißen nicht „zahlt keine“
      Angenommen der Stichtag ist der 15.12.2026
      Und eine Aktie notiert zu 50 EUR
      Und ihre Dividenden wurden nie geladen
      Wenn der Rückblick die Aktie bewertet
      Dann fällt die Aktie im Rückblick heraus
