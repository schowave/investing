# Vorgaben: Rahmen der Anwendung (Navigation, Kopfleiste)

Urteile des Nutzers zum Rahmen aller Seiten (`layout.tsx`, `nav.tsx`, `icons.tsx`) und zur Rangliste (`page.tsx`), neueste zuerst.

- **30.12.2026 · Übersichtliche Seiten statt eines geführten Tages.** Ein Entwurf „Heute“, der durch den Tag führt, ist verworfen:
  Stattdessen sollen die vorhandenen Seiten übersichtlicher werden und ihre Daten und Knöpfe direkt zeigen. Vorschläge aller
  Portfolios stehen mit ihren Knöpfen in der Übersicht „Portfolios“. Die Klickstrecken des Alltags prüft `mise run ui:alltag`.

- **30.12.2026 · Am Rechner ein richtiges Menü.** Auf dem Desktop soll es vernünftige Menüs geben, nicht die Ansicht vom Handy:
  Menüleiste oben mit Aufklappmenüs, die schwebende Tab-Leiste fällt dort weg. Am Telefon bleibt sie. Ersetzt für den Rechner
  „iPhone-Entwurf“ vom 19.12.2026; eine Seitenleiste gibt es weiter nicht.

- **21.12.2026 · Kästchenspalte am iPhone schmal.** Die Spalte mit den Häkchen war viel zu breit und wurde erst beim seitlichen
  Scrollen schmal (die Regel für die Namensspalte traf auch sie). Sie ist am Telefon fest 36 px breit, vor und nach dem Scrollen.

- **21.12.2026 · Feste Regeln, gegen die jede Seite geprüft wird.** Aus den Beschwerden der letzten Tage abgeleitet und mit
  `mise run ui:audit` in beiden Größen geprüft: negative Zahlen mit „−“, Zahlen mit Komma, am Telefon kein seitlicher
  Überlauf, Eingabefelder mit 16 px (sonst zoomt Safari), Knöpfe und Felder 44 px hoch, alles Antippbare mindestens 24 px,
  sichtbare Textblöcke höchstens 140 Zeichen. Die Kästchen der Listen treffen mit der ganzen Fläche drumherum; Erklärungen
  öffnen am Telefon über die volle Breite. Oben zählt „Watchlist mit N Titeln“ die gewählte Strategie.

- **21.12.2026 · Texte auf das Wesentliche.** Auf allen Seiten weniger Text: sichtbar bleiben Zahlen, Stand, Befunde,
  Fehler, Hinweise mit einer Handlung und Feldhinweise, ohne die man falsch ausfüllt, jeweils so kurz wie möglich (Stichwort
  statt Satz). Was Überschrift, Spalte oder Knopf schon sagt, fällt weg; Erklärungen stehen hinter dem „?“ der Karte.

- **21.12.2026 · Alle Tabellen am iPhone flach.** Die Tabellen sahen am Telefon nicht dafür gemacht aus: Kurze Werte
  („Depot bei der comdirect“, Daten, Beträge) brachen über drei Zeilen um. Am Telefon brechen Zellen nicht mehr um, die Tabelle
  scrollt seitlich, und nur der Name links darf zwei Zeilen haben (darunter das Symbol); Zellen mit Sätzen (Grund, Begründung,
  Fundstelle) tragen `wrap`, Tabellen in Dokumenten brechen weiter um. Kurzbeschreibungen, Region, Branche und Lauf-Nummern
  stehen am Telefon nicht in den Zeilen. Eingabetabellen der Bewertung, die ohnehin passen, tragen `fits`.

- **21.12.2026 · Oben sparsam, Erklärungen hinter einem Fragezeichen.** Die Texte unter den Überschriften wirkten zu voll. Oben
  steht nur, was sich ändert (Zahlen, Stand, Anmeldung); was eine Seite oder ein Abschnitt erklärt, liegt hinter einem „?“ neben
  der Überschrift (`help.tsx`). Im Datenvorrat bleiben Überschrift und Knöpfe zum Einstufen stehen, wenn die Tabelle seitlich
  scrollt.

- **21.12.2026 · Watchlist am iPhone wie der Datenvorrat.** Kästchen und Name bleiben beim seitlichen Scrollen stehen, der Name
  höchstens zweizeilig, darunter nur das Symbol; Branche und Region nur am Rechner. Am Telefon steht unter „Stand“ nur das Datum
  und unter der Rendite „Währung −4,3 %“ statt „nach 4,3 % Währungsabzug“, damit die Rendite beim Öffnen ganz zu sehen ist.

- **21.12.2026 · Menü oben rechts.** Hinter einem Personensymbol: Name, Rolle, Läufe, Strategiewahl, Abgleich, Konto, Nutzer,
  „Was ist neu“ und Version. Am Telefon öffnet die Lupe nur die Suche; die gewählte Strategie steht unter dem Namen der Anwendung.

- **20.12.2026 · Dieselbe Watchlist für jede Strategie.** Die Funktionen sollen bei allen Strategien gleich funktionieren,
  damit eine weitere leicht hinzukommt. Eine Seite für alle: Befund, Kennzahlenzeile, Ausmisten, Punkt für offene Bewertungen,
  „Titel aufnehmen“, Hinweis auf den Abgleich und die Spalte „Ziel“. Was nur eine Strategie hat (bei der Rückflussrendite
  Bandbreite, KGV, Limit, Stand, Einstufen), ist ihre Erweiterung in `watchlistView.tsx`.

