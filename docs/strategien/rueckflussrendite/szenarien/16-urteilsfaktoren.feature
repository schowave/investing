# language: de
Funktionalität: Stufen der Urteilsfaktoren
  Abschnitte: 6.3
  Für die drei Urteilsfaktoren gibt es feste Stufen, vom besten zum schlechtesten Fall. Jev schätzt für jede Stufe eine
  Wahrscheinlichkeit; sein Vorschlag ist der danach gewichtete Abzug, auf einen halben Prozentpunkt gerundet.

  Regel: Feste Stufen (6.3)

    Szenario: Die Stufen der drei Faktoren
      Dann hat der Urteilsfaktor "Branche" diese Stufen:
        | Stufe | Abzug      |
        | 1     | ohne Abzug |
        | 2     | 8 %        |
        | 3     | 15 %       |
        | 4     | 25 %       |
      Und hat der Urteilsfaktor "Management" diese Stufen:
        | Stufe | Abzug      |
        | 1     | ohne Abzug |
        | 2     | 20 %       |
        | 3     | 100 %      |
      Und hat der Urteilsfaktor "Sicherheit der künftigen Gewinne" diese Stufen:
        | Stufe | Abzug      |
        | 1     | ohne Abzug |
        | 2     | 10 %       |
        | 3     | 20 %       |
        | 4     | 35 %       |
        | 5     | 60 %       |

  Regel: Werte zwischen zwei Stufen (6.3)

    Szenario: Zwischen gewöhnlicher und wechselhafter Branche
      Angenommen Jev hält für den Faktor "Branche" diese Stufen für wahrscheinlich:
        | Stufe | Wahrscheinlichkeit |
        | 1     | 50 %               |
        | 2     | 50 %               |
      Dann schlägt Jev einen Abzug von 4 % vor

    Szenario: Gerundet auf einen halben Prozentpunkt
      0,3 · 8 % = 2,4 %.

      Angenommen Jev hält für den Faktor "Branche" diese Stufen für wahrscheinlich:
        | Stufe | Wahrscheinlichkeit |
        | 1     | 70 %               |
        | 2     | 30 %               |
      Dann schlägt Jev einen Abzug von 2,5 % vor

    Szenario: Umbruch mit offenem Ausgang
      0,5 · 20 % + 0,5 · 35 % = 27,5 %.

      Angenommen Jev hält für den Faktor "Sicherheit der künftigen Gewinne" diese Stufen für wahrscheinlich:
        | Stufe | Wahrscheinlichkeit |
        | 3     | 50 %               |
        | 4     | 50 %               |
      Dann schlägt Jev einen Abzug von 27,5 % vor

  Regel: Kein Bonus aus Urteilen (6.3)

    Szenario: Das beste Urteil bleibt ohne Abzug
      Angenommen Jev hält für den Faktor "Management" diese Stufen für wahrscheinlich:
        | Stufe | Wahrscheinlichkeit |
        | 1     | 100 %              |
      Dann schlägt Jev einen Abzug von 0 % vor
