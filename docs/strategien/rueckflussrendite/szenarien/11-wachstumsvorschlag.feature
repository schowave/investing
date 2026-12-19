# language: de
Funktionalität: Wachstumsvorschlag
  Abschnitte: 4.1, 4.2, 4.3
  Welches Wachstum der Rückflüsse die Strategie vorschlägt. Gemessen werden Gewinn- und Umsatzwachstum über die Reihe (3.2),
  je das niedrigere aus dem Wert je Aktie und dem des ganzen Unternehmens; die Grenze aus Einbehaltung ist
  Einbehaltungsquote mal Eigenkapitalrendite plus 2 % Preissteigerung.

  Regel: Wächst der Gewinn, gilt das niedrigste aus Gewinnwachstum, Umsatzwachstum, 8,5 % und der Grenze aus Einbehaltung

    Szenario: Der Umsatz begrenzt
      Grenze aus Einbehaltung: (1 − 2 / 5) · 5 / 25 + 2 % = 14 %.

      Angenommen das Gewinnwachstum ist 12 %
      Und das Umsatzwachstum ist 6 %
      Und das Ausschüttungsniveau ist 2, das Gewinnniveau 5 und das Eigenkapital 25 je Aktie
      Wenn der Wachstumsvorschlag bestimmt wird
      Dann beträgt die Grenze aus Einbehaltung etwa 14 %
      Und beträgt der Wachstumsvorschlag etwa 6 %

    Szenario: Die Obergrenze begrenzt
      Angenommen das Gewinnwachstum ist 12 %
      Und das Umsatzwachstum ist 15 %
      Und das Ausschüttungsniveau ist 2, das Gewinnniveau 5 und das Eigenkapital 25 je Aktie
      Wenn der Wachstumsvorschlag bestimmt wird
      Dann beträgt der Wachstumsvorschlag etwa 8,5 %

    Szenario: Wer fast alles ausschüttet, kann nicht schnell wachsen
      Grenze aus Einbehaltung: (1 − 4 / 5) · 5 / 50 + 2 % = 4 %.

      Angenommen das Gewinnwachstum ist 12 %
      Und das Umsatzwachstum ist 10 %
      Und das Ausschüttungsniveau ist 4, das Gewinnniveau 5 und das Eigenkapital 50 je Aktie
      Wenn der Wachstumsvorschlag bestimmt wird
      Dann beträgt der Wachstumsvorschlag etwa 4 %

    Szenario: Schrumpft der Umsatz, bleibt es bei 0
      Angenommen das Gewinnwachstum ist 5 %
      Und das Umsatzwachstum ist -2 %
      Und das Ausschüttungsniveau ist 2, das Gewinnniveau 5 und das Eigenkapital 25 je Aktie
      Wenn der Wachstumsvorschlag bestimmt wird
      Dann beträgt der Wachstumsvorschlag etwa 0 %

    Szenario: Ohne positives Eigenkapital entfällt die Grenze aus Einbehaltung
      Angenommen das Gewinnwachstum ist 7 %
      Und das Umsatzwachstum ist 9 %
      Und das Ausschüttungsniveau ist 2, das Gewinnniveau 5 und das Eigenkapital -10 je Aktie
      Wenn der Wachstumsvorschlag bestimmt wird
      Dann gibt es keine Grenze aus Einbehaltung
      Und beträgt der Wachstumsvorschlag etwa 7 %

    Szenario: Rückkäufe zählen beim Wachstum nicht doppelt
      Die Aktienzahl sinkt jedes Jahr um 3 %, der Gewinn je Aktie steigt um 6 %. Das Wachstum je Aktie (etwa 6 %) enthält die
      Rückkäufe; es gilt das niedrigere Wachstum des ganzen Unternehmens.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und in den Geschäftsjahren gilt:
        | Posten          | 2016 | 2017 | 2018  | 2019  | 2020  | 2021  | 2022  | 2023  | 2024  | 2025  |
        | Aktienzahl      | 100  | 97   | 94,09 | 91,27 | 88,53 | 85,87 | 83,30 | 80,80 | 78,37 | 76,02 |
        | Gewinn je Aktie | 5,00 | 5,30 | 5,62  | 5,96  | 6,31  | 6,69  | 7,09  | 7,52  | 7,97  | 8,45  |
      Wenn die Vorschläge bestimmt werden
      Dann beträgt das Wachstum des Gewinns je Aktie etwa 6 %
      Und beträgt das Gewinnwachstum etwa 2,8 %
      Und beträgt der Vorschlag für das Wachstum etwa 2,8 %

  Regel: Schrumpft der Gewinn, gilt das gemessene Wachstum, höchstens bis −5 %

    Szenario: Ein langsam schrumpfender Gewinn
      Angenommen das Gewinnwachstum ist -3 %
      Und das Umsatzwachstum ist 2 %
      Wenn der Wachstumsvorschlag bestimmt wird
      Dann gilt der Gewinn als schrumpfend
      Und beträgt der Wachstumsvorschlag etwa -3 %

    Szenario: Ein stark schrumpfender Gewinn
      Angenommen das Gewinnwachstum ist -12 %
      Und das Umsatzwachstum ist 2 %
      Wenn der Wachstumsvorschlag bestimmt wird
      Dann beträgt der Wachstumsvorschlag etwa -5 %

  Regel: Ist das Gewinnwachstum nicht bestimmbar, kommt der Vorschlag aus dem Umsatz, zwischen −5 % und 3 %

    Szenario: Verluste am Anfang der Reihe, der Umsatz wächst
      Angenommen das Gewinnwachstum ist nicht bestimmbar
      Und das Umsatzwachstum ist 6 %
      Und das Ausschüttungsniveau ist 1, das Gewinnniveau 5 und das Eigenkapital 25 je Aktie
      Wenn der Wachstumsvorschlag bestimmt wird
      Dann kommt der Vorschlag aus dem Umsatz
      Und beträgt der Wachstumsvorschlag etwa 3 %

    Szenario: Der Umsatz schrumpft stark
      Angenommen das Gewinnwachstum ist nicht bestimmbar
      Und das Umsatzwachstum ist -8 %
      Wenn der Wachstumsvorschlag bestimmt wird
      Dann beträgt der Wachstumsvorschlag etwa -5 %

    Szenario: Verluste am Ende der Reihe
      Angenommen das Gewinnwachstum ist nicht bestimmbar
      Und das Umsatzwachstum ist 6 %
      Und die Verluste liegen am Ende der Reihe
      Wenn der Wachstumsvorschlag bestimmt wird
      Dann beträgt der Wachstumsvorschlag etwa 0 %

    Szenario: Auch der Umsatz sagt nichts
      Angenommen das Gewinnwachstum ist nicht bestimmbar
      Und das Umsatzwachstum ist nicht bestimmbar
      Wenn der Wachstumsvorschlag bestimmt wird
      Dann gibt es keinen Wachstumsvorschlag
