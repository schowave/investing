# Vorgaben: Rahmen der Anwendung (Navigation, Kopfleiste)

Urteile des Nutzers zum Rahmen aller Seiten (`layout.tsx`, `nav.tsx`, `icons.tsx`) und zur Rangliste (`page.tsx`), neueste zuerst.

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
