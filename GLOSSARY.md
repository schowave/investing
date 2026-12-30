# investing

Bewertung von Dividendenaktien und Abgleich der eigenen Bestände mit dem Zielportfolio, das die Strategie ableitet.

## Nutzer

**Nutzer**:
Eine Person, die sich über Cloudflare Access mit ihrem Google-Konto anmeldet; ihr gehören ihre Portfolios, Watchlists und Zugangsdaten,
den Datenstamm, die Strategien und die Bewertungen teilt sie mit allen. Angelegt beim ersten Besuch.
_Avoid_: Benutzer, Konto, Mandant

**Verwalter**:
Ein Nutzer, dessen Adresse in `ADMIN_EMAILS` steht; er pflegt Datenvorrat, Abgleich, Bewertungen und Strategie-Dokumente und
kann einen anderen Nutzer ansehen.
_Avoid_: Admin, Administrator

**Ansehen**:
Der Verwalter sieht die Anwendung, wie ein anderer Nutzer sie sieht, ohne etwas ändern zu können; jedes Ansehen steht auf der
Seite „Konto“ des Nutzers.
_Avoid_: Impersonieren, simulieren

**Eigener Wert**:
Ein Wert von Hand in der Bewertung eines Titels (Rückflussniveau, Wachstum, Risiko- oder Urteilsfaktor), den ein Nutzer für sich
statt des gemeinsamen setzt; er gilt nur in seiner Watchlist, auf seiner Aktienseite und in seinen Portfolios.
_Avoid_: Override, persönliche Bewertung

**Kontingent**:
Wie viele Läufe ein Nutzer, der nicht Verwalter ist, im Kalendermonat anstoßen darf; ein Lauf ist ein eingestufter Titel. Mehr
erfragt er auf der Seite „Konto“, der Verwalter gibt frei.
_Avoid_: Limit, Quote, Budget

**Zugangsdaten**:
Was ein Nutzer bei comdirect (Client-ID, Client-Secret, Zugangsnummer) oder wikifolio (Client- und User-API-Key) für den Abruf
seines Bestands braucht; jeder hinterlegt seine eigenen, verschlüsselt, angezeigt werden sie nie. PIN und TAN gehören nicht
dazu, die gibt er bei jedem Abruf ein.
_Avoid_: Credentials, Login, Passwort

## Strategien

**Strategie**:
Eine eigenständige Methode, die aus dem gemeinsamen Datenstamm eine eigene Rangliste und ein eigenes Zielportfolio ableitet; sie hat ihr eigenes Strategiedokument, ihre eigene Version und ihre eigenen Profile. Die erste ist die _Rückflussrendite_.
_Avoid_: Sicht, Modell, Ansatz

**Szenario**:
Ein Beispiel in Gherkin (Angenommen, Wenn, Dann), das eine Regel einer Strategie an festen Zahlen zeigt und als Test läuft; mehrere zu einem Thema bilden eine _Funktionalität_. Nicht zu verwechseln mit den drei _Fällen_ der Bandbreite (vorsichtig, Basis, optimistisch).
_Avoid_: Testfall, Feature

**Rückmeldung**:
Das Urteil eines Lesers zu einem Szenario („passt“, „passt nicht“) oder zu einem Thema (ein Szenario fehlt), mit Begründung; sie bleibt offen, bis sie eingearbeitet und beantwortet ist (übernommen, abgelehnt, beantwortet).
_Avoid_: Feedback, Kommentar, Ticket

**Musterportfolio**:
Ein Portfolio ohne echtes Geld, das ab seinem Anlegen den Vorschlägen seiner Strategie selbsttätig folgt, damit sich Strategien im Lauf nebeneinander zeigen; eine der Arten des Portfolios.
_Avoid_: Simulation, Papierdepot, Testdepot

## Aktien

**Watchlist**:
Die Titel, die ein Nutzer für eine Strategie beobachtet und aus denen deren Zielportfolio gewählt wird; jeder Nutzer hat je
Strategie seine eigene. Auch die Seite (`/`), die die Watchlist der gewählten Strategie in der Reihenfolge der Rangliste zeigt, mit den
Kandidaten fürs Portfolio. Der tägliche Einstieg.

