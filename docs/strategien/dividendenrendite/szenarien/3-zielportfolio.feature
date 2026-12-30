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

    Szenario: Zehn gehaltene Titel, einer ist gewachsen
      A ist auf 19 % gewachsen, alles Geld ist angelegt. Die anderen neun auf 10 % aufzustocken hieße, J zu verkaufen, obwohl J
      zu den zehn gehört.

      Angenommen die Watchlist enthält:
        | Titel | Kurs | Dividende | gehalten |
        | A     | 100  | 12        | 19 %     |
        | B     | 100  | 11        | 9 %      |
        | C     | 100  | 10        | 9 %      |
        | D     | 100  | 9         | 9 %      |
        | E     | 100  | 8         | 9 %      |
        | F     | 100  | 7         | 9 %      |
        | G     | 100  | 6         | 9 %      |
        | H     | 100  | 5         | 9 %      |
        | I     | 100  | 4         | 9 %      |
        | J     | 100  | 3         | 9 %      |
      Wenn das Zielportfolio berechnet wird
      Dann enthält das Zielportfolio:
        | Titel | Gewicht |
        | A     | 19 %    |
        | B     | 9 %     |
        | C     | 9 %     |
        | D     | 9 %     |
        | E     | 9 %     |
        | F     | 9 %     |
        | G     | 9 %     |
        | H     | 9 %     |
        | I     | 9 %     |
        | J     | 9 %     |
      Und für B gibt es keinen Auftrag
      Und für J gibt es keinen Auftrag

    Szenario: Ein neuer Titel bekommt, was der verkaufte frei macht
      K fällt aus den zehn und macht 8 % frei. Der neue Titel A bekommt sie; die gehaltenen behalten ihr Gewicht.

      Angenommen die Watchlist enthält:
        | Titel | Kurs | Dividende | gehalten |
        | A     | 100  | 12        |          |
        | B     | 100  | 11        | 12 %     |
        | C     | 100  | 10        | 10 %     |
        | D     | 100  | 9         | 10 %     |
        | E     | 100  | 8         | 10 %     |
        | F     | 100  | 7         | 10 %     |
        | G     | 100  | 6         | 10 %     |
        | H     | 100  | 5         | 10 %     |
        | I     | 100  | 4         | 10 %     |
        | J     | 100  | 3         | 10 %     |
        | K     | 100  | 2         | 8 %      |
      Wenn das Zielportfolio berechnet wird
      Dann wird K verkauft
      Und A wird um 8 % aufgestockt
      Und für J gibt es keinen Auftrag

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

  Regel: Kein Kauf ohne bestätigte Daten (2.2)

    Szenario: Unbestätigte Daten sperren Käufe, keine Verkäufe
      Angenommen die Watchlist enthält:
        | Titel | Kurs | Dividende |
        | A     | 100  | 6         |
        | B     | 100  | –         |
        | C     | 100  | 0         |
      Und die Daten der Titel hat niemand bestätigt
      Und ein Portfolio hält je 10 Stück B und C und 8000 € bar
      Wenn das Portfolio gerechnet wird
      Dann stehen im Portfolio diese Vorschläge:
        | Titel | Vorschlag |
        | B     | bewerten  |
        | C     | verkaufen |
      Und nennt das Portfolio als nicht bestätigt: A
