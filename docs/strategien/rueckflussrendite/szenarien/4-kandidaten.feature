# language: de
Funktionalität: Kandidaten
  Abschnitte: 7.1
  Welche Aktien der Watchlist überhaupt ins Zielportfolio kommen können. Die Rendite ist die vergleichbare innere Rendite im
  Basisfall; gerechnet wird mit dem fokussierten Profil.

  Regel: Kandidat ist, wer vollständig bewertet ist, unter dem Ausschluss liegt und die Hürde erreicht

    Szenario: Die Hürde ist die Rendite der zehnjährigen Euro-Staatsanleihe
      Angenommen die zehnjährige Euro-Staatsanleihe rentiert 2,5 %
      Und die Watchlist enthält:
        | Titel | Rendite | Risikowert | vollständig |
        | A     | 6 %     | 20 %       | ja          |
        | B     | 2 %     | 10 %       | ja          |
        | C     | 8 %     | 75 %       | ja          |
        | D     | 9 %     | 10 %       | nein        |
        | E     | 2,5 %   | 30 %       | ja          |
      Wenn die Kandidaten bestimmt werden
      Dann sind genau diese Titel Kandidaten:
        | Titel |
        | A     |
        | E     |

    Szenario: Ohne Anleiherendite gilt der Ersatzwert von 3 %
      Angenommen es liegt keine Anleiherendite vor
      Und die Watchlist enthält:
        | Titel | Rendite | Risikowert | vollständig |
        | A     | 6 %     | 20 %       | ja          |
        | E     | 2,5 %   | 30 %       | ja          |
        | F     | 3 %     | 30 %       | ja          |
      Wenn die Kandidaten bestimmt werden
      Dann sind genau diese Titel Kandidaten:
        | Titel |
        | A     |
        | F     |
