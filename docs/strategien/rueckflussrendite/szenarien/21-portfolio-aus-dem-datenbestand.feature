# language: de
Funktionalität: Portfolio aus dem Datenbestand
  Abschnitte: 7.1, 7.3, 7.4
  Ein Portfolio rechnet wie die Portfolio-Seite: Watchlist, Bestand und Kurse kommen aus dem Datenbestand, jede Aktie bewertet
  die Strategie des Portfolios. Grundlage sind ruhige Unternehmen aus der Datengrundlage zum Kurs 40 (innere Rendite etwa 6,3 %,
  über der Hürde), alle Urteilsfaktoren mit 0 % bewertet, wo „bewertet am“ ein Datum nennt.

  Regel: Eine unvollständige Bewertung ist für sich kein Verkaufsgrund

    Szenario: Ein gehaltener Titel ohne Urteil wird erst bewertet
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und in der Watchlist stehen ruhige Unternehmen zu diesen Kursen:
        | Titel | Kurs | bewertet am |
        | A     | 40   | 01.12.2026  |
        | B     | 40   | –           |
      Und ein Portfolio im Profil "fokussiert" hält 100 Stück B und 4000 € bar
      Wenn das Portfolio am 15.12.2026 gerechnet wird
      Dann schlägt das Portfolio für B "bewerten" vor
      Und schlägt das Portfolio für A "kaufen" vor

  Regel: Ein Portfolio rechnet nach seinem Profil

    Szenario: Ein Profil, das die Strategie nicht kennt, wird ihr erstes
      Ein Portfolio aus einer früheren Version kann ein Profil nennen, das es nicht mehr gibt; es rechnet dann nach dem ersten
      Profil der Strategie, fokussiert (7.3).

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und in der Watchlist stehen ruhige Unternehmen zu diesen Kursen:
        | Titel | Kurs | bewertet am |
        | A     | 40   | 01.12.2026  |
      Und ein Portfolio im Profil "top10" hält 4000 € bar
      Wenn das Portfolio am 15.12.2026 gerechnet wird
      Dann rechnet das Portfolio nach dem Profil "fokussiert"
