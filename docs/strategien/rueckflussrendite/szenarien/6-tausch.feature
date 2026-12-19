# language: de
Funktionalität: Tausch, Halten und Verkaufen
  Abschnitte: 7.4
  Umschichten kostet Gebühren, Spreads und Steuern, und kleine Renditeunterschiede liegen innerhalb der Unsicherheit. Gehaltene
  Titel erhalten deshalb in der Rangfolge einen Aufschlag in Höhe der Tauschschwelle, im fokussierten Profil 3 Prozentpunkte.

  Regel: Ein neuer Titel verdrängt einen gehaltenen nur mit mehr als der Tauschschwelle Vorsprung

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

  Regel: Limits gelten beim Kauf; eine gewachsene Position wird nicht gekürzt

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

  Regel: Wer kein Kandidat mehr ist, wird verkauft

    Szenario: Der Risikowert eines gehaltenen Titels steigt auf 80 %
      Angenommen das Profil ist fokussiert
      Und die Watchlist enthält:
        | Titel | Rendite | Risikowert | gehalten |
        | H     | 12 %    | 80 %       | 10 %     |
        | A     | 8 %     | 0 %        |          |
      Wenn das Zielportfolio berechnet wird
      Dann wird H verkauft