- **20.12.2026 · Watchlist je Strategie.** Die gemeinsame Watchlist passte nicht: was die Rückflussrendite aussortiert, kann
  für die Dividendenrendite Kandidat sein. Gewählt: jede Strategie hat ihre eigene; Aufnehmen, Entfernen und Ausmisten wirken
  nur auf die gewählte. Die bisherige Liste wurde in jede Strategie kopiert. Der Hinweis auf gehaltene Titel außerhalb der
  Watchlist klappt auf (zu Beginn nur die Zahl); aufgeklappt hat jeder Titel „Aufnehmen“, daneben steht „Alle aufnehmen“. Ersetzt den Satz „Die Watchlist bleibt für alle
  Strategien dieselbe“ der Vorgabe „Überblick über Watchlist und Bestand“.

- **20.12.2026 · Sehen, dass eingestuft wird.** Nach „Auswahl mit Gemini einstufen“ soll an jedem gewählten Titel ein Spinner
  laufen und danach ein Symbol am Namen zeigen, dass ein neuer Vorschlag vorliegt; im Datenvorrat und auf der Watchlist.

- **20.12.2026 · Gewählte Strategie am Telefon sichtbar.** In der zugeklappten Kopfleiste stand nur „Suche und Strategie“;
  welche Strategie gilt, sah man erst nach dem Öffnen. Jetzt steht dort die gewählte Strategie als Pille mit Pfeil und eine
  Lupe für die Suche; ein Tipp darauf öffnet das Menü wie bisher.

- **20.12.2026 · Überblick über Watchlist und Bestand.** Auf der Watchlist ein Merker „im Bestand“ und ein Hinweis, wenn ein
  gehaltener Titel nicht auf ihr steht; im Datenvorrat Merker „Watchlist“ und „im Bestand“ und ein Filter auf Titel außerhalb
  der Watchlist. Die Watchlist bleibt für alle Strategien dieselbe (fairer Vergleich), jede Strategie hat ihre eigene
  Rangliste.

- **20.12.2026 · Zu tun als Punkt in der Zeile.** Oben auf der Watchlist soll nicht stehen, dass etwas zu bewerten ist: Knopf
  „… bewerten“ und der Satz „… zu prüfen“ fallen weg. Stattdessen ein kleiner Punkt vor dem Namen jeder Aktie, bei der die
  Bewertung offen oder zu prüfen ist.

- **20.12.2026 · Seite heißt Watchlist.** „Rangliste“ machte nicht klar, dass hier die Titel stehen, aus denen das Portfolio
  wählt. „Kandidaten“ verworfen, weil auch Ausgeschlossene und offene Titel darauf stehen; gewählt: Watchlist (Tab, Überschrift,
  Rücksprünge, Glossar). „Rangliste“ bleibt der Begriff für die Reihenfolge einer Strategie.

- **20.12.2026 · Rangliste ausmisten.** Die Watchlist soll sich aufräumen lassen. Gefragt, ob leeren oder ausmisten: ausmisten,
  mit einer Leiste über der Tabelle statt des Knopfs unter allen Zeilen. Ganz leeren würde die Zielportfolios leeren.

- **20.12.2026 · Übergänge am iPhone.** Die App soll sich beim Wechsel der Seite flink anfühlen. Umgesetzt: Platzhalter in
  der Form der Seite (`loading.tsx`, `skeleton.tsx`: Tabelle, Aktienseite, Text), die erst nach 120 ms erscheinen; am getippten
  Ziel der Tab-Leiste, an Reitern und Wahlknöpfen sofort ein Zeichen (`linkPending.tsx`), der alte Inhalt unter den Reitern tritt
  zurück, bis der neue da ist. Die Rangliste rechnet schneller, weil die Rohantworten von EODHD nicht mehr bei jedem Aufruf
  entpackt werden.

- **19.12.2026 · Durchsicht der ganzen Anwendung.** Rangliste: „Jetzt abgleichen“ weg (steht in der Kopfleiste); am Telefon die
  Kennzahlen als eine Zeile, damit die Liste beim Öffnen sichtbar ist; am Rechner bleiben die Karten. „Titel aufnehmen“ öffnet
  das Eingabefeld im Datenvorrat direkt. Leisten am unteren Rand liegen über der Tab-Leiste, nicht darunter.

- **19.12.2026 · iPhone-Entwurf.** Im Browser soll die Anwendung aussehen wie auf dem iPhone, mit Symbolen. Von zwei Entwürfen
  (A: Seitenleiste wie auf dem iPad, B: wie am Telefon) gewählt: B. Am Rechner eine durchscheinende Kopfleiste mit App-Symbol,
  Strategie als Segmentschalter, Suche und Abgleich; die vier Hauptziele als schwebende Tab-Leiste unten in der Mitte, Symbol
  über dem Wort, Zähler als rotes Abzeichen. Keine Seitenleiste mehr.
