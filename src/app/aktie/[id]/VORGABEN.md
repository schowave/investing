# Vorgaben: Aktienseite

Urteile des Nutzers, neueste zuerst.

- **31.12.2026 · Nicht von Hand vergleichen.** Den Vergleich mit dem Geschäftsbericht soll Gemini übernehmen. Er läuft jetzt nachts von
  selbst und auf Knopfdruck; „Selbst verglichen, stimmt“ bleibt als zweiter Weg.

- **30.12.2026 · Kein Kauf ohne bestätigte Daten.** Immer wieder tauchten Fehler in den Zahlen des Anbieters auf. Jeder Titel zeigt
  jetzt seinen Datenstand; den Abgleich mit der SEC macht die Anwendung, alles andere bestätigt man einmal selbst, danach meldet
  sie sich nur noch, wenn sich Aktienzahl oder Dividende stark ändern.

- **30.12.2026 · Stufen immer zeigen.** Ohne Vorschlag des Einstufers war „Stufen“ in der Grundlage leer, gerade dann braucht man
  sie zum Eintragen. Sie stehen jetzt bei jedem Faktor, Balken nur mit Wahrscheinlichkeiten.

- **30.12.2026 · Recherche lesbar gesetzt.** Die Recherche des Einstufers zeigte rohe Markdown-Zeichen (`###`, `**`). Sie steht
  jetzt mit Überschriften und Aufzählungen da, ganz und als Abschnitt je Faktor (`src/app/researchText.tsx`), die Quellen darunter
  mit eigener Überschrift.

- **30.12.2026 · Zahlen bei der Bewertung sehen.** Überblick, Bewertung und Zahlen zu trennen, passte nicht: Beim Bewerten braucht
  man die Zahlen. Der Reiter „Zahlen“ entfällt; die Zahlen stehen im Überblick ganz und neben der Bewertung knapp und fest (am
  Telefon hinter „Zahlen“ in der Speicherleiste). „Wer bewertet hat“ ist nach Datum sortiert, das jüngste oben.

- **29.12.2026 · Aus dem Datenvorrat bewerten, ohne dass die Ansicht springt.** Der Reiter Bewertung fehlte, erschien nach einem
  Klick auf „Zahlen“ und verschwand nach einem Klick auf ihn wieder: Die Strategie wechselte von selbst. Die Ansicht wechselt nur,
  wenn man es wählt; bewerten lässt sich jeder Titel des Datenvorrats, und Vorheriger/Nächster führt verlässlich durch die Liste.

- **21.12.2026 · Nach „Daten aktualisieren“ und dem Einstufen nicht nach oben springen, neue Daten selbst zeigen.** Die Seite
  bleibt, wo man war; solange der Lauf geht, steht oben ein Hinweis, der Knopf ist gesperrt und sagt, was läuft, und die Seite
  tauscht die Werte selbst aus, sobald sie da sind. Ist der Lauf fertig, meldet sie es unten (auch weiter unten auf der Seite
  sichtbar). Dasselbe auf der Seite „Abschlüsse aus dem Geschäftsbericht“ und beim Einstufen in Watchlist und Datenvorrat.

- **20.12.2026 · Dein Urteil als Karten.** Nach dem Vergleich zweier Entwürfe (Karten je Faktor gegen die gewohnte Tabelle
  mit Grundlage darunter) gelten die Karten, vor allem wegen des Telefons und weil sichere Vorschläge beim Abarbeiten aus dem
  Weg sind. Dazu drei Anpassungen: Die Grundlage ist nur bei offenen Faktoren mit unsicherem Vorschlag aufgeklappt, ohne
  solche nur beim ersten offenen. Ist jeder Faktor gesetzt, zeigt die Bewertung eine knappe Liste zum Prüfen, eine Zeile je
  Faktor mit geltendem Wert, Vorschlag und „weicht ab“, aufklappbar zu Feld und Grundlage. Der Hinweis „Lage selbst prüfen“
  steht an der Karte „Aktuelle Situation“, und diese steht dann nie bei den sicheren.

- **20.12.2026 · Aktienseite je Strategie.** Die Aktienseite folgt der gewählten Strategie. Gemeinsam bleiben Kopf,
  Bestandszeile, Kursverlauf und Zahlen; Kacheln und Herleitung liefert die Strategie über das Verzeichnis. Den Reiter
  Bewertung mit Urteil, Vorschlägen und Recherche hat nur die Rückflussrendite; die Dividendenrendite zeigt stattdessen, welche
  Zahlungen zählen und warum. Eine Zeile nennt den Stand nach der anderen Strategie mit Link dorthin. Gewählt nach dem
  Vergleich zweier Entwürfe: die Herleitung im Überblick neben der Dividende, ohne eigenen Reiter (Entwurf B); der Kursverlauf
  folgt darunter mit der Linie für Platz 10.

- **20.12.2026 · Speicherleiste am Desktop.** Am Desktop schaute die Tabelle zwischen der Speicherleiste und der schwebenden
  Tab-Leiste durch (Zeilen halb verdeckt). Die Speicherleiste steht am Desktop oben im Formular und klebt unter der Kopfleiste;
  am Telefon bleibt sie unten über der Tab-Leiste.

- **20.12.2026 · Bewertung mit sichtbarer Grundlage.** Je Urteilsfaktor soll einsehbar sein, auf welchen Annahmen und
  Belegen der Wert beruht (etwa bei Branche und Wettbewerbsvorteilen), intuitiv statt als Textblock. Optimiert wird für das
  Bewerten neuer Titel am Fließband; prüfen geht über dieselben Zeilen. Sichere Vorschläge (Sicherheit ab 70 %, kein Abzug)
  sind zugeklappt, was einen Abzug bringt, ist immer sichtbar. Weicht der Nutzer vom Vorschlag ab, kann er begründen (Feld
  vorbelegt mit „Vorschlag X, ich Y“, freiwillig). Verlauf je Faktor als einfache Liste in der aufgeklappten Zeile. Am Telefon
  dieselben Zeilen untereinander, der Aufbau des Risikowerts zugeklappt. Recherche nicht automatisch, aber mehrere Titel auf
  einmal mit Gemini einstufen lassen können.

- **19.12.2026 · Durchsicht der ganzen Anwendung.** Nach dem Speichern einer Bewertung ein zweiter Knopf „Speichern, weiter zu
  <nächster offener Titel>“; „Nur speichern“ bleibt. Bestand in den Portfolios über die Kennzahlen, ein „Jetzt bewerten“ im Titel,
  am Telefon die Kennzahlen straffen. Die Tab-Leiste darf die Speicherleiste nicht verdecken (am Telefon war der Knopf unsichtbar).
