# language: de
Funktionalität: Stufen der Urteilsfaktoren
  Abschnitte: 6.3
  Für die sechs Urteilsfaktoren gibt es feste Stufen, vom besten zum schlechtesten Fall. Jev schätzt für jede Stufe eine
  Wahrscheinlichkeit; sein Vorschlag ist der danach gewichtete Abzug, auf einen halben Prozentpunkt gerundet.

  Regel: Jeder Urteilsfaktor hat feste Stufen

    Szenario: Die Stufen der sechs Faktoren
      Dann hat der Urteilsfaktor "Branche" diese Stufen:
        | Stufe | Abzug      |
        | 1     | ohne Abzug |
        | 2     | 8 %        |
        | 3     | 15 %       |
        | 4     | 25 %       |
      Und hat der Urteilsfaktor "Wettbewerbsvorteile" diese Stufen:
        | Stufe | Abzug      |
        | 1     | Bonus 20 % |
        | 2     | Bonus 10 % |
        | 3     | ohne Abzug |
        | 4     | 10 %       |
        | 5     | 20 %       |
      Und hat der Urteilsfaktor "Management" diese Stufen:
        | Stufe | Abzug      |
        | 1     | Bonus 10 % |
        | 2     | ohne Abzug |
        | 3     | 15 %       |
        | 4     | 40 %       |
        | 5     | 100 %      |
      Und hat der Urteilsfaktor "Zuverlässigkeit der Prognosen" diese Stufen:
        | Stufe | Abzug      |
        | 1     | ohne Abzug |
        | 2     | 5 %        |
        | 3     | 12 %       |
        | 4     | 25 %       |
        | 5     | 40 %       |
      Und hat der Urteilsfaktor "Abhängigkeiten" diese Stufen:
        | Stufe | Abzug      |
        | 1     | ohne Abzug |
        | 2     | 10 %       |
        | 3     | 20 %       |
      Und hat der Urteilsfaktor "Aktuelle Situation" diese Stufen:
        | Stufe | Abzug      |
        | 1     | ohne Abzug |
        | 2     | 10 %       |
        | 3     | 20 %       |
        | 4     | 30 %       |

  Regel: Liegen die Belege zwischen zwei Stufen, liegt auch der Wert dazwischen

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

    Szenario: Ein sicherer Wettbewerbsvorteil
      Angenommen Jev hält für den Faktor "Wettbewerbsvorteile" diese Stufen für wahrscheinlich:
        | Stufe | Wahrscheinlichkeit |
        | 1     | 100 %              |
      Dann schlägt Jev einen Bonus von 20 % vor
