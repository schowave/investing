# language: de
Funktionalität: Portfolio aus dem Datenbestand
  Abschnitte: 7.1, 7.2, 7.3, 7.4
  Ein Portfolio rechnet wie die Portfolio-Seite: Watchlist, Bestand und Kurse kommen aus dem Datenbestand, jede Aktie bewertet
  die Strategie des Portfolios. Grundlage sind ruhige Unternehmen aus der Datengrundlage zum Kurs 40 (innere Rendite etwa 6,3 %,
  über der Hürde), alle Urteilsfaktoren mit 0 % bewertet, wo „bewertet am“ ein Datum nennt.

  Regel: Unvollständige Bewertung gehaltener Titel (7.1, 7.4)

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

  Regel: Zweifelhafte Zahlen (7.1, 7.4)

    Szenario: Passen Zahlen und Kurs nicht zusammen, wird nicht gekauft und nicht verkauft
      Zum Kurs 5 wäre der jährliche Rückfluss fast der halbe Kurs: eher eine falsche Stückelung als eine Gelegenheit. B wird
      nicht gekauft; C bleibt im Bestand, bis jemand die Zahlen geprüft hat.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und in der Watchlist stehen ruhige Unternehmen zu diesen Kursen:
        | Titel | Kurs | bewertet am |
        | A     | 40   | 01.12.2026  |
        | B     | 5    | 01.12.2026  |
        | C     | 5    | 01.12.2026  |
      Und ein Portfolio im Profil "fokussiert" hält 100 Stück C und 4000 € bar
      Wenn das Portfolio am 15.12.2026 gerechnet wird
      Dann schlägt das Portfolio für A "kaufen" vor
      Und kommt B im Portfolio nicht vor
      Und schlägt das Portfolio für C "prüfen" vor

  Regel: Stehende Positionen belegen ihren Anteil (7.2, 7.4)

    Szenario: Die Käufe kosten nicht mehr, als Geld da ist
      Titel I ist die Hälfte des Portfolios und noch nicht bewertet, also bleibt er stehen. Verteilt wird nur die andere Hälfte.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und in der Watchlist stehen ruhige Unternehmen zu diesen Kursen:
        | Titel | Kurs | bewertet am |
        | A     | 40   | 01.12.2026  |
        | B     | 40   | 01.12.2026  |
        | C     | 40   | 01.12.2026  |
        | D     | 40   | 01.12.2026  |
        | E     | 40   | 01.12.2026  |
        | F     | 40   | 01.12.2026  |
        | G     | 40   | 01.12.2026  |
        | H     | 40   | 01.12.2026  |
        | I     | 40   | –           |
      Und ein Portfolio im Profil "fokussiert" hält 100 Stück I und 4000 € bar
      Wenn das Portfolio am 15.12.2026 gerechnet wird
      Dann schlägt das Portfolio für I "bewerten" vor
      Und kosten die vorgeschlagenen Käufe zusammen 4000 €

  Regel: Profil des Portfolios (7.3)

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

  Regel: Kein Kauf ohne bestätigte Daten (7.1)

    Szenario: Ein Kandidat ohne Bestätigung wird übergangen
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und in der Watchlist stehen ruhige Unternehmen zu diesen Kursen:
        | Titel | Kurs | bewertet am |
        | A     | 40   | 01.12.2026  |
        | B     | 38   | 01.12.2026  |
      Und die Daten von B hat niemand bestätigt
      Und ein Portfolio im Profil "fokussiert" hält 4000 € bar
      Wenn das Portfolio am 15.12.2026 gerechnet wird
      Dann schlägt das Portfolio für A "kaufen" vor
      Und kommt B im Portfolio nicht vor
      Und nennt das Portfolio als nicht bestätigt: "B"

    Szenario: Ein gehaltener Titel ohne Bestätigung wird nicht aufgestockt
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und in der Watchlist stehen ruhige Unternehmen zu diesen Kursen:
        | Titel | Kurs | bewertet am |
        | B     | 40   | 01.12.2026  |
      Und die Daten von B hat niemand bestätigt
      Und ein Portfolio im Profil "fokussiert" hält 1 Stück B und 4000 € bar
      Wenn das Portfolio am 15.12.2026 gerechnet wird
      Dann hebt das Portfolio B mit dem Grund "Daten nicht bestätigt, kein Zukauf" nicht an
      Und nennt das Portfolio als nicht bestätigt: "B"

    Szenario: Verkauft wird auch ohne Bestätigung
      Zum Kurs 400 liegt die innere Rendite unter der Hürde.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und in der Watchlist stehen ruhige Unternehmen zu diesen Kursen:
        | Titel | Kurs | bewertet am |
        | B     | 400  | 01.12.2026  |
      Und die Daten von B hat niemand bestätigt
      Und ein Portfolio im Profil "fokussiert" hält 10 Stück B und 0 € bar
      Wenn das Portfolio am 15.12.2026 gerechnet wird
      Dann schlägt das Portfolio für B "verkaufen" vor
