# language: de
Funktionalität: Prüfung der Bewertungen
  Abschnitte: 7.5
  Wann eine vollständige Bewertung wieder angesehen werden muss. Verglichen werden die Vorschläge aus den Zahlen am Tag der
  Bewertung mit denen von heute; die Schwellen sind die Bandbreite (5.2): 10 % beim Rückfluss- und Gewinnniveau, ein
  Prozentpunkt beim Wachstum, dazu 5 Punkte beim Risiko aus Zahlen.

  Regel: Alter der Bewertung (7.5)

    Szenario: Eine Bewertung von vor dreizehn Monaten
      Angenommen eine Bewertung vom 01.11.2025, heute ist der 01.12.2026
      Wenn die Prüfung läuft
      Dann ist die Bewertung zu prüfen
      Und gilt sie als überfällig

    Szenario: Eine Bewertung von vor elf Monaten ohne Verschiebung
      Angenommen eine Bewertung vom 01.01.2026, heute ist der 01.12.2026
      Wenn die Prüfung läuft
      Dann ist die Bewertung nicht zu prüfen

  Regel: Verschiebung über die Bandbreite (7.5)

    Szenario: Verschiebungen innerhalb der Bandbreite
      Angenommen eine Bewertung vom 01.06.2026, heute ist der 01.12.2026
      Und die Vorschläge damals und heute sind:
        | Vorschlag         | damals | heute |
        | Rückflussniveau   | 2,00   | 2,15  |
        | Gewinnniveau      | 5,00   | 4,60  |
        | Wachstum          | 5 %    | 5,8 % |
        | Risiko aus Zahlen | 10 %   | 14 %  |
      Wenn die Prüfung läuft
      Dann ist die Bewertung nicht zu prüfen

    Szenario: Verschiebungen über die Bandbreite hinaus
      Angenommen eine Bewertung vom 01.06.2026, heute ist der 01.12.2026
      Und die Vorschläge damals und heute sind:
        | Vorschlag         | damals | heute |
        | Rückflussniveau   | 2,00   | 2,30  |
        | Gewinnniveau      | –      | 5,00  |
        | Wachstum          | 5 %    | 6,5 % |
        | Risiko aus Zahlen | 10 %   | 20 %  |
      Wenn die Prüfung läuft
      Dann ist die Bewertung zu prüfen
      Und nennt die Prüfung diese Verschiebungen:
        | Verschiebung                      |
        | Rückflussniveau 2,00 → 2,30 (+15 %) |
        | Gewinnniveau: neu                 |
        | Wachstum 5,0 % → 6,5 %            |
        | Risiko aus Zahlen 10 % → 20 %     |

  Regel: Kursrückgang (7.5)

    Szenario: Der Kurs fällt um 30 %
      Angenommen eine Bewertung vom 01.06.2026, heute ist der 01.12.2026
      Und der Kurs lag damals bei 40 und liegt heute bei 28
      Wenn die Prüfung läuft
      Dann ist die Bewertung zu prüfen
      Und meldet die Prüfung einen Kursrückgang um etwa 30 %

    Szenario: Der Kurs fällt um 20 %
      Angenommen eine Bewertung vom 01.06.2026, heute ist der 01.12.2026
      Und der Kurs lag damals bei 40 und liegt heute bei 32
      Wenn die Prüfung läuft
      Dann ist die Bewertung nicht zu prüfen

  Regel: Verschobene Gewinnschätzung (7.5)

    Szenario: Die Schätzung fällt seit der Bewertung um ein Viertel
      Die Bewertung ist 61 Tage alt; verglichen wird mit dem Stand vor 60 Tagen. Die Schätzung für das nächste Jahr stützen
      nur zwei Analysten, sie zählt nicht.

      Angenommen eine Bewertung vom 01.10.2026, heute ist der 01.12.2026
      Und die Gewinnschätzung der Analysten lautet:
        | Geschäftsjahr | Analysten | heute | vor 7 Tagen | vor 30 Tagen | vor 60 Tagen | vor 90 Tagen |
        | laufendes     | 5         | 2,25  | 2,30        | 2,60         | 3,00         | 3,10         |
        | nächstes      | 2         | 1,00  | 1,00        | 2,00         | 3,00         | 3,00         |
      Wenn die Prüfung läuft
      Dann ist die Bewertung zu prüfen
      Und meldet die Prüfung eine Verschiebung der Schätzung um etwa -25 % über 60 Tage

    Szenario: Eine Bewertung von vor fünf Tagen hat noch keinen Vergleich
      Angenommen eine Bewertung vom 26.11.2026, heute ist der 01.12.2026
      Und die Gewinnschätzung der Analysten lautet:
        | Geschäftsjahr | Analysten | heute | vor 7 Tagen | vor 30 Tagen | vor 60 Tagen | vor 90 Tagen |
        | laufendes     | 5         | 1,00  | 3,00        | 3,00         | 3,00         | 3,00         |
      Wenn die Prüfung läuft
      Dann ist die Bewertung nicht zu prüfen

  Regel: Gewinn der letzten vier Quartale (7.5)

    Szenario: Der Gewinn ist seit dem letzten Abschluss um 37 % gefallen
      Angenommen eine Bewertung vom 01.12.2026, heute ist der 15.12.2026
      Und der Gewinn der letzten vier Quartale bis 30.09.2026 ist 63, im letzten Geschäftsjahr war er 100
      Und Rückflussniveau oder Wachstum wurde zuletzt am 01.06.2026 geändert
      Wenn die Prüfung läuft
      Dann ist die Bewertung zu prüfen
      Und meldet die Prüfung einen Gewinn von etwa -37 % gegenüber dem letzten Geschäftsjahr

    Szenario: Ein um 15 % kleinerer Gewinn löst nichts aus
      Angenommen eine Bewertung vom 01.12.2026, heute ist der 15.12.2026
      Und der Gewinn der letzten vier Quartale bis 30.09.2026 ist 85, im letzten Geschäftsjahr war er 100
      Wenn die Prüfung läuft
      Dann ist die Bewertung nicht zu prüfen

    Szenario: Die zwei Rechenwege widersprechen sich
      Wie bei Unternehmen, die nur halbjährlich berichten: Die Summe der Quartale halbiert sich, Umsatz mal Marge steigt.

      Angenommen eine Bewertung vom 01.12.2026, heute ist der 15.12.2026
      Und der Gewinn der letzten vier Quartale bis 30.09.2026 ist 50, im letzten Geschäftsjahr war er 100
      Und Umsatz mal Marge ergibt dagegen 135
      Wenn die Prüfung läuft
      Dann ist die Bewertung nicht zu prüfen

    Szenario: Die Annahmen wurden nach der Meldung angepasst
      Ohne genannten Tag gilt das Quartal bis zum 30.09.2026 am 29.11.2026 als gemeldet.

      Angenommen eine Bewertung vom 01.12.2026, heute ist der 15.12.2026
      Und der Gewinn der letzten vier Quartale bis 30.09.2026 ist 63, im letzten Geschäftsjahr war er 100
      Und Rückflussniveau oder Wachstum wurde zuletzt am 01.12.2026 geändert
      Wenn die Prüfung läuft
      Dann ist die Bewertung nicht zu prüfen

    Szenario: Jemand hat die Annahmen für dieses Quartal bestätigt
      Angenommen eine Bewertung vom 01.12.2026, heute ist der 15.12.2026
      Und der Gewinn der letzten vier Quartale bis 30.09.2026 ist 63, im letzten Geschäftsjahr war er 100
      Und jemand hat bestätigt, dass die Annahmen nach dem Quartal bis 30.09.2026 weiter stimmen
      Wenn die Prüfung läuft
      Dann ist die Bewertung nicht zu prüfen
