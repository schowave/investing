# language: de
Funktionalität: Netto-Rückkäufe, Rückflussdeckel und Rückflussniveau
  Abschnitte: 3.5, 3.6, 3.7
  Wie viel das Unternehmen den Eigentümern zurückgibt und wie viel davon das Geschäft dauerhaft trägt. Grundlage ist das
  ruhige Unternehmen aus der Datengrundlage: 100 Aktien, Dividende 2,00 je Aktie, keine Rückkäufe, freier Cashflow 4,00 je
  Aktie, keine Schulden. Beträge in den Tabellen gelten für das ganze Unternehmen.

  Regel: Netto-Rückkäufe sind Rückkäufe minus neue Aktien minus Vergütung in Aktien, im Schnitt der letzten fünf Jahre, mindestens 0

    Szenario: Rückkäufe, von denen ein Teil die Verwässerung ausgleicht
      Je Jahr (300 − 50 − 50) / 100 Aktien = 2,00 je Aktie.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und in den Geschäftsjahren gilt:
        | Posten               | 2021 | 2022 | 2023 | 2024 | 2025 |
        | Rückkäufe            | 300  | 300  | 300  | 300  | 300  |
        | Ausgabe neuer Aktien | 50   | 50   | 50   | 50   | 50   |
        | Vergütung in Aktien  | 50   | 50   | 50   | 50   | 50   |
      Wenn die Vorschläge bestimmt werden
      Dann betragen die Netto-Rückkäufe etwa 2,00

    Szenario: Verwässerung ohne Rückkäufe zählt nicht negativ
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und in den Geschäftsjahren gilt:
        | Posten               | 2021 | 2022 | 2023 | 2024 | 2025 |
        | Ausgabe neuer Aktien | 100  | 100  | 100  | 100  | 100  |
      Wenn die Vorschläge bestimmt werden
      Dann betragen die Netto-Rückkäufe etwa 0
      Und beträgt das Rückflussniveau etwa 2,00

    Szenario: Ein großes Programm vor mehr als fünf Jahren zählt nicht
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und in den Geschäftsjahren gilt:
        | Posten    | 2016 |
        | Rückkäufe | 5000 |
      Wenn die Vorschläge bestimmt werden
      Dann betragen die Netto-Rückkäufe etwa 0

  Regel: Der Rückflussdeckel ist der Cashflow je Aktie minus Vergütung in Aktien minus Tilgung hoher Schulden

    Szenario: Ohne Vergütung und Schulden ist der Deckel der freie Cashflow
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Wenn die Vorschläge bestimmt werden
      Dann beträgt der Rückflussdeckel etwa 4,00

    Szenario: Die Vergütung in Aktien mindert den Deckel
      Die Rückkäufe gleichen die Vergütung genau aus; Netto-Rückkäufe 0.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und in den Geschäftsjahren gilt:
        | Posten              | 2021 | 2022 | 2023 | 2024 | 2025 |
        | Vergütung in Aktien | 100  | 100  | 100  | 100  | 100  |
        | Rückkäufe           | 100  | 100  | 100  | 100  | 100  |
      Wenn die Vorschläge bestimmt werden
      Dann beträgt der Rückflussdeckel etwa 3,00
      Und betragen die Netto-Rückkäufe etwa 0

    Szenario: Ein grob überhöhter Wert für die Vergütung ist ein Datenfehler und zählt nicht
      Das Tausendfache im Jahr 2025 liegt über dem Hundertfachen des Medians und fällt weg; es bleiben die vier Jahre mit 1,00
      je Aktie. Bei den Netto-Rückkäufen zählt 2025 mit 0 Vergütung: (0 + 0 + 0 + 0 + 1,00) / 5 = 0,20.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und in den Geschäftsjahren gilt:
        | Posten              | 2021 | 2022 | 2023 | 2024 | 2025   |
        | Vergütung in Aktien | 100  | 100  | 100  | 100  | 100000 |
        | Rückkäufe           | 100  | 100  | 100  | 100  | 100    |
      Wenn die Vorschläge bestimmt werden
      Dann beträgt der Rückflussdeckel etwa 3,00
      Und betragen die Netto-Rückkäufe etwa 0,20

    Szenario: Schulden über dem Dreifachen des EBITDA werden über zehn Jahre getilgt
      Überhang 5 000 − 3 · 1 000 = 2 000, über zehn Jahre 200 im Jahr, je Aktie 2,00.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und in den Geschäftsjahren gilt:
        | Posten        | 2025 |
        | Nettoschulden | 5000 |
        | EBITDA        | 1000 |
      Wenn die Vorschläge bestimmt werden
      Dann beträgt der Rückflussdeckel etwa 2,00

    Szenario: Ein Zykliker rechnet mit dem Median der ganzen Reihe
      Ein Verlustjahr mit negativem EBIT gibt Faktor 1 einen Abzug. Fünf Jahre im Hoch (Schnitt 7,00 je Aktie) tragen den
      Rückfluss dann nicht; es gilt der niedrigere Median der zehn Jahre, (2,50 + 5,00) / 2 = 3,75.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und in den Geschäftsjahren gilt:
        | Posten          | 2016 | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 |
        | Gewinn je Aktie | 5,00 | -1   | 5,20 | 5,30 | 5,40 | 5,50 | 5,60 | 5,70 | 5,80 | 5,90 |
        | EBIT            | 750  | -100 | 796  | 820  | 844  | 869  | 896  | 922  | 950  | 979  |
        | Freier Cashflow | 100  | 50   | 150  | 200  | 250  | 500  | 600  | 700  | 800  | 900  |
      Wenn die Vorschläge bestimmt werden
      Dann schlägt Faktor 1 25 % vor
      Und gilt für den Cashflow der Median der ganzen Reihe
      Und beträgt der Rückflussdeckel etwa 3,75

    Szenario: Ein Immobilienwert rechnet mit dem operativen Cashflow
      Er kauft Objekte aus dem laufenden Geld; sein freier Cashflow bleibt dauerhaft negativ.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das Unternehmen ist ein Immobilienwert
      Und in den Geschäftsjahren gilt:
        | Posten          | 2021 | 2022 | 2023 | 2024 | 2025 |
        | Freier Cashflow | -100 | -100 | -100 | -100 | -100 |
      Wenn die Vorschläge bestimmt werden
      Dann kommt der Rückflussdeckel aus dem operativen Cashflow
      Und beträgt der Rückflussdeckel etwa 6,00

  Regel: Das Rückflussniveau ist Dividendenniveau plus Netto-Rückkäufe, höchstens der Deckel

    Szenario: Der Deckel greift nicht
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Wenn die Vorschläge bestimmt werden
      Dann beträgt das Rückflussniveau etwa 2,00

    Szenario: Eine Dividende über dem freien Cashflow wird gedeckelt
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und in den Geschäftsjahren gilt:
        | Posten             | 2016 | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 |
        | Dividende je Aktie | 5    | 5    | 5    | 5    | 5    | 5    | 5    | 5    | 5    | 5    |
      Wenn die Vorschläge bestimmt werden
      Dann beträgt das Rückflussniveau etwa 4,00

    Szenario: Rückkäufe, die der Cashflow nicht trägt, zählen nur bis zum Deckel
      Dividende 2,00 plus Netto-Rückkäufe 2,00 ergeben 4,00; der Deckel liegt nach Abzug der Vergütung bei 3,50.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und in den Geschäftsjahren gilt:
        | Posten               | 2021 | 2022 | 2023 | 2024 | 2025 |
        | Rückkäufe            | 300  | 300  | 300  | 300  | 300  |
        | Ausgabe neuer Aktien | 50   | 50   | 50   | 50   | 50   |
        | Vergütung in Aktien  | 50   | 50   | 50   | 50   | 50   |
      Wenn die Vorschläge bestimmt werden
      Dann beträgt der Rückflussdeckel etwa 3,50
      Und beträgt das Rückflussniveau etwa 3,50

    Szenario: Ohne freien Cashflow ist das Rückflussniveau 0
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und in den Geschäftsjahren gilt:
        | Posten          | 2016 | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 |
        | Freier Cashflow | -100 | -100 | -100 | -100 | -100 | -100 | -100 | -100 | -100 | -100 |
      Wenn die Vorschläge bestimmt werden
      Dann beträgt der Rückflussdeckel etwa 0
      Und beträgt das Rückflussniveau 0
