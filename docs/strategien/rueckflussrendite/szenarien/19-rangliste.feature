# language: de
Funktionalität: Rangliste
  Abschnitte: 7.1
  Die Rangliste ordnet die Watchlist nach der vergleichbaren inneren Rendite im Basisfall und zeigt, wer Kandidat ist, was als
  Nächstes zu bewerten lohnt und welche Bewertung wieder anzusehen ist. Jeder Titel ist das ruhige Unternehmen aus der
  Datengrundlage (Rückflussniveau 2,00, Wachstum etwa 1,9 %), nur der Kurs unterscheidet sich. „Bewertet am“ heißt: An diesem
  Tag wurden alle offenen Eingaben von Hand gesetzt, die Urteilsfaktoren mit 0 %. Die Hürde ist die des fokussierten Profils.

  Regel: Die höchste Rendite steht oben, zweifelhafte Zahlen hinter allen belastbaren

    Szenario: Fünf Titel in der Rangliste
      Titel D notiert zu 5: Der Rückfluss von 2,00 wäre 40 % des Kurses, die Zahlen passen nicht zum Kurs. Seine Rendite ist die
      höchste und steht trotzdem hinten. Titel C ist noch nicht bewertet; seine Rendite ist vorläufig.

      Angenommen die zehnjährige Euro-Staatsanleihe rentiert 2,5 %
      Und in der Watchlist stehen ruhige Unternehmen zu diesen Kursen:
        | Titel | Kurs | bewertet am |
        | A     | 50   | 01.06.2026  |
        | B     | 25   | 01.06.2026  |
        | C     | 100  | –           |
        | D     | 5    | 01.06.2026  |
        | E     | 300  | 01.06.2026  |
      Wenn die Rangliste am 15.12.2026 erstellt wird
      Dann steht die Rangliste in dieser Reihenfolge:
        | Titel | Rendite | vollständig | zweifelhaft |
        | B     | 9,3 %   | ja          | nein        |
        | A     | 5,3 %   | ja          | nein        |
        | C     | 3,3 %   | nein        | nein        |
        | E     | 2,0 %   | ja          | nein        |
        | D     | 41,1 %  | ja          | ja          |
      Und sind genau diese Titel Kandidaten:
        | Titel |
        | B     |
        | A     |
      Und liegt E als erster Titel unter der Hürde von 2,5 %

    Szenario: Liegt alles über der Hürde, gibt es keine Linie
      Ohne Anleiherendite gilt der Ersatzwert von 3 %.

      Angenommen es liegt keine Anleiherendite vor
      Und in der Watchlist stehen ruhige Unternehmen zu diesen Kursen:
        | Titel | Kurs | bewertet am |
        | A     | 50   | 01.06.2026  |
        | B     | 25   | 01.06.2026  |
      Wenn die Rangliste am 15.12.2026 erstellt wird
      Dann liegt kein Titel unter der Hürde
      Und sind genau diese Titel Kandidaten:
        | Titel |
        | B     |
        | A     |

  Regel: Als Nächstes zu bewerten ist der beste Titel, der vorläufig über der Hürde liegt

    Szenario: Ein vorläufig aussichtsreicher Titel geht vor
      C und F sind noch nicht bewertet. C liegt vorläufig über der Hürde, F darunter; beide zählen als offen.

      Angenommen die zehnjährige Euro-Staatsanleihe rentiert 2,5 %
      Und in der Watchlist stehen ruhige Unternehmen zu diesen Kursen:
        | Titel | Kurs | bewertet am |
        | A     | 50   | 01.06.2026  |
        | F     | 300  | –           |
        | C     | 100  | –           |
      Wenn die Rangliste am 15.12.2026 erstellt wird
      Dann ist als Nächstes C zu bewerten
      Und zählt die Navigation 2 offene Bewertungen

    Szenario: Ohne aussichtsreichen Titel kommt der beste offene dran
      Angenommen die zehnjährige Euro-Staatsanleihe rentiert 2,5 %
      Und in der Watchlist stehen ruhige Unternehmen zu diesen Kursen:
        | Titel | Kurs | bewertet am |
        | A     | 50   | 01.06.2026  |
        | F     | 300  | –           |
      Wenn die Rangliste am 15.12.2026 erstellt wird
      Dann ist als Nächstes F zu bewerten
      Und zählt die Navigation 1 offene Bewertungen

  Regel: Eine zu prüfende Bewertung bleibt Kandidat und zählt als offen

    Szenario: Eine Bewertung von vor achtzehn Monaten
      Angenommen die zehnjährige Euro-Staatsanleihe rentiert 2,5 %
      Und in der Watchlist stehen ruhige Unternehmen zu diesen Kursen:
        | Titel | Kurs | bewertet am |
        | A     | 50   | 01.06.2025  |
        | B     | 25   | 01.06.2026  |
      Wenn die Rangliste am 15.12.2026 erstellt wird
      Dann sind genau diese Titel zu prüfen:
        | Titel |
        | A     |
      Und sind genau diese Titel Kandidaten:
        | Titel |
        | B     |
        | A     |
      Und zählt die Navigation 1 offene Bewertungen

    Szenario: Unverändert gespeichert ist die Bewertung bestätigt
      Speichern bestätigt die Bewertung, auch ohne geänderten Wert. Die Werte von Hand behalten den Tag ihrer letzten
      Änderung; so zeigt die Aktienseite, wann ein Wert wirklich gesetzt wurde.

      Angenommen die zehnjährige Euro-Staatsanleihe rentiert 2,5 %
      Und in der Watchlist stehen ruhige Unternehmen zu diesen Kursen:
        | Titel | Kurs | bewertet am |
        | A     | 50   | 01.06.2025  |
      Und die Bewertung von A wird am 01.12.2026 unverändert gespeichert
      Wenn die Rangliste am 15.12.2026 erstellt wird
      Dann ist kein Titel zu prüfen
      Und tragen die Werte von Hand von A weiter den 01.06.2025
