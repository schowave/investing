# language: de
Funktionalität: Zielportfolio der zehn höchsten Dividendenrenditen
  Abschnitte: 2.2
  Welche Titel das Portfolio halten soll und mit welchem Gewicht. Jede Zeile ist ein Titel der Watchlist mit Kurs und den
  regelmäßigen Dividenden der letzten zwölf Monate.

  Regel: Auswahl und Gewicht (2.2)

    Szenario: Aus zwölf Kandidaten werden die zehn besten gewählt
      Angenommen die Watchlist enthält:
        | Titel | Kurs | Dividende |
        | A     | 100  | 12        |
        | B     | 100  | 11        |
        | C     | 100  | 10        |
        | D     | 100  | 9         |
        | E     | 100  | 8         |
        | F     | 100  | 7         |
        | G     | 100  | 6         |
        | H     | 100  | 5         |
        | I     | 100  | 4         |
        | J     | 100  | 3         |
        | K     | 100  | 2         |
        | L     | 100  | 1         |
      Wenn das Zielportfolio berechnet wird
      Dann enthält das Zielportfolio:
        | Titel | Gewicht |
        | A     | 10 %    |
        | B     | 10 %    |
        | C     | 10 %    |
        | D     | 10 %    |
        | E     | 10 %    |
        | F     | 10 %    |
        | G     | 10 %    |
        | H     | 10 %    |
        | I     | 10 %    |
        | J     | 10 %    |
      Und es bleiben 0 % Bargeld

    Szenario: Mit weniger als zehn Kandidaten bleibt der Rest Bargeld
      Angenommen die Watchlist enthält:
        | Titel | Kurs | Dividende |
        | A     | 50   | 3         |
        | B     | 80   | 2         |
        | C     | 20   | 0         |
      Wenn das Zielportfolio berechnet wird
      Dann enthält das Zielportfolio:
        | Titel | Gewicht |
        | A     | 10 %    |
        | B     | 10 %    |
      Und es bleiben 80 % Bargeld
      Und die Portfolio-Seite nennt jeden Titel mit regelmäßiger Dividende einen Kandidaten

  Regel: Zweifelhafte Titel (2.2)

    Szenario: Eine Rendite über der Obergrenze bleibt draußen, auch wenn sie die höchste ist
      Angenommen die Watchlist enthält:
        | Titel | Kurs | Dividende |
        | A     | 10   | 3         |
        | B     | 100  | 6         |
      Wenn das Zielportfolio berechnet wird
      Dann enthält das Zielportfolio:
        | Titel | Gewicht |
        | B     | 10 %    |

  Regel: Verkauf und gewachsene Positionen (2.2)

    Szenario: Ein gehaltener Titel fällt auf Platz elf
      Angenommen die Watchlist enthält:
        | Titel | Kurs | Dividende | gehalten |
        | A     | 100  | 12        |          |
        | B     | 100  | 11        |          |
        | C     | 100  | 10        |          |
        | D     | 100  | 9         |          |
        | E     | 100  | 8         |          |
        | F     | 100  | 7         |          |
        | G     | 100  | 6         |          |
        | H     | 100  | 5         |          |
        | I     | 100  | 4         |          |
        | J     | 100  | 3         |          |
        | K     | 100  | 2         | 10 %     |
      Wenn das Zielportfolio berechnet wird
      Dann ist K nicht im Zielportfolio
      Und K wird verkauft

    Szenario: Eine gehaltene Position über 10 % behält ihr Gewicht
      Angenommen die Watchlist enthält:
        | Titel | Kurs | Dividende | gehalten |
        | A     | 100  | 8         | 14 %     |
        | B     | 100  | 6         |          |
      Wenn das Zielportfolio berechnet wird
      Dann enthält das Zielportfolio:
        | Titel | Gewicht |
        | A     | 14 %    |
        | B     | 10 %    |
      Und für A gibt es keinen Auftrag

  Regel: Nie geladene Dividenden (2.2)

    Szenario: Ein gehaltener Titel ohne geladene Dividenden bleibt stehen
      „–“ heißt: Die Dividenden wurden nie geladen. Das ist kein Grund zu verkaufen. C hat nachweislich nichts gezahlt und
      wird verkauft.

      Angenommen die Watchlist enthält:
        | Titel | Kurs | Dividende |
        | A     | 100  | 6         |
        | B     | 100  | –         |
        | C     | 100  | 0         |
      Und ein Portfolio hält je 10 Stück B und C und 8000 € bar
      Wenn das Portfolio gerechnet wird
      Dann stehen im Portfolio diese Vorschläge:
        | Titel | Vorschlag |
        | A     | kaufen    |
        | B     | bewerten  |
        | C     | verkaufen |
