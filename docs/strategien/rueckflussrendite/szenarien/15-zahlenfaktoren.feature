# language: de
Funktionalität: Stufen der Zahlenfaktoren
  Abschnitte: 6.2
  Wie die neun Risikofaktoren aus Zahlen ihren Vorschlag bekommen. Zwischen „ohne Abzug“ und „voller Abzug“ wird linear
  interpoliert, alle anderen Übergänge sind Sprünge.

  Regel: Faktor 1 zählt Verlustjahre und Einbrüche, die das EBIT bestätigt

    Szenario: Stetig steigender Gewinn
      Angenommen der Gewinn je Aktie der Geschäftsjahre ist:
        | 2016 | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 |
        | 1,0  | 1,1  | 1,2  | 1,3  | 1,4  | 1,5  | 1,6  | 1,7  | 1,8  | 1,9  |
      Dann ergibt die Gewinnentwicklung einen Bonus von 10 %

    Szenario: Ein Verlustjahr, das auch das EBIT zeigt
      Angenommen der Gewinn je Aktie der Geschäftsjahre ist:
        | 2016 | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 |
        | 1,0  | 1,1  | -0,5 | 1,3  | 1,4  | 1,5  | 1,6  | 1,7  | 1,8  | 1,9  |
      Und das EBIT der Geschäftsjahre ist:
        | 2016 | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 |
        | 100  | 110  | -20  | 130  | 140  | 150  | 160  | 170  | 180  | 190  |
      Dann ergibt die Gewinnentwicklung einen Abzug von 25 %

    Szenario: Drei Verlustjahre
      Angenommen der Gewinn je Aktie der Geschäftsjahre ist:
        | 2016 | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 |
        | 1,0  | -1   | -1   | -1   | 1,4  | 1,5  | 1,6  | 1,7  | 1,8  | 1,9  |
      Dann ergibt die Gewinnentwicklung einen Abzug von 50 %

    Szenario: Ein Verlust unterhalb des EBIT, etwa aus einer Steuerreform
      Angenommen der Gewinn je Aktie der Geschäftsjahre ist:
        | 2016 | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 |
        | 1,0  | 1,1  | -0,5 | 1,3  | 1,4  | 1,5  | 1,6  | 1,7  | 1,8  | 1,9  |
      Und das EBIT der Geschäftsjahre ist:
        | 2016 | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 |
        | 100  | 110  | 120  | 130  | 140  | 150  | 160  | 170  | 180  | 190  |
      Dann ergibt die Gewinnentwicklung einen Abzug von 0 %

    Szenario: Ein Einbruch auf weniger als die Hälfte, vom EBIT bestätigt
      Angenommen der Gewinn je Aktie der Geschäftsjahre ist:
        | 2016 | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 |
        | 1,0  | 1,1  | 1,2  | 0,4  | 1,4  | 1,5  | 1,6  | 1,7  | 1,8  | 1,9  |
      Und das EBIT der Geschäftsjahre ist:
        | 2016 | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 |
        | 100  | 110  | 120  | 60   | 140  | 150  | 160  | 170  | 180  | 190  |
      Dann ergibt die Gewinnentwicklung einen Abzug von 12,5 %

    Szenario: Ein Einbruch, den das EBIT nicht zeigt
      Angenommen der Gewinn je Aktie der Geschäftsjahre ist:
        | 2016 | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 |
        | 1,0  | 1,1  | 1,2  | 0,4  | 1,4  | 1,5  | 1,6  | 1,7  | 1,8  | 1,9  |
      Und das EBIT der Geschäftsjahre ist:
        | 2016 | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 |
        | 100  | 110  | 120  | 125  | 140  | 150  | 160  | 170  | 180  | 190  |
      Dann ergibt die Gewinnentwicklung einen Abzug von 0 %

  Regel: Faktor 2 misst die Schulden am operativen Cashflow und die Zinsdeckung, mit Nachlass für stetige Gewinne

    Szenario: Schulden, Zinsdeckung und Nachlass
      Dann gelten für die Finanzierung diese Abzüge:
        | Nettoschulden | Operativer Cashflow | EBIT | Zinsaufwand | Kurzfristige über Umlaufvermögen | Faktor 1        | Abzug      |
        | 300           | 100                 | 1000 | 0           | nein                             | mit Abzug       | ohne Abzug |
        | 450           | 100                 | 1000 | 0           | nein                             | mit Abzug       | 15 %       |
        | 600           | 100                 | 1000 | 0           | nein                             | mit Abzug       | 30 %       |
        | 100           | -50                 | 1000 | 0           | nein                             | mit Abzug       | 30 %       |
        | -500          | 100                 | 1000 | 0           | nein                             | mit Abzug       | ohne Abzug |
        | 0             | 100                 | 500  | 100         | nein                             | mit Abzug       | 10 %       |
        | 0             | 100                 | 100  | 100         | nein                             | mit Abzug       | 20 %       |
        | 450           | 100                 | 500  | 100         | nein                             | mit Abzug       | 15 %       |
        | 0             | 100                 | 1000 | 0           | ja                               | mit Abzug       | 10 %       |
        | 450           | 100                 | 1000 | 0           | nein                             | stetig          | 10,5 %     |
        | 450           | 100                 | 1000 | 0           | nein                             | stetig steigend | 6 %        |

  Regel: Größe und Existenzdauer werden zwischen zwei Stützpunkten interpoliert, die Größe im Logarithmus

    Szenario: Größe nach Bilanzsumme
      Dann gelten für die Größe diese Abzüge:
        | Bilanzsumme in Mio. € | Abzug      |
        | 50000                 | ohne Abzug |
        | 20000                 | ohne Abzug |
        | 632,5                 | 20 %       |
        | 20                    | 40 %       |
        | 5                     | 40 %       |

    Szenario: Existenzdauer in Jahren
      Dann gelten für die Existenzdauer diese Abzüge:
        | Jahre | Abzug      |
        | 50    | ohne Abzug |
        | 20    | ohne Abzug |
        | 11,5  | 15 %       |
        | 3     | 30 %       |

  Regel: Land und Währung springen

    Szenario: Sitz des Unternehmens
      Dann gelten für das Land diese Abzüge:
        | Region      | Abzug      |
        | Europa      | ohne Abzug |
        | Nordamerika | ohne Abzug |
        | Japan       | ohne Abzug |
        | Asien       | 12,5 %     |
        | Südamerika  | 12,5 %     |

    Szenario: Berichtswährung
      Dann gelten für die Währung diese Abzüge:
        | Berichtswährung | Abzug      |
        | EUR             | ohne Abzug |
        | USD             | ohne Abzug |
        | CHF             | ohne Abzug |
        | GBP             | ohne Abzug |
        | JPY             | ohne Abzug |
        | TRY             | 10 %       |
        | CNY             | 10 %       |

  Regel: Kapitalrendite und EBIT-Marge: linear bis 10 %, ab 20 % Bonus

    Szenario: Durchschnitt der letzten fünf Jahre
      Dann gelten für Kapitalrendite und EBIT-Marge diese Abzüge:
        | Durchschnitt | Abzug      |
        | 3 %          | 15 %       |
        | 5 %          | 15 %       |
        | 7,5 %        | 7,5 %      |
        | 10 %         | ohne Abzug |
        | 19 %         | ohne Abzug |
        | 20 %         | Bonus 5 %  |

  Regel: Faktor 12 verlangt freien Cashflow in acht von zehn Jahren und eine Ausschüttung

    Szenario: Cashflow, Ausschüttung und Kürzung
      Dann gelten für Free Cashflow und Ausschüttung diese Abzüge:
        | Jahre mit positivem Cashflow | Ausschüttung | Kürzung | Abzug      |
        | 8                            | ja           | nein    | ohne Abzug |
        | 10                           | ja           | ja      | 5 %        |
        | 5                            | ja           | nein    | 12,5 %     |
        | 10                           | nein         | nein    | 12,5 %     |
        | 0                            | nein         | nein    | 25 %       |