**Rangliste**:
Die Reihenfolge der Watchlist nach der Kennzahl einer Strategie (bei der Rückflussrendite: innere Rendite). Jede Strategie
hat ihre eigene; die Seite, die sie zeigt, heißt Watchlist.
_Avoid_: Rangliste als Name der Seite

**Datenvorrat**:
Alle Titel mit gespeicherten Daten, auf der Watchlist oder nicht; der Ort zum Stöbern und Aufnehmen.
_Avoid_: Universum, Screener

**Aktienseite**:
Die eine Seite eines Titels mit Bewertung, innerer Rendite und den Diagrammen seiner Kurse, Dividenden und Abschlüsse.
_Avoid_: Analyse-Seite, Detailseite

## Bestände

**Portfolio**:
Ein Bestand aus Aktien und Bargeld, den die Anwendung mit seinem Zielportfolio vergleicht; jedes Portfolio gehört genau einem Nutzer und hat genau eine Strategie und genau ein Profil dieser Strategie.
_Avoid_: Konto

**Depot**:
Ein Portfolio bei einer Bank, dessen Bestand von Hand gepflegt oder auf Knopfdruck aus der Bank übernommen wird (heute: das Depot bei der comdirect).

**Eigenes Wikifolio**:
Ein Portfolio, das als Wikifolio des Nutzers bei wikifolio.com geführt wird; seine Art des Portfolios ist _eigenes Wikifolio_.
_Avoid_: Wikifolio (ohne Zusatz)

**Vorbild-Wikifolios**:
Die Wikifolios des Buchautors, die nur als Referenz für Profile und Strategie dienen und nicht verwaltet werden.
_Avoid_: Wikifolio (ohne Zusatz)

**Art des Portfolios**:
Woher ein Portfolio seine Ist-Positionen bezieht, gewählt beim Anlegen: _Depot bei der comdirect_ (Übernahme auf Knopfdruck), _eigenes Wikifolio_ (Abgleich, sobald Symbol und Schlüssel da sind), _von Hand_ oder _Musterportfolio_ (folgt den Vorschlägen selbst).
_Avoid_: Bestandsquelle, Typ

**Profil**:
Eine Ausprägung einer Strategie für Positionsgrößen und Tausch; bei der Rückflussrendite _fokussiert_ (etwa 6 bis 12 Titel) oder _global_ (etwa 20 bis 25).

**Handelbar**:
Ein Titel ist in einem Portfolio handelbar, wenn es ihn nach seiner Art des Portfolios kaufen kann; bei einem Eigenen Wikifolio entscheidet dessen Anlageuniversum.

**Titelwunsch**:
Ein Titel, den ein Nutzer im Datenvorrat vermisst und den der Verwalter aufnimmt oder ablehnt.
_Avoid_: Anfrage (das ist die nach mehr Läufen)

## Handeln

**Datenstand**:
Wie belastbar die Abschlüsse eines Titels sind: _bestätigt_ (SEC oder Geschäftsbericht stimmen überein, verglichen von der Anwendung oder von Hand), _unbestätigt_ oder
_widersprüchlich_ (eine Gegenprobe schlägt an). Gekauft wird nur, was bestätigt ist.
_Avoid_: Datenqualität, verifiziert

**Vorschlag**:
Eine Gewichtsänderung eines Titels, die die Anwendung aus Ist-Bestand und Zielportfolio ableitet (kaufen oder verkaufen).
_Avoid_: Empfehlung, Signal

**Orderzettel**:
Was der Nutzer zum Eingeben einer Order braucht, aus einem Vorschlag berechnet: ISIN, Stückzahl, Kurs mit Tag, geschätzte
Gebühr; aufgeklappt in der Liste „Zu tun“ des Portfolios.
_Avoid_: Entwurf, Orderliste

**Order**:
Ein Kauf oder Verkauf, den der Nutzer bei seiner Bank oder bei wikifolio eingegeben hat; die Anwendung gibt keine Orders auf.
_Avoid_: Trade, Auftrag

**Orderprotokoll**:
Was der Nutzer mit den Vorschlägen eines Portfolios gemacht hat: _ausgeführt_ (mit Stückzahl, Kurs und Gebühr) oder _übergangen_
(mit Grund), dazu Kennzahl, Rang und Version der Strategie in diesem Moment.
_Avoid_: Handelshistorie
