# language: de
Funktionalität: Zielportfolio
  Abschnitte: 7.2, 7.3
  Wie die Kandidaten ins Zielportfolio kommen: nach Rendite geordnet, jeder bis zu seinem Positionslimit, bis das Portfolio voll
  ist. Positionslimit = Basislimit · (1 − Risikowert); das fokussierte Profil hat ein Basislimit von 15 %, das globale von 6,5 %.

  Regel: Positionslimit (7.2)

    Szenario: Drei Kandidaten im fokussierten Profil
      Angenommen das Profil ist fokussiert
      Und die Watchlist enthält:
        | Titel | Rendite | Risikowert |
        | A     | 9 %     | 0 %        |
        | B     | 8 %     | 20 %       |
        | C     | 7 %     | 60 %       |
      Wenn das Zielportfolio berechnet wird
      Dann enthält das Zielportfolio:
        | Titel | Gewicht |
        | A     | 15 %    |
        | B     | 12 %    |
        | C     | 6 %     |
      Und es bleiben 67 % Bargeld

  Regel: Anlagen außerhalb der Strategie (7.2)

    Szenario: Fonds und Anleihen belegen 40 % des Portfolios
      Angenommen das Profil ist fokussiert
      Und 40 % des Portfolios liegen in Anlagen außerhalb der Strategie
      Und die Watchlist enthält:
        | Titel | Rendite | Risikowert |
        | A     | 10 %    | 0 %        |
        | B     | 9 %     | 0 %        |
        | C     | 8 %     | 0 %        |
        | D     | 7 %     | 0 %        |
        | E     | 6 %     | 0 %        |
      Wenn das Zielportfolio berechnet wird
      Dann enthält das Zielportfolio:
        | Titel | Gewicht |
        | A     | 15 %    |
        | B     | 15 %    |
        | C     | 15 %    |
        | D     | 15 %    |
      Und ist E nicht im Zielportfolio
      Und es bleiben 0 % Bargeld

  Regel: Reihenfolge der Auswahl (7.2)

    Szenario: Acht Kandidaten, aber nur Platz für knapp sieben
      Angenommen das Profil ist fokussiert
      Und die Watchlist enthält:
        | Titel | Rendite | Risikowert |
        | A     | 10 %    | 0 %        |
        | B     | 9 %     | 0 %        |
        | C     | 8 %     | 0 %        |
        | D     | 7 %     | 0 %        |
        | E     | 6 %     | 0 %        |
        | F     | 5 %     | 0 %        |
        | G     | 4 %     | 0 %        |
        | H     | 3,5 %   | 0 %        |
      Wenn das Zielportfolio berechnet wird
      Dann enthält das Zielportfolio:
        | Titel | Gewicht |
        | A     | 15 %    |
        | B     | 15 %    |
        | C     | 15 %    |
        | D     | 15 %    |
        | E     | 15 %    |
        | F     | 15 %    |
        | G     | 10 %    |
      Und es bleiben 0 % Bargeld

  Regel: Mindestposition (7.2, 7.3)
    Positionslimit = Basislimit · (1 − Risikowert); im globalen Profil (6,5 %, Mindestposition 2 %) liegt die Grenze bei
    1 − 2 / 6,5, also etwa 69 %.

    Szenario: Mit 69 % reicht es im globalen Profil noch für 2 %
      Angenommen das Profil ist global
      Und die Watchlist enthält:
        | Titel | Rendite | Risikowert |
        | A     | 9 %     | 0 %        |
        | B     | 12 %    | 69 %       |
      Wenn das Zielportfolio berechnet wird
      Dann enthält das Zielportfolio:
        | Titel | Gewicht |
        | B     | 2,015 % |
        | A     | 6,5 %   |

    Szenario: Im globalen Profil reicht ein Risikowert von 70 % nicht mehr für 2 %
      Angenommen das Profil ist global
      Und die Watchlist enthält:
        | Titel | Rendite | Risikowert |
        | A     | 9 %     | 0 %        |
        | B     | 12 %    | 70 %       |
      Wenn das Zielportfolio berechnet wird
      Dann enthält das Zielportfolio:
        | Titel | Gewicht |
        | A     | 6,5 %   |
      Und ist B nicht im Zielportfolio

  Regel: Grenzen je Branche und Region (7.2, 7.3)

    Szenario: Der dritte Versorger aus Europa bleibt draußen
      Angenommen das Profil ist global
      Und die Watchlist enthält:
        | Titel | Rendite | Risikowert | Branche   | Region      |
        | A     | 9 %     | 0 %        | Versorger | Europa      |
        | B     | 8 %     | 0 %        | Versorger | Europa      |
        | C     | 7 %     | 0 %        | Versorger | Europa      |
        | D     | 6 %     | 0 %        | Versorger | Nordamerika |
      Wenn das Zielportfolio berechnet wird
      Dann enthält das Zielportfolio:
        | Titel | Gewicht |
        | A     | 6,5 %   |
        | B     | 6,5 %   |
        | D     | 6,5 %   |

    Szenario: Der vierte Versorger fände nur noch 0,5 % Platz in der Branche
      Angenommen das Profil ist global
      Und die Watchlist enthält:
        | Titel | Rendite | Risikowert | Branche   | Region      |
        | A     | 9 %     | 0 %        | Versorger | Europa      |
        | B     | 8 %     | 0 %        | Versorger | Nordamerika |
        | C     | 7 %     | 0 %        | Versorger | Japan       |
        | D     | 6 %     | 0 %        | Versorger | Asien       |
      Wenn das Zielportfolio berechnet wird
      Dann enthält das Zielportfolio:
        | Titel | Gewicht |
        | A     | 6,5 %   |
        | B     | 6,5 %   |
        | C     | 6,5 %   |
      Und ist D nicht im Zielportfolio
