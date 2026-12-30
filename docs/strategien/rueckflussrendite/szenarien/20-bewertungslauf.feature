# language: de
Funktionalität: Bewertung aus dem Datenbestand
  Abschnitte: 3.4, 3.8, 5.3, 6.1, 7.5, 10.3
  Der ganze Lauf einer Bewertung, wie ihn Rangliste, Aktienseite und Abgleich rechnen: Abschlüsse, Kurse, Splits, Wechselkurse,
  Inflationsprognosen und Eingaben von Hand kommen aus dem Datenbestand. Grundlage ist das ruhige Unternehmen aus der
  Datengrundlage (Rückflussniveau 2,00, Wachstum etwa 1,9 %). „Bewertet am“ heißt: An diesem Tag wurden alle offenen Eingaben
  von Hand gesetzt, die Urteilsfaktoren mit 0 %, und die Vorschläge dieses Tages festgehalten.

  Regel: Werte von Hand und Splits (3.8)

    Szenario: Rückflussniveau von Hand vor einem Split
      Der Wert von Hand 3,00 wurde vor dem Split gesetzt; nach dem Split im Verhältnis 2 zu 1 passt zum Kurs nur noch die Hälfte.
      Bis der nächste Abschluss zeigt, ob seine Zahlen schon bereinigt sind, gelten die Zahlen je Aktie als zweifelhaft.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das ruhige Unternehmen notiert am 01.06.2026 zu 50
      Und es wird am 01.06.2026 mit einem Rückflussniveau von 3 bewertet
      Und am 01.09.2026 teilt es seine Aktien im Verhältnis 2 zu 1
      Und das ruhige Unternehmen notiert am 14.12.2026 zu 25
      Wenn die Bewertung am 15.12.2026 aus dem Datenbestand gerechnet wird
      Dann gilt für das Rückflussniveau 1,5
      Und nennt ein Hinweis "Rückflussniveau vom 2026-06-01 um den Split vom 2026-09-01"
      Und gelten die Zahlen als zweifelhaft

    Szenario: Ohne Split bleibt der Wert von Hand
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das ruhige Unternehmen notiert am 01.06.2026 zu 50
      Und es wird am 01.06.2026 mit einem Rückflussniveau von 3 bewertet
      Wenn die Bewertung am 15.12.2026 aus dem Datenbestand gerechnet wird
      Dann gilt für das Rückflussniveau 3
      Und gelten die Zahlen nicht als zweifelhaft
      Und ist die Bewertung nicht zu prüfen

  Regel: Urteile außerhalb der Grenzen (6.1)

    Szenario: Ein gespeichertes Urteil über dem Höchstabzug zählt nicht
      Wettbewerbsvorteile ziehen höchstens 20 % ab. Ein Wert von 35 % aus einem älteren Stand macht den Faktor wieder offen.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das ruhige Unternehmen notiert am 01.06.2026 zu 50
      Und es wird am 01.06.2026 bewertet
      Und für Faktor 7 ist ein Urteil von 35 % gespeichert
      Wenn die Bewertung am 15.12.2026 aus dem Datenbestand gerechnet wird
      Dann ist die Bewertung der Aktie unvollständig
      Und nennt ein Hinweis "liegt außerhalb der Stufen und zählt nicht"

  Regel: Vergleich mit dem Tag der Bewertung (7.5)

    Szenario: Neue Abschlüsse verschieben das Rückflussniveau
      Bewertet wurde mit einer Dividende von 2,00 je Aktie. Der Abgleich bringt danach Abschlüsse, in denen sie in jedem Jahr
      1,00 beträgt: Das Rückflussniveau fällt um die Hälfte, weit über die Bandbreite von 10 %.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das ruhige Unternehmen notiert am 01.06.2026 zu 50
      Und es wird am 01.06.2026 bewertet
      Und in den Geschäftsjahren gilt:
        | Posten             | 2016 | 2017 | 2018 | 2019 | 2020 | 2021 | 2022 | 2023 | 2024 | 2025 |
        | Dividende je Aktie | 1    | 1    | 1    | 1    | 1    | 1    | 1    | 1    | 1    | 1    |
      Wenn die Bewertung am 15.12.2026 aus dem Datenbestand gerechnet wird
      Dann ist die Bewertung zu prüfen
      Und nennt die Prüfung diese Verschiebungen:
        | Verschiebung                        |
        | Rückflussniveau 2,00 → 1,00 (−50 %) |

    Szenario: Der Kurs vom Tag der Bewertung wird um den Split bereinigt
      Vor dem Split stand der Kurs bei 50, nach dem Split im Verhältnis 2 zu 1 entspricht das 25. Ein Kurs von 20 ist 20 %
      darunter, weniger als die Schwelle von 25 %; ohne Bereinigung sähe der Split wie ein Sturz um 60 % aus.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das ruhige Unternehmen notiert am 01.06.2026 zu 50
      Und es wird am 01.06.2026 bewertet
      Und am 01.09.2026 teilt es seine Aktien im Verhältnis 2 zu 1
      Und das ruhige Unternehmen notiert am 14.12.2026 zu 20
      Wenn die Bewertung am 15.12.2026 aus dem Datenbestand gerechnet wird
      Dann ist die Bewertung nicht zu prüfen

    Szenario: Ein Sturz nach dem Split löst die Prüfung aus
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das ruhige Unternehmen notiert am 01.06.2026 zu 50
      Und es wird am 01.06.2026 bewertet
      Und am 01.09.2026 teilt es seine Aktien im Verhältnis 2 zu 1
      Und das ruhige Unternehmen notiert am 14.12.2026 zu 15
      Wenn die Bewertung am 15.12.2026 aus dem Datenbestand gerechnet wird
      Dann ist die Bewertung zu prüfen
      Und meldet die Prüfung einen Kursrückgang um etwa 40 %

  Regel: Inflationsprognose für Fremdwährungen (5.3)

    Szenario: Bericht in US-Dollar mit Prognose
      Die Prognose für den Euro ist 2 %, für den US-Dollar 3 %: Der Inflationsabstand von einem Punkt geht von der Rendite ab.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das ruhige Unternehmen berichtet in USD
      Und die Inflationsprognose beträgt für EUR 2 %
      Und die Inflationsprognose beträgt für USD 3 %
      Und das ruhige Unternehmen notiert am 14.12.2026 zu 50
      Wenn die Bewertung am 15.12.2026 aus dem Datenbestand gerechnet wird
      Dann beträgt der Inflationsabstand 1 %
      Und beträgt die innere Rendite in der Berichtswährung etwa 5,3 %
      Und beträgt die vergleichbare innere Rendite etwa 4,3 %

    Szenario: Bericht in US-Dollar ohne Prognose
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das ruhige Unternehmen berichtet in USD
      Und das ruhige Unternehmen notiert am 14.12.2026 zu 50
      Wenn die Bewertung am 15.12.2026 aus dem Datenbestand gerechnet wird
      Dann beträgt der Inflationsabstand 0 %
      Und nennt ein Hinweis "Keine Inflationsprognose für USD"

  Regel: Zahlen, die nicht zum Kurs passen (10.3)

    Szenario: Der Rückfluss ist mehr als 30 % des Kurses
      Rückflussniveau 2,00 bei einem Kurs von 6 sind 33 %, mehr als `plausibilitaet.rueckfluss` (10.3).

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das ruhige Unternehmen notiert am 14.12.2026 zu 6
      Wenn die Bewertung am 15.12.2026 aus dem Datenbestand gerechnet wird
      Dann gelten die Zahlen als zweifelhaft: "Rückfluss ist 33 % des Kurses."

    Szenario: Der Kurs ist weniger als das Zweifache des Gewinnniveaus
      Bei einem Kurs von 10 ist der Rückfluss 20 % des Kurses, aber das Gewinnniveau 5,90 steht für weniger als das
      Zweifache (`plausibilitaet.kurs_gewinn`, 10.3).

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das ruhige Unternehmen notiert am 14.12.2026 zu 10
      Wenn die Bewertung am 15.12.2026 aus dem Datenbestand gerechnet wird
      Dann gelten die Zahlen als zweifelhaft: "Kurs ist nur das 1,7-Fache des Gewinnniveaus."

    Szenario: Der Titel verbrieft nur einen Bruchteil der Aktie aus den Abschlüssen
      Wie der Partizipationsschein von Lindt & Sprüngli: Die Abschlüsse rechnen je Namenaktie (Dividende 2,00), der Titel
      zahlt ein Zehntel davon und notiert zu einem Zehntel. Rückfluss (10 % des Kurses) und Kurs-Gewinn-Verhältnis (3,4)
      liegen in den Grenzen, aber die Abschlüsse weisen mehr als das Dreifache der gezahlten Dividende aus
      (`plausibilitaet.dividende`, 10.3).

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das ruhige Unternehmen notiert am 14.12.2026 zu 20
      Und das ruhige Unternehmen zahlte von 2016 bis 2025 jedes Jahr eine Dividende von 0,2
      Wenn die Bewertung am 15.12.2026 aus dem Datenbestand gerechnet wird
      Dann gelten die Zahlen als zweifelhaft: "Dividende je Aktie laut Abschluss 2025 ist das 10,0-Fache der gezahlten: Der Titel verbrieft offenbar nur einen Bruchteil der Aktie, auf die sich die Abschlüsse beziehen."

    Szenario: Eine etwas höhere Dividende im Abschluss ist kein Bruchteil
      Mit Sonderzahlungen oder einer Erhöhung im Jahr weichen Abschluss und Zahlungen ab, aber nicht um das Dreifache.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das ruhige Unternehmen notiert am 14.12.2026 zu 50
      Und das ruhige Unternehmen zahlte von 2016 bis 2025 jedes Jahr eine Dividende von 0,8
      Wenn die Bewertung am 15.12.2026 aus dem Datenbestand gerechnet wird
      Dann gelten die Zahlen nicht als zweifelhaft

    Szenario: Ein Split nach dem Ende des Geschäftsjahrs, noch im selben Kalenderjahr
      Wie bei Sandisk: Das Geschäftsjahr endet im Juni, der Split folgt im November. Dass die Aktienzahl von 2024 auf 2025 gleich
      blieb, sagt über ihn nichts; beide Abschlüsse sind von vorher.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das ruhige Unternehmen notiert am 14.12.2025 zu 40
      Und der Anbieter kennt das Quartal bis 30.09.2025 und einen Börsenwert von 100 Aktien, der letzte Abschluss endet am 30.06.2025
      Und am 20.11.2025 teilt es seine Aktien im Verhältnis 8 zu 1
      Wenn die Bewertung am 15.12.2025 aus dem Datenbestand gerechnet wird
      Dann gelten die Zahlen als zweifelhaft
      Und nennt ein Hinweis "Aktiensplit vom 2025-11-20"

    Szenario: Ein Quartal nach dem Split belegt, dass die Abschlüsse bereinigt sind
      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das ruhige Unternehmen notiert am 14.12.2025 zu 40
      Und der Anbieter kennt das Quartal bis 30.09.2025 und einen Börsenwert von 100 Aktien, der letzte Abschluss endet am 30.06.2025
      Und am 01.08.2025 teilt es seine Aktien im Verhältnis 8 zu 1
      Wenn die Bewertung am 15.12.2025 aus dem Datenbestand gerechnet wird
      Dann gelten die Zahlen nicht als zweifelhaft

    Szenario: Die Aktienzahl im Abschluss passt nicht zur Notiz
      Der Börsenwert steht für 2.000 Stück, der Abschluss nennt 100: ein Hinterlegungsschein, eine Fusion seit dem Abschluss oder
      ein Datenfehler (`plausibilitaet.stueckzahl`, 10.3).

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das ruhige Unternehmen notiert am 14.12.2026 zu 40
      Und der Anbieter kennt das Quartal bis 30.09.2026 und einen Börsenwert von 2000 Aktien, der letzte Abschluss endet am 31.12.2025
      Wenn die Bewertung am 15.12.2026 aus dem Datenbestand gerechnet wird
      Dann gelten die Zahlen als zweifelhaft: "Aktienzahl im Abschluss 2025 weicht um den Faktor 20,0 von der Notiz ab: Der Titel verbrieft offenbar eine andere Einheit, oder eine der Zahlen ist falsch."

    Szenario: Wer die Zahlen mit dem Geschäftsbericht verglichen hat, hebt beide Widersprüche auf
      Aktienzahl und Dividende weichen um das Zwanzigfache ab, der Geschäftsbericht nennt aber dieselben Werte wie der Abschluss.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das ruhige Unternehmen notiert am 14.12.2026 zu 40
      Und das ruhige Unternehmen zahlte von 2016 bis 2025 jedes Jahr eine Dividende von 0,1
      Und der Anbieter kennt das Quartal bis 30.09.2026 und einen Börsenwert von 2000 Aktien, der letzte Abschluss endet am 31.12.2025
      Und am 15.12.2026 bestätigt jemand die Zahlen mit dem Geschäftsbericht
      Wenn die Bewertung am 15.12.2026 aus dem Datenbestand gerechnet wird
      Dann gelten die Zahlen nicht als zweifelhaft

    Szenario: Gemini findet im Geschäftsbericht einen Schein über zwanzig Aktien
      Der Bericht zählt Aktien, der Abschluss des Anbieters Scheine; umgerechnet stimmen beide. Damit ist geklärt, warum der
      Börsenwert für eine andere Stückzahl steht.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das ruhige Unternehmen notiert am 14.12.2026 zu 40
      Und der Anbieter kennt das Quartal bis 30.09.2026 und einen Börsenwert von 2000 Aktien, der letzte Abschluss endet am 31.12.2025
      Und am 15.12.2026 findet Gemini im Geschäftsbericht umgerechnet dieselben Zahlen, je Schein 20 Aktien
      Wenn die Bewertung am 15.12.2026 aus dem Datenbestand gerechnet wird
      Dann gelten die Zahlen nicht als zweifelhaft

    Szenario: Ohne Schein klärt der Geschäftsbericht die Aktienzahl nicht
      Der Bericht bestätigt den Abschluss, aber warum die Notiz für zwanzigmal so viele Aktien steht, bleibt offen, etwa nach einer
      Fusion.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das ruhige Unternehmen notiert am 14.12.2026 zu 40
      Und der Anbieter kennt das Quartal bis 30.09.2026 und einen Börsenwert von 2000 Aktien, der letzte Abschluss endet am 31.12.2025
      Und am 15.12.2026 findet Gemini im Geschäftsbericht umgerechnet dieselben Zahlen, je Schein 1 Aktien
      Wenn die Bewertung am 15.12.2026 aus dem Datenbestand gerechnet wird
      Dann gelten die Zahlen als zweifelhaft

    Szenario: Ein Rückflussniveau von Hand hebt die Grenzen auf
      Wer das Rückflussniveau setzt, hat Kurs und Zahlen angesehen; ein sehr niedriger Kurs kann echt sein.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das ruhige Unternehmen notiert am 01.06.2026 zu 6
      Und es wird am 01.06.2026 mit einem Rückflussniveau von 2 bewertet
      Wenn die Bewertung am 15.12.2026 aus dem Datenbestand gerechnet wird
      Dann gelten die Zahlen nicht als zweifelhaft

  Regel: Prüfung aus der gespeicherten Antwort (7.5)

    Szenario: Der Gewinn bricht nach der Bewertung ein
      Das Rückflussniveau ist von Hand gesetzt und folgt den Zahlen nicht mehr; die Prüfung meldet den Einbruch.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das ruhige Unternehmen notiert am 01.06.2026 zu 40
      Und es wird am 01.06.2026 mit einem Rückflussniveau von 2 bewertet
      Und der Anbieter meldet je Quartal 150 Gewinn bis 30.09.2026, im Geschäftsjahr bis 31.12.2025 waren es 1000
      Wenn die Bewertung am 15.12.2026 aus dem Datenbestand gerechnet wird
      Dann ist die Bewertung zu prüfen
      Und meldet die Prüfung einen Gewinn von etwa -40 % gegenüber dem letzten Geschäftsjahr

  Regel: Nur regelmäßige Dividenden (3.4)

    Szenario: Eine Sonderdividende hebt das Dividendenniveau nicht
      Gezählt wird die regelmäßige Dividende je Geschäftsjahr (3.4). Mit der Sonderdividende von 5,00 wäre die letzte Dividende
      7,00 und, weil nie gekürzt, das Dividendenniveau.

      Angenommen ein ruhiges Unternehmen mit 10 Geschäftsjahren
      Und das ruhige Unternehmen notiert am 14.12.2026 zu 50
      Und das ruhige Unternehmen zahlte von 2016 bis 2025 jedes Jahr eine Dividende von 2
      Und am 15.11.2025 zahlte es eine Sonderdividende von 5
      Wenn die Bewertung am 15.12.2026 aus dem Datenbestand gerechnet wird
      Dann beträgt das Dividendenniveau 2
