# language: de
Funktionalität: Rangliste der Dividendenrenditen
  Abschnitte: 2.2, 2.3
  Die Seite „Rangliste“ zeigt die Watchlist nach Dividendenrendite und daneben das Gewicht, das ein leeres Portfolio jedem Titel
  gäbe. Jede Zeile ist ein Titel der Watchlist mit Kurs und den regelmäßigen Dividenden der letzten zwölf Monate; „–“ heißt,
  dass seine Dividenden nie geladen wurden.

  Regel: Die höchste Rendite steht oben, zweifelhafte und unbekannte am Ende

    Szenario: Sechs Titel in der Rangliste
      A und E haben dieselbe Rendite und stehen nach dem Namen. C läge mit 30 % über der Obergrenze von 15 %: zweifelhaft, ohne
      Rendite. Von D ist keine Dividende bekannt, F zahlt keine.

      Angenommen die Watchlist enthält:
        | Titel | Kurs | Dividende |
        | E     | 100  | 5         |
        | D     | 100  | –         |
        | C     | 10   | 3         |
        | F     | 100  | 0         |
        | B     | 100  | 8         |
        | A     | 100  | 5         |
      Wenn die Rangliste erstellt wird
      Dann steht die Rangliste in dieser Reihenfolge:
        | Titel | Rendite | zweifelhaft | Zielgewicht |
        | B     | 8 %     | nein        | 10 %        |
        | A     | 5 %     | nein        | 10 %        |
        | E     | 5 %     | nein        | 10 %        |
        | F     | 0 %     | nein        | 0 %         |
        | C     | –       | ja          | 0 %         |
        | D     | –       | nein        | 0 %         |

  Regel: Das Zielgewicht ist das eines leeren Portfolios

    Szenario: Der elfte Titel bekommt kein Gewicht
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
      Wenn die Rangliste erstellt wird
      Dann steht die Rangliste in dieser Reihenfolge:
        | Titel | Rendite | zweifelhaft | Zielgewicht |
        | A     | 12 %    | nein        | 10 %        |
        | B     | 11 %    | nein        | 10 %        |
        | C     | 10 %    | nein        | 10 %        |
        | D     | 9 %     | nein        | 10 %        |
        | E     | 8 %     | nein        | 10 %        |
        | F     | 7 %     | nein        | 10 %        |
        | G     | 6 %     | nein        | 10 %        |
        | H     | 5 %     | nein        | 10 %        |
        | I     | 4 %     | nein        | 10 %        |
        | J     | 3 %     | nein        | 10 %        |
        | K     | 2 %     | nein        | 0 %         |

  Regel: Die Aktienseite sagt in einem Satz, warum ein Titel eine Rendite hat oder keine

    Szenario: Befund der Aktienseite je Fall
      G zahlt in Dollar, notiert aber in Euro; von H ist kein Kurs bekannt.

      Angenommen die Watchlist enthält:
        | Titel | Kurs | Dividende | Währung |
        | B     | 100  | 8         | EUR     |
        | C     | 10   | 3         | EUR     |
        | D     | 100  | –         | EUR     |
        | F     | 100  | 0         | EUR     |
        | G     | 100  | 5         | USD     |
        | H     | –    | 5         | EUR     |
      Wenn die Rangliste erstellt wird
      Dann nennt die Aktienseite je Titel diesen Befund:
        | Titel | Befund                                                         |
        | B     | Dividendenrendite 8,0 %: 8,00 EUR regelmäßige Dividende        |
        | C     | über der Obergrenze von 15 %                                   |
        | D     | Die Dividenden wurden noch nicht geladen                       |
        | F     | Keine regelmäßige Dividende in den letzten zwölf Monaten       |
        | G     | Die Dividenden sind nicht in EUR, der Kurswährung              |
        | H     | Ohne Kurs gibt es keine Dividendenrendite                      |
