# language: de
Funktionalität: Datengrundlage
  Abschnitte: 3.1
  Aus welchen Jahresabschlüssen die Vorschläge kommen. Die Beispiele gehen von einem ruhigen Unternehmen aus: Sitz in Europa,
  Bericht in Euro, 100 Aktien, Gewinn je Aktie 5,00 im Jahr 2016 und jedes Jahr 0,10 mehr bis 5,90 im Jahr 2025, Dividende
  2,00 je Aktie, keine Rückkäufe, freier Cashflow 4,00 je Aktie, Eigenkapital 25,00 je Aktie, Umsatz jedes Jahr 3 % mehr.
  Ein Szenario ändert nur, was in seiner Tabelle steht.

  Regel: Gerechnet wird aus den letzten zehn Geschäftsjahren, zur Not aus mindestens fünf

    Szenario: Zehn Jahre tragen alle Vorschläge
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Wenn die Vorschläge bestimmt werden
      Dann gibt es Vorschläge für Rückflussniveau und Wachstum
      Und schlägt Faktor 1 10 % Bonus vor

    Szenario: Sechs Jahre reichen, aber ohne den Bonus für stetig steigende Gewinne
      Der Gewinn steigt auch hier jedes Jahr; Stetigkeit belegt erst die volle Reihe.

      Angenommen ein ruhiges Unternehmen mit 6 Geschäftsjahren
      Wenn die Vorschläge bestimmt werden
      Dann gibt es Vorschläge für Rückflussniveau und Wachstum
      Und schlägt Faktor 1 0 % vor
      Und weist ein Hinweis auf die kürzere Reihe hin

    Szenario: Vier Jahre reichen nicht
      Angenommen ein ruhiges Unternehmen mit 4 Geschäftsjahren
      Wenn die Vorschläge bestimmt werden
      Dann gibt es keinen Vorschlag für Rückflussniveau und Wachstum

  Regel: Fehlt der Gewinn eines Jahres, gibt es keinen Vorschlag; fehlende Ausschüttungen zählen als 0

    Szenario: Ein Jahr ohne Gewinn je Aktie
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und in den Geschäftsjahren gilt:
        | Posten          | 2019 |
        | Gewinn je Aktie | –    |
      Wenn die Vorschläge bestimmt werden
      Dann gibt es keinen Vorschlag für Rückflussniveau und Wachstum

    Szenario: Nie gemeldete Dividenden
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und in den Geschäftsjahren gilt:
        | Posten             | 2016 | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 |
        | Dividende je Aktie | –    | –    | –    | –    | –    | –    | –    | –    | –    | –    |
      Wenn die Vorschläge bestimmt werden
      Dann beträgt das Dividendenniveau 0
      Und beträgt das Rückflussniveau 0
