# language: de
Funktionalität: Tausch, Halten und Verkaufen
  Abschnitte: 7.2, 7.4
  Umschichten kostet Gebühren, Spreads und Steuern, und kleine Renditeunterschiede liegen innerhalb der Unsicherheit. Gehaltene
  Titel erhalten deshalb in der Rangfolge einen Aufschlag in Höhe der Tauschschwelle, im fokussierten Profil 3 Prozentpunkte.

  Regel: Tauschschwelle (7.4)

    Szenario: 2,5 Punkte Vorsprung reichen nicht
      Angenommen das Profil ist fokussiert
      Und die Watchlist enthält:
        | Titel | Rendite | Risikowert | gehalten |
        | N1    | 12 %    | 0 %        |          |
        | N2    | 12 %    | 0 %        |          |
        | N3    | 12 %    | 0 %        |          |
        | N4    | 12 %    | 0 %        |          |
        | N5    | 12 %    | 0 %        |          |
        | N6    | 12 %    | 0 %        |          |
        | H     | 7 %     | 0 %        | 10 %     |
        | X     | 9,5 %   | 0 %        |          |
      Wenn das Zielportfolio berechnet wird
      Dann ist X nicht im Zielportfolio
      Und für H gibt es keinen Auftrag

    Szenario: 3,5 Punkte Vorsprung reichen
      Angenommen das Profil ist fokussiert
      Und die Watchlist enthält:
        | Titel | Rendite | Risikowert | gehalten |
        | N1    | 12 %    | 0 %        |          |
        | N2    | 12 %    | 0 %        |          |
        | N3    | 12 %    | 0 %        |          |
        | N4    | 12 %    | 0 %        |          |
        | N5    | 12 %    | 0 %        |          |
        | N6    | 12 %    | 0 %        |          |
        | H     | 7 %     | 0 %        | 10 %     |
        | X     | 10,5 %  | 0 %        |          |
      Wenn das Zielportfolio berechnet wird
      Dann wird H verkauft
      Und X wird um 10 % aufgestockt

  Regel: Gewachsene Positionen (7.4)

    Szenario: Eine Position ist durch Kursgewinne auf 20 % gewachsen
      Angenommen das Profil ist fokussiert
      Und die Watchlist enthält:
        | Titel | Rendite | Risikowert | gehalten |
        | H     | 9 %     | 0 %        | 20 %     |
        | A     | 8 %     | 0 %        |          |
      Wenn das Zielportfolio berechnet wird
      Dann enthält das Zielportfolio:
        | Titel | Gewicht |
        | H     | 20 %    |
        | A     | 15 %    |
      Und für H gibt es keinen Auftrag

    Szenario: Eine Position unter ihrem Ziel wird aufgestockt
      Angenommen das Profil ist fokussiert
      Und die Watchlist enthält:
        | Titel | Rendite | Risikowert | gehalten |
        | H     | 9 %     | 0 %        | 5 %      |
      Wenn das Zielportfolio berechnet wird
      Dann wird H um 10 % aufgestockt

  Regel: Der freie Rest reicht nicht für das ganze Gewicht (7.2, 7.4)

    Szenario: Ein neuer Titel verdrängt einen gehaltenen ganz und den nächsten zum Teil
      X steht vor H6 und H7. Für H6 bleiben 10 % statt 15 %, für H7 nichts. Ohne den Teilverkauf von H6 fehlten dem Kauf von X
      5 % des Portfolios.

      Angenommen das Profil ist fokussiert
      Und die Watchlist enthält:
        | Titel | Rendite | Risikowert | gehalten |
        | H1    | 12 %    | 0 %        | 15 %     |
        | H2    | 12 %    | 0 %        | 15 %     |
        | H3    | 12 %    | 0 %        | 15 %     |
        | H4    | 12 %    | 0 %        | 15 %     |
        | H5    | 12 %    | 0 %        | 15 %     |
        | H6    | 6 %     | 0 %        | 15 %     |
        | H7    | 5 %     | 0 %        | 10 %     |
        | X     | 9,5 %   | 0 %        |          |
      Wenn das Zielportfolio berechnet wird
      Dann enthält das Zielportfolio:
        | Titel | Gewicht |
        | H1    | 15 %    |
        | H2    | 15 %    |
        | H3    | 15 %    |
        | H4    | 15 %    |
        | H5    | 15 %    |
        | X     | 15 %    |
        | H6    | 10 %    |
      Und X wird um 15 % aufgestockt
      Und H7 wird verkauft
      Und H6 wird um 5 % verringert

  Regel: Verkauf (7.4)

    Szenario: Der Risikowert eines gehaltenen Titels steigt auf 80 %
      Angenommen das Profil ist fokussiert
      Und die Watchlist enthält:
        | Titel | Rendite | Risikowert | gehalten |
        | H     | 12 %    | 80 %       | 10 %     |
        | A     | 8 %     | 0 %        |          |
      Wenn das Zielportfolio berechnet wird
      Dann wird H verkauft
