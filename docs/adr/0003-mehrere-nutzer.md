# Mehrere Nutzer: Identität aus Cloudflare Access, gemeinsamer Datenstamm, eigene Bestände

Weitere Personen sollen die Anwendung mit ihren eigenen Portfolios und Watchlists nutzen, auf demselben Datenstamm und
denselben Strategien. Damit ersetzt diese Entscheidung den Satz „die Anwendung verwaltet keine Benutzer“ aus ADR 0001; die
Anmeldung selbst bleibt bei Cloudflare Access.

- **Wer:** eine feste Liste von Google-Konten, gepflegt in der Access-Anwendung `investing`. Die Anwendung lädt niemanden ein.
- **Identität:** Die Anwendung prüft bei jeder Anfrage das signierte Token von Access (`Cf-Access-Jwt-Assertion`) gegen die
  öffentlichen Schlüssel des Cloudflare-Teams (`CF_ACCESS_TEAM_DOMAIN`) und die Kennung der Access-Anwendung (`CF_ACCESS_AUD`),
  nimmt daraus die E-Mail-Adresse und legt beim ersten Besuch einen Nutzer an. Ohne gültiges Token zeigt sie nichts außer
  `/healthz`; ein direkter Aufruf des LXC im Heimnetz kommt damit nicht mehr an Daten. Lokal (`mise run dev`) gilt ein fester
  Nutzer aus `.env.local` (`INVESTING_DEV_USER`); ein gebautes Image nimmt ihn nur ohne Access-Einstellung, und im LXC fehlt er.
- **Verwalter:** wer in `ADMIN_EMAILS` steht. Er pflegt Datenvorrat, Abgleich, Bewertungen, Strategie-Dokumente und
  Läufe, sieht die Seite „Nutzer“ und kann einen Nutzer **ansehen** (nur lesen, mit Hinweis oben, protokolliert und auf der
  Seite „Konto“ des Nutzers sichtbar).
- **Gemeinsam:** Kurse, Abschlüsse, Datenvorrat, Abgleich, Strategien, Bewertungen, Rückblick und Vorwärtsprotokoll. Das
  Vorwärtsprotokoll misst die Watchlist des ersten Nutzers, dem die Daten aus der Zeit vor den Nutzern gehören.
- **Je Nutzer:** Portfolios (auch Musterportfolios), Watchlists, gesehene comdirect-Depots und die Zugangsdaten zu
  comdirect und wikifolio. Kein Nutzer sieht etwas von den Daten eines anderen.
- **Eigene Werte:** Die Bewertung bleibt gemeinsam, damit eine teure Einstufung einmal läuft und alle sie nutzen. Wer nicht
  Verwalter ist, übersteuert einzelne Werte von Hand für sich; sichtbar markiert und zurücksetzbar. Gerechnet wird mit ihnen nur
  für ihn, live auf seinen Seiten und in seinen Portfolios; gespeicherte Tagesstände, Datenvorrat und Vorwärtsprotokoll bleiben
  gemeinsam.
- **Zugangsdaten** trägt jeder selbst auf seiner Seite „Konto“ ein. Sie liegen verschlüsselt in der Datenbank (AES-256-GCM
  unter `CREDENTIALS_KEY`, der nur in der Umgebung steht; Nutzer und Broker sind an den Datensatz gebunden), also auch in
  Sicherungen nie im Klartext. Angezeigt werden sie niemandem, auch nicht dem Verwalter: Er sieht je Nutzer nur „hinterlegt“
  oder „fehlt“ und kann sie entfernen. PIN und TAN werden nie gespeichert. Was vorher in der Umgebung stand
  (`COMDIRECT_*`, `WIKIFOLIO_*`), übernimmt der erste Nutzer einmal; danach gehört es aus der Umgebung entfernt. Geht
  `CREDENTIALS_KEY` verloren, tragen alle ihre Zugangsdaten neu ein.
- **Kontingent:** Einstufungen kosten Geld. Andere Nutzer stoßen sie aus einem Kontingent an (20 Titel im Monat, vom Verwalter
  einstellbar) und erfragen mehr; der Verwalter erfährt es über ntfy und entscheidet in der Anwendung.
- **Bestehende Daten** gehören dem ersten Nutzer; die erste Anmeldung einer Adresse aus `ADMIN_EMAILS` übernimmt ihn.

## Considered Options

- Eigene Anmeldung in der Anwendung (Auth.js mit Google): Sitzungen, Geheimnisse und Abmelden selbst bauen, obwohl Access
  vor dem Tunnel ohnehin anmeldet; verworfen.
- Identität aus der Kopfzeile `Cf-Access-Authenticated-User-Email` ohne Prüfung: im Heimnetz frei zu setzen; verworfen.
- Eine Datenbank je Nutzer: trennt sauber, verdoppelt aber Abgleich, Budget beim Anbieter und Bewertungen; verworfen.
- Lizenz der Datenanbieter: Die Privattarife erlauben keine Anzeige für andere. Bewusst hingenommen, solange der Kreis
  privat bleibt (Spezifikation 9).
