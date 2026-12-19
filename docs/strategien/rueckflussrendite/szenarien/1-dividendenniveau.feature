# language: de
Funktionalität: Dividendenniveau
  Abschnitte: 3.4
  Welche Dividende je Aktie die Strategie als gesichert ansieht. Grundlage ist die regelmäßige Dividende jedes Geschäftsjahrs,
  ältestes zuerst.

  Regel: Wurde die Dividende nie gekürzt, gilt die letzte

    Szenario: Eine stetig steigende Dividende
      Angenommen die Dividenden je Aktie der Geschäftsjahre sind:
        | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
        | 1,00 | 1,05 | 1,10 | 1,15 | 1,20 | 1,25 | 1,30 | 1,35 | 1,40 | 1,45 |
      Wenn das Dividendenniveau bestimmt wird
      Dann gilt die Dividende als nie gekürzt
      Und das Dividendenniveau beträgt 1,45

    Szenario: Ein Rückgang um 2 % ist keine Kürzung
      Angenommen die Dividenden je Aktie der Geschäftsjahre sind:
        | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
        | 1,00 | 1,00 | 0,98 | 1,00 | 1,02 | 1,04 | 1,06 | 1,08 | 1,10 | 1,12 |
      Wenn das Dividendenniveau bestimmt wird
      Dann gilt die Dividende als nie gekürzt
      Und das Dividendenniveau beträgt 1,12

  Regel: Nach einer Kürzung zählt höchstens die letzte Dividende, und nur so weit der Durchschnitt sie trägt

    Szenario: Halbierte Dividende, die sich langsam erholt
      Angenommen die Dividenden je Aktie der Geschäftsjahre sind:
        | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 | 2026 |
        | 1,00 | 1,00 | 1,00 | 1,00 | 1,00 | 0,50 | 0,60 | 0,70 | 0,80 | 0,90 |
      Wenn das Dividendenniveau bestimmt wird
      Dann gilt die Dividende als gekürzt
      Und das Dividendenniveau beträgt 0,56
