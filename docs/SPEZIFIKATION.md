# Spezifikation: Anwendung zur Strategie „Rückflussrendite“

Stand: 23.11.2026.

## 1. Zweck und Verhältnis zur Strategie

Privates Entscheidungswerkzeug für eine Handvoll bekannter Nutzer. Es bewertet Aktien einer gepflegten Watchlist nach ihrer
inneren Rendite, stuft ihr Risiko ein, leitet daraus ein Zielportfolio ab und zeigt die Abweichung zum tatsächlichen Bestand.
Die Anwendung führt keine Orders aus und gibt keine öffentlichen Empfehlungen. Sie ist keine Anlageberatung; alle
Bewertungen beruhen auf den Annahmen der Nutzer.

Was die Strategie tut und warum, steht in [`docs/strategien/rueckflussrendite/STRATEGIE.md`](strategien/rueckflussrendite/STRATEGIE.md); verwiesen wird darauf als „Strategie 4.5“.
Weitere Strategien (heute „Höchste Dividendenrendite“) hängen über das Verzeichnis `src/strategies` an, jede mit eigenem Ordner,
eigenem Dokument und Änderungsprotokoll unter `docs/strategien/<id>/`, eigener Version und eigenem Abdruck; wie eine dazukommt,
steht in [`docs/strategien/README.md`](strategien/README.md). Alle Strategien, auch die Rückflussrendite, haben denselben
Aufbau; die Regeln dieses Abschnitts gelten für jede mit ihrem eigenen Dokument (Punkt „Weitere Strategien“).
Dieses Dokument beschreibt, wie die Anwendung die Strategie umsetzt: Daten und Anbieter, Vorschlag und Übersteuerung in der
Oberfläche, Vorschläge für die Urteilsfaktoren, Arbeitsablauf, Prüfungen, Betrieb und Werkzeuge. Es wiederholt die Regeln
der Strategie nicht.

- **Maßgeblich:** Für Regeln und Werte gilt `STRATEGIE.md`; der Code folgt. Keine Regeländerung ohne Änderung an
  `STRATEGIE.md` im selben Commit, mit Eintrag in [`docs/strategien/rueckflussrendite/AENDERUNGEN.md`](strategien/rueckflussrendite/AENDERUNGEN.md).
- **Parameter je Version fest:** Die Werte aus Strategie 10 sind Konstanten im Rechenmodul (`src/strategies/rueckflussrendite/calc`,
  `src/strategies/rueckflussrendite/valuation`), nicht
  je Nutzer einstellbar. Die Tabelle `settings` hält nur Betriebszustand (nächtlicher Abgleich an oder aus, erledigte Einträge
  des Vorwärtsprotokolls). Übersteuerbar sind nur die Eingaben je Aktie (Abschnitt 2).
- **Zwei Versionsnummern:** `VERSION` (`src/strategies/rueckflussrendite/index.ts`) ist die Version im Kopf von `STRATEGIE.md`; sie steigt bei
  jeder Änderung mit Wirkung auf das Zielportfolio und steht auf der Seite „Strategie“ und im Vorwärtsprotokoll.
  `CALC_VERSION` (`valuation/run.ts`) daneben ist der technische Auslöser fürs Neurechnen gespeicherter Tagesstände; sie steigt auch bei Änderungen
  ohne Wirkung auf das Zielportfolio.
- **Abgleich von Dokument und Code:** `src/strategies/rueckflussrendite/valuation/strategyDocument.test.ts` liest alle Tabellen mit den Spalten
  „Schlüssel“ und „Wert“ (Strategie 6.2, 10.1, 10.3), das Risikoraster (6.1), die Stufen der Urteilsfaktoren (6.3), die Profile
  (7.3), die Faktoren der Bandbreite (5.2), die Zahlen der Kurzfassung (1) und die Version und vergleicht sie mit den Konstanten
  und dem Verhalten des Rechenmoduls; der jüngste Eintrag im Änderungsprotokoll muss zur Version gehören. Je Schlüssel ist die
  Einheit festgelegt („12 Jahre“ statt „12 Monate“ scheitert). Fenster („die letzten n Jahre“) werden in beide Richtungen
  geprüft, mit Testreihen, bei denen n − 1, n und n + 1 verschiedene Ergebnisse geben. Jedes Feld der Parameterobjekte
  (`DEFAULT_GROWTH_PARAMS`, `DEFAULT_RETURN_PARAMS`, `DEFAULT_DEBT_PARAMS`, `DEFAULT_SCENARIO_SPREAD`,
  `DEFAULT_PROBABILITY_PARAMS`, `FINANCIAL_STAND_INS`, `DEFAULT_OPTIONS` des Rückblicks, Profile) muss einem Schlüssel
  zugeordnet sein. Außerdem dürfen die Absätze „Regel“ in Strategie 3 bis 7 keine Zahlen mit Einheit enthalten (sie verweisen
  auf die Tabellen), und jeder Unterabschnitt dort hat alle vier Rubriken. **Nicht geprüft:** Zahlen in Formeln (Rechenbeispiele stehen in den Szenarien und laufen als Tests),
  die Formeln selbst (dafür die Abnahmefälle in Abschnitt 7), ausgeschriebene Zahlwörter, Begründung, Herkunft und Schwächen,
  Abschnitte 8, 9 und 11 sowie Stützpunkte, die im Code nur als Teil einer Formel stehen (Hochrechnung um die halbe Reihe, die
  Kontrolle über fünf Jahre und die Obergrenze aus drei Jahren beim Gewinnniveau).
- **Abdruck je Version:** Was der Abgleich nicht sieht (geänderte Logik ohne neuen Wert, geänderte Werte ohne neue Version),
  fängt `src/strategies/rueckflussrendite/valuation/strategyImprint.test.ts`. Er rechnet elf Beispielaktien (ruhig, wachsend, schrumpfend, gedeckelt,
  verschuldet, zyklisch in Fremdwährung, Bank, jung, Dividendenkürzung, ohne Ausschüttung) durch Vorschlag, Bewertung und das
  Zielportfolio beider Profile mit und ohne bindende Hürde und vergleicht Ergebnis und alle Parameter auf zwölf Stellen mit
  `src/strategies/rueckflussrendite/imprints/strategie-<Version>.json`. Eine neue Version schreibt ihren Abdruck mit `mise run strategy:imprint`;
  ändert sich der Abdruck einer bestehenden Version, ist das eine Änderung ohne Wirkung auf das Zielportfolio und wird im Commit
  so gekennzeichnet (nächster Punkt).
- **Prüfung beim Commit:** Der Hook `commit-msg` (`scripts/check-commit.ts`, Regeln in `src/repo/commitDocs.ts`) lehnt einen
  Commit ab, der Code im Ordner einer Strategie (`src/strategies/<id>/`, ohne Tests und Abdrücke) ändert, ohne ihr `STRATEGIE.md`
  und ein Szenario mitzuändern; gemeinsamen Code der Strategien (`src/strategies/index.ts`, `strategy.ts`, `ranking.ts`,
  `src/portfolio/target.ts`, `portfolioRun.ts`, `portfolioView.ts`) ohne irgendein Strategie-Dokument und Szenario; Werkzeuge
  (`src/backtest`, `scripts/backtest.ts`, `scripts/forward.ts`, bei der Rückflussrendite Vorwärtsprotokoll, Urteilsvorschläge außer
  den Stufen in `judgement/factors.ts`, Dossiers und Prüfhinweise) ohne ein Strategie-Dokument oder diese Spezifikation – es sei
  denn, die Nachricht enthält eine Zeile „Strategie: ohne Wirkung“. Steigt die `VERSION` einer Strategie, verlangt er außerdem
  ihr Änderungsprotokoll, den Abdruck genau dieser Version und die Kennzahlen des Rückblicks (Median, Anteil besserer Fenster,
  Güte, Umschlag, größter Rückgang) in der Nachricht. Gelöschte Abdrücke lehnt er ab, einen neu geschriebenen ohne neue Version
  nur mit der Kennzeichnung. Bei `--amend` prüft er den ganzen neuen Commit; Merges und `fixup!`/`squash!` lässt er durch. Ob der
  Inhalt der Dokumente stimmt, prüft der Hook nicht; er erinnert nur.
- **Weitere Strategien:** Für jede Strategie gilt dasselbe in ihrem Ordner. `src/strategies/index.test.ts` prüft, dass sie ein
  Dokument mit derselben Version im Kopf wie ihr `VERSION` und ein Änderungsprotokoll mitbringt, und vergleicht ihren Abdruck
  (zehn Beispieltitel durch `scoreAt` und das Zielportfolio jedes Profils mit und ohne Anleiherendite) mit
  `src/strategies/<id>/imprints/strategie-<Version>.json`; die Rückflussrendite hat dafür ihren ausführlicheren Abdruck (oben).
  Den Abgleich der Werte mit der Tabelle des Dokuments schreibt jede Strategie in ihren eigenen Test (Dividendenrendite:
  Tabelle 2.3).
- **Szenarien:** Jede Strategie beschreibt ihre Entscheidungen zusätzlich an Beispielen in Gherkin auf Deutsch
  (`docs/strategien/<id>/szenarien/*.feature`: Funktionalität, Regel, Szenario, Angenommen/Wenn/Dann, Beispiele als Tabelle im
  Schritt). Jede Datei nennt in der Zeile „Abschnitte:“ die Abschnitte des Strategie-Dokuments, die sie belegt. Ausgeführt
  werden sie mit vitest-cucumber in `src/strategies/<id>/szenarien.test.ts`; die Schritte rufen dieselben Funktionen wie die
  Anwendung (Rechenmodul, Kennzahl der Strategie, Profil mit Hürde, Zielportfolio und Vorschläge), gemeinsame Schritte zum
  Zielportfolio und deutsche Zahlen, Prozente und Daten stellt `src/test/scenarios.ts`. `src/scenarios/gherkin.test.ts` prüft,
  dass jede Strategie Szenarien hat, die genannten Abschnitte im Dokument stehen und die Oberfläche (`src/scenarios/gherkin.ts`)
  dieselben Szenarien und Schritte liest, die der Test ausführt. Szenariogrundrisse, Hintergrund und Markierungen sind nicht
  vorgesehen. Die Szenarien sind Beispiele zu den Regeln, keine zweite Quelle: Werte und Regeln stehen weiter im Dokument.
  Der Hook `commit-msg` verlangt bei Regel-Code einer Strategie (ohne „Strategie: ohne Wirkung“) und bei jeder neuen Version eine
  geänderte oder neue `.feature` in ihrem Ordner.
- **Rückmeldungen zu Szenarien:** Auf der Seite eines Themas urteilt ein Leser je Szenario „passt“ oder „passt nicht“ (dann mit
  Begründung) oder meldet am Ende ein fehlendes Szenario; mit Name, der Version der Strategie und dem Tag (Tabelle
  `scenario_feedback`, Server Action `submitScenarioFeedback`, der Name bleibt als Cookie für die nächste Rückmeldung). Die
  Seite zeigt bisherige Rückmeldungen mit Stand (offen, übernommen, abgelehnt, beantwortet) und Antwort, die Übersicht die Zahl
  der offenen je Thema und die Abschnitte mit „**Regel.**“, die noch kein Szenario nennt (`src/scenarios/coverage.ts`).
  `pnpm run rueckmeldungen` listet offene Rückmeldungen mit dem Szenario dazu, `pnpm run rueckmeldungen antwort <nr> <status>
  <text>` beantwortet; gegen die Datenbank im LXC über `mise run lxc:exec`. Den Ablauf vom Einordnen (Zustimmung, Beispiel,
  Regel, Rückfrage) bis zur Antwort beschreibt der Skill `.claude/skills/szenario-rueckmeldungen/SKILL.md`; eine Regel läuft
  dabei durch den Kreislauf der Strategie und wartet auf die Entscheidung des Nutzers.
- **Quellen der Strategie und ihre Dateien:** Strategie 9.1 nennt die Quellen für Leser ohne Zugang zum Repository; hier die
  Ablage: Interview im Podcast „Bulle & Mensch“ → `docs/Interview.md`; Gespräch Börsenradio → `docs/podcast.md`; Webinar → `docs/webinar.md`; Quelle R
  (eigene Recherche) → `docs/Recherche-Bewertungsansatz.md` (Abschnittsnummern wie in Strategie zitiert). Folien „Yield Investing“ (Stand 23.11.2026), Buch und
  Wikifolios liegen nicht im Repository.

## 2. Eingaben in der Anwendung: Vorschlag und Übersteuerung

Jede Eingabe einer Aktie (Rückflussniveau, Wachstum, 12 Risikofaktoren) hat einen automatischen Vorschlag nach Strategie 3,
4 und 6 und einen optionalen Wert von Hand (Strategie 3.8). Es gilt der Wert von Hand, wenn er gesetzt ist; die Oberfläche
zeigt immer, welcher gilt. Neue Fundamentaldaten ändern nur den Vorschlag und erzeugen einen Hinweis, sie überschreiben nie
einen Wert von Hand.

- **Eingabeformat:** Rückflussniveau als Betrag je Aktie in Berichtswährung, alles andere in Prozent (Komma erlaubt).
  Risikofaktoren innerhalb von Bonus und Höchstabzug. Wachstum von −20 bis 30 % in Euro-Kaufkraft, in der Berichtswährung nach
  Strategie 4.6 verschoben und nach innen auf Zehntel gerundet (`growthInputBounds`).
- **Gewinnniveau:** kommt immer aus dem Vorschlag und lässt sich nicht von Hand setzen.
- **Splits:** Ein Rückflussniveau von Hand, das vor einem Aktiensplit gesetzt wurde, wird durch dessen Verhältnis geteilt; die
  Aktienseite nennt die Bereinigung.
- **Hinweise der Bewertung:** Die Aktienseite nennt, wenn der Rückflussdeckel greift (mit Ausschüttungsniveau und Deckel), wenn
  er erst durch den Abzug der Vergütung in Aktien greift, wenn die Zyklusregel den Median nimmt (mit beiden Werten), wenn die
  Reihe kürzer als zehn Jahre ist (bei Zyklikern mit dem Hinweis, dass der Zyklus womöglich nicht abgedeckt ist), wenn der
  Gewinn schrumpft, wenn das Wachstum aus dem Umsatz kommt, wenn das Eigenkapital negativ ist, wenn hohe Schulden getilgt
  werden, wenn eine Inflationsprognose fehlt, und die nach Strategie 4.6 verschobenen Grenzen.
- **Ausschüttungsquote:** Die Aktienseite nennt die angenommene Quote („steigt von 9 % auf 67 %“). Greift ein Deckel, nennt
  sie dazu das Ausschüttungsniveau, auf das sich die Quote bezieht, und sagt, dass das gedeckelte Rückflussniveau im selben
  Verhältnis mitwächst. Intern rechnet die Quote dann mit einem im Verhältnis gedeckelt zu ungedeckelt gekürzten Gewinnniveau
  (`payoutEarningsLevel`), was dieselbe Quote ergibt wie Strategie 4.5.
- **Rendite bei alternativen Kursen:** Die Aktienseite zeigt die innere Rendite im Basisfall bei Kursen über und unter dem
  heutigen (wie auf Folie 7 des Vorbilds), damit sichtbar ist, wie stark die Rendite am Kurs hängt.
- **Bandbreite:** Die Watchlist zeigt neben dem Basisfall die Spanne aus vorsichtigem und optimistischem Fall.
- **Gleicher Abstand überall:** Vorschlag für das Wachstum, Rendite mit Bandbreite, Rendite bei alternativen Kursen,
  steigende Quote, Screening im Datenvorrat und Neuberechnung verwenden denselben Inflationsabstand.
- **Warnungen ohne Sperrwirkung (geplant, nicht umgesetzt):** ein Rückflussniveau von Hand über dem Gewinnniveau oder über dem
  freien Cashflow je Aktie (nicht dauerhaft tragbar); ein Wachstum von Hand über 8,5 % oder über der Grenze aus Einbehaltung
  (in Fremdwährung verschoben). Heute prüft die Oberfläche nur den erlaubten Bereich.
- **Tag der Bewertung (Strategie 7.5):** der Tag, an dem die Bewertung zuletzt gespeichert wurde (Tabelle `assessments`), oder
  der jüngste Tag eines geänderten Werts von Hand, falls der später liegt. Speichern ohne Änderung bestätigt die Bewertung mit
  dem heutigen Datum und hält die Vorschläge dieses Tages als Tagesstand fest; die Werte von Hand behalten dabei den Tag ihrer
  letzten Änderung, den die Aktienseite unter „Wer bewertet hat“ und im Verlauf zeigt. Watchlist,
  Aktienseite und der Zähler in der Navigation zeigen den Hinweis „prüfen“; die Aktienseite nennt, was sich verschoben hat, und
  sagt dazu, wenn die Rechnung (`CALC_VERSION`) sich seither geändert hat. Für den Kursrückgang (`pruefung.kursrueckgang`)
  vergleicht sie den Kurs des Tagesstands vom Tag der Bewertung, um spätere Splits bereinigt, mit dem heutigen, beide in der
  Berichtswährung; bei Titeln mit Kurs in anderer Währung steckt der Wechselkurs mit darin. Die Gewinnschätzungen
  (`pruefung.schaetzung`) stehen in der gespeicherten Fundamentals-Antwort des Anbieters (`Earnings.Trend`, Zeiträume `0y` und
  `+1y`, Stand heute und vor 7, 30, 60, 90 Tagen); „heute“ ist der Tag des Abrufs, neue Abrufe braucht der Auslöser nicht. Er
  wird nur für Titel mit einer Bewertung von Hand gelesen. Der Gewinn der letzten vier Quartale (`pruefung.quartalsgewinn`) kommt aus
  derselben Antwort; „Annahmen stimmen weiter“ hält fest, bis zu welchem Quartal er angesehen ist (`data_checks`, Quelle `quartal`).
  Nennt der Anbieter den Tag der Meldung nicht, gilt der 60. Tag nach dem Quartalsende.
- **Unvollständig bewertete gehaltene Titel:** bekommen keinen Verkaufsvorschlag, sondern den Hinweis „erst bewerten“, außer
  der Risikowert aus den gesetzten Faktoren erreicht schon den Ausschluss; ein offenes Urteil kann ihn nur erhöhen
  (Strategie 7.4). Bei
  zweifelhaften Zahlen (4.1) heißt der Hinweis „Zahlen prüfen“, bei der Dividendenrendite ohne geladene Dividenden „Dividenden
  laden“ (`Strategy.incomplete`). Solche Titel behalten ihr Gewicht und belegen es vorab (`buildPortfolioView`).
- **Urteil außerhalb der Stufen:** Liegt ein gespeicherter Abzug außerhalb der heutigen Grenzen seines Faktors, zählt er nicht:
  Der Vorschlag gilt oder der Faktor ist wieder offen, und die Hinweise der Aktienseite nennen es.

## 3. Urteilsfaktoren: Vorschläge des Einstufers

Für die Faktoren 5, 7, 10, 11, 13 und 15, bei Finanzwerten dazu 2, 8 und 9 (Strategie 6.4), kann auf der Aktienseite, für mehrere Titel auf einmal im Datenvorrat und in der
Watchlist oder mit `pnpm run judge` ein Vorschlag geholt werden. Mehrere Titel stuft der Lauf „Einstufen“ in der Warteschlange
ein (`src/jobs/judge.ts`, höchstens 50 je Lauf, zwei gleichzeitig, abbrechbar auf `/abgleich`): im Datenvorrat die gewählten,
in der Watchlist die gewählten oder alle offenen ohne Vorschlag nach den heutigen Stufen, die vordersten zuerst; Recherche per
Kästchen, standardmäßig an. Fehlt der Schlüssel des Einstufers oder der Recherche, wird der Lauf nicht eingestellt. Vor dem
Lauf nennen beide Seiten die Kosten je Titel und, in der Watchlist, für die offenen mit und ohne Recherche: Median des
gemessenen Verbrauchs der letzten 20 Messungen desselben Modells, je Teil (Einstufer, Recherche) getrennt (Spalte
`judgements.usage`; eine wiederverwendete Recherche behält ihre Messung von damals) mal Listenpreis aus der Tabelle in
`src/jobs/judgeCost.ts`, mit Gültigkeit je Preis. Titel mit einer höchstens 30 Tage alten Recherche zählen ohne neue Recherche.
Freie Suchen (5.000 im Monat für Gemini) zählen nicht, solange davon noch mindestens 1.000 übrig sind.
Ohne Messung steht dort, dass die Kosten noch nicht gemessen sind, ohne hinterlegten Preis, dass sie sich nicht schätzen lassen;
nach dem Lauf nennt seine Zusammenfassung die in ihm bezahlten Kosten, „mindestens“, wenn Titel fehlschlugen oder keinen Preis
haben. Während des Laufs dreht sich am Namen jedes Titels, der darin wartet oder dran ist, ein Spinner, und die Seite holt
alle fünf Sekunden neue Daten (6, Läufe im Hintergrund); danach funkelt dort ein Merker, solange der Vorschlag jünger ist als die zuletzt gespeicherte
Bewertung (`judgeStates`). Die
Stufen und der Maßstab stehen in Strategie 6.3; im Code stehen sie auf Englisch in `src/strategies/rueckflussrendite/judgement/factors.ts`, weil die
Unterlagen englisch sind.

**Modelle und Schlüssel** (`src/data/models.ts`): Auf der Seite „Einstellungen“ wählt der Verwalter je Aufgabe das Modell. Für
Recherche und Einstufen stehen Gemini und Claude (Opus 5.6, Sonnet 5.6, Haiku 5.5, Opus 5.5) zur Wahl, fürs Einstufen auch Jev;
„Daten nachprüfen“ und „Berichte lesen“ sind nur für Gemini gebaut. Die Wahl steht in `settings` (`modell:<aufgabe>`) und wird
bei jedem Aufruf gelesen, gilt also sofort auch im Worker. Ohne Wahl gilt die Umgebung (`RESEARCH_LLM`, `JUDGE_LLM`,
`GEMINI_MODEL`), sonst die Vorgabe aus den Schritten 3 und 4. Dort hinterlegt er auch die Schlüssel von Anthropic und Google:
verschlüsselt wie die Zugangsdaten der Nutzer (6.1, in `user_credentials` unter der Kennung 0, die kein Nutzer hat), nie
angezeigt; sie gehen `ANTHROPIC_API_KEY` und `GEMINI_API_KEY` vor. Vor dem Speichern fragt die Anwendung beim Anbieter die Liste
der Modelle ab (kostenlos) und lehnt einen Schlüssel ab, den er nicht annimmt. Ein Modell ohne Schlüssel lässt sich nicht wählen;
wird ein Schlüssel entfernt, fallen seine Aufgaben auf die Vorgabe zurück. `pnpm run research` und der Einstufer-Vergleich
richten sich nur nach der Umgebung.

**Kosten der Modelle** (`src/data/gemini.ts`, `src/data/claude.ts`): Jeder Aufruf steht mit Zweck, Verbrauch und gemeldeten Suchen in `model_calls`, auch
wenn die Antwort unbrauchbar war; ein Abbruch meldet keinen Verbrauch und fehlt. `/abgleich` zeigt daraus die Summe des Monats
je Zweck nach Listenpreis (`monthCost`), Suchen mit Google erst über der Freimenge, mit Claude jede; maßgeblich bleibt die
Abrechnung beim Anbieter. Gemini läuft im normalen Tarif: „Flex“ zum halben Preis lehnte am 31.12.2026 vier von fünf Einstufungen und jede Suche ab. Ist das
Guthaben aufgebraucht, sagt das Protokoll es.

1. **Lage am Markt:** Abstand des letzten Kurses zum 52-Wochen-Hoch (nur mit einem Kurs, der höchstens sieben Tage vor dem
   Stichtag liegt) und Umsatz des letzten Quartals gegen das Vorjahresquartal (nicht bei Finanzwerten), aus den Rohdaten von
   EODHD (`marketFacts` in `src/strategies/rueckflussrendite/judgement/situation.ts`). Die Gewinnüberraschungen gehen nicht
   mit (Schritt 4).
2. **Mitteilungen an die SEC:** Bei Titeln mit CIK (US-Werte, aus den Rohdaten von EODHD) holt `src/strategies/rueckflussrendite/judgement/edgar.ts` die
   Mitteilungen der letzten zwölf Monate von EDGAR, kostenlos und ohne Sprachmodell (User-Agent `SEC_USER_AGENT`). Genommen
   werden 8-Ks mit ausgeschriebenen Punkten und Formulare mit außergewöhnlichem Inhalt (Berichtigungen, verspätete Abschlüsse,
   13D, Übernahmeangebote, Delisting). Von bis zu acht 8-Ks mit gewichtigen Punkten (z. B. 1.02, 4.02, 5.02, 8.01) geht der
   Anfang des Textes mit. Fällt EDGAR aus, wird ohne eingestuft.
3. **Recherche (optional):** Das gewählte Modell (ohne Wahl Claude, `claude-opus-5-5`) sammelt mit Websuche datierte Belege in sechs
   Abschnitten (Branche, Wettbewerb, Management, Prognosen, Abhängigkeiten, Lage), ohne sie zu bewerten; bei Finanzwerten dazu in einem siebten Abschnitt Kapitalquote mit Anforderung, Eigenkapitalrendite und
   Aufwand-Ertrag- oder Schaden-Kosten-Quote der letzten fünf Jahre. Damit sie den richtigen Titel findet und gezielt sucht, bekommt sie Name, Ticker, ISIN, Land, Sektor und
   Branche, die Beschreibung, die Warnsignale aus Schritt 1 (Kurs mindestens 40 % unter dem Hoch, Quartalsumsatz mindestens
   15 % unter dem Vorjahr) und die Mitteilungen aus Schritt 2 als schon bekannt. `pnpm run research` schickt dieselbe Anfrage.
   Mit `RESEARCH_LLM=gemini` ist Gemini die Vorgabe, mit Google-Suche (`gemini-helium`, anderes Modell per
   `GEMINI_MODEL`, verfügbare listet `pnpm run research --gemini-modelle`); die Aktienseite nennt das gewählte Modell. Helium
   nannte am 31.12.2026 bei drei Titeln mehr belegte Einzelheiten als 3.8 Flash, für 4,7 statt 3,5 Cent (Preise ab 1.1.2027) und
   mit 14 statt 8 Suchen; 3.8 Flash mit `LOW` übersah eine laufende Klage. Eine Wirkung auf die Vorschläge war nicht zu messen.
   Der Bericht ist deutsch, gesucht wird auch auf Englisch; Recherchen von vor dem 31.12.2026 sind englisch und bleiben es, bis
   jemand neu recherchiert. Die Abschnitte erkennt die Anwendung an der Nummer (`researchHeading.ts`), nicht am Namen.
   Ohne Schlüssel für das gewählte Modell bricht `pnpm run judge` ab; ohne Recherche einstufen ist eine bewusste Wahl (`--ohne-recherche`).
4. **Einstufung:** Einstufer ist das gewählte Modell, ohne Wahl Gemini (`gemini-3.8-flash`, sonst `GEMINI_MODEL`), wenn es einen
   Schlüssel hat, sonst Jev von TypeSafe AI (`jev-latest`, Schlüssel `TYPESAFE_API_KEY`); `JUDGE_LLM=gemini` oder `jev` legt die
   Vorgabe fest. Claude (`claudeJudge.ts`) bekommt dieselbe Anweisung und Evidence und denkt ebenso sparsam (`low`); bei
   den neun Faktoren der Finanzwerte in zwei Anfragen, weil Anthropic das Schema sonst ablehnt. Haiku 5.5 taugt dafür nicht
   (31.12.2026, fünf Titel ohne Finanzwerte, je zwei Läufe): im Mittel 5,5 Punkte je Faktor neben Gemini und fast immer strenger,
   zwei Läufe von Gemini liegen etwa 1 Punkt auseinander. Neben den Opus-Einschätzungen dreier Titel lag Haiku 4,9 Punkte,
   Gemini 3,5. Mehr Denkaufwand verringert den Abstand, behebt ihn aber nicht; bei Finanzwerten fehlten zudem Angaben. Sonnet
   und Opus sind als Einstufer nicht gemessen. Gemini sucht dabei nicht selbst, ist geeicht (Qualitätswerte zusammen etwa 0 %, BASF etwa
   22 %, Bonus nur mit besonderem Beleg) und gibt je Faktor eine Begründung auf Deutsch und bis zu vier datierte Belege aus den
   Unterlagen; beides wird mit dem Vorschlag gespeichert und auf der Aktienseite unter dem Faktor gezeigt. Gemessen gegen
   gespeicherte Urteile mit `pnpm run einstufer-vergleich` (20.12.2026: Gemini 2,6 Punkte im Mittel daneben, Jev 2,8; beim
   Management 3,0 gegen 12,8). Er denkt sparsam (`LOW`): An sieben Titeln wich das am 31.12.2026 im Mittel um
   1,2 Punkte von einem Lauf mit `MEDIUM` ab, ein zweiter Lauf mit `MEDIUM` um 0,9, bei einem Drittel weniger Kosten.
   Helium und 4 Hydrogen wichen um 2,2 bis 2,4 Punkte ab und kosteten etwa das Doppelte, Flash-Lite um 2,4 bis 3,4. Der Einstufer bekommt Stammdaten und Beschreibung, zehn
   Geschäftsjahre, die Insidergeschäfte der letzten drei Jahre, die Lage am Markt, die Mitteilungen an die SEC und die
   Recherche mit ihrem Tag (eine wiederverwendete kann bis zu 30 Tage alt sein). Die
   Gewinnüberraschungen des Anbieters gehen nicht mit: Außerhalb der USA mischen sie Einheiten und sehen dann wie grobe
   Verfehlungen aus. Je Faktor wählt der Einstufer unter den festen Stufen und nennt für jede eine Wahrscheinlichkeit.
5. **Vorschlag:** der mit diesen Wahrscheinlichkeiten gewichtete Abzug, gerundet auf 0,5 Prozentpunkte und auf Bonus und
   Höchstabzug begrenzt, dazu die Sicherheit laut Einstufer. Der gewichtete Abzug liegt über der wahrscheinlichsten Stufe, weil die
   Abzüge größer sind als die Boni.

Regeln:

- Ein Vorschlag ist kein Urteil. Er füllt das Eingabefeld vor, die Bewertung bleibt aber unvollständig, bis gespeichert
  wird. Ein unverändert übernommener Vorschlag wird in der Notiz vermerkt („Gemini-Vorschlag vom … übernommen“, bei Jev
  „Jev-Vorschlag …“). Nur der Lauf „Kandidaten vorbereiten“ (6.7) speichert Vorschläge ohne diesen Blick, mit demselben
  Vermerk; das Ergebnis steht in seinem Protokoll und auf der Aktienseite und lässt sich dort wie jede Bewertung ändern.
- Die Stufen haben eine Fassung (`LEVELS_VERSION`). Nach einer Änderung gelten gespeicherte Vorschläge der alten Fassung nicht
  mehr; die Aktienseite bittet um eine neue Einstufung, `pnpm run judge --offen` holt sie nach. Eine Änderung der Stufen ist
  eine Änderung der Strategie (Strategie 6.3) und erhöht auch ihre `VERSION`.
- Ob der Nutzer die Branche versteht (Faktor 5), beurteilt der Einstufer nicht.
- Je Aktie gilt die jüngste Einstufung; Recherche und Quellen bleiben gespeichert.
- Jede Änderung eines Werts von Hand (Wert oder Notiz, auch das Löschen) steht im Verlauf (`manual_input_history`, geschrieben
  von `setManualInput` und `clearManualInput`); ein Wert von vor dieser Tabelle kommt beim ersten Ändern mit seinem Tag hinein.
  Die Karte eines Faktors zeigt den Verlauf zusammen mit dem Vorschlag des Einstufers.
- Für die Faktoren 2, 8 und 9 schlägt der Einstufer nur bei Finanzwerten etwas vor, nach den Stufen aus Strategie 6.4. Eine
  Einstufung von vor dem 30.12.2026 kennt sie nicht (`coversFactors`); eine Recherche ohne den siebten Abschnitt wird für einen
  Finanzwert nicht wiederverwendet. Eine Einstufung von vor Strategie 1.4 (`LEVELS_VERSION` 3) gilt nicht mehr, ihre Recherche schon.
- Werte von Hand aus der Zeit der sechs Urteile hat die Migration `drei_urteile` umgerechnet: Prognosen, Abhängigkeiten und
  aktuelle Situation zur Summe (höchstens 60 %), ein Bonus fürs Management zu 0, Wettbewerbsvorteile entfallen. Die alten Werte
  stehen im Verlauf.
- Die Aktienseite rät, die Lage selbst zu prüfen, wenn der Kurs mindestens 40 % unter dem 52-Wochen-Hoch liegt, zwei der letzten
  vier Quartale mehr als 15 % unter der Gewinnschätzung lagen oder der Umsatz des letzten Quartals mindestens 15 % unter dem
  Vorjahresquartal liegt (nicht bei Finanzwerten). Das ist nur ein Hinweis, kein Abzug und nicht Teil der Strategie
  (`src/strategies/rueckflussrendite/judgement/situation.ts`).
- Bewertungen von außen, etwa durch ein Modell wie Opus: `pnpm run bewertung:dossier` schreibt je Aktie alles, was zur
  Bewertung gehört, als JSON; `pnpm run bewertung:setzen` übernimmt Ergebnisdateien als Werte von Hand (Notiz
  „Opus-Einschätzung“; ändert ein Mensch den Wert, fällt die Notiz weg), mit derselben Prüfung wie die Aktienseite und passender Berichtswährung, und rechnet danach Datenvorrat
  und Portfolios neu (`src/strategies/rueckflussrendite/valuation/assessmentFile.ts`; Ablauf im Skill `.claude/skills/bewertung`). Davor kann ein billigeres
  Modell vorfiltern: `pnpm run bewertung:vorfilter` setzt dessen Ergebnisdateien als Werte von Hand (Notiz
  „Haiku-Einschätzung“), nur wo kein anderer Wert von Hand steht und nicht bei Titeln mit Opus-Einschätzung, und verwirft Titel,
  deren Risikowert ohne Ersatzabzüge den Ausschluss plus 10 Punkte erreicht; nur der Rest wird mit Opus bewertet. Eine
  fehlerhafte Datei setzt nichts. Die Listen stehen zusätzlich in `vorfilter.json` im Verzeichnis der Dateien. Setzt Opus einen
  Titel, fallen dessen übrige Haiku-Werte weg. Der Datenvorrat zeigt die Herkunft „Haiku“ und filtert nach „nur von Haiku
  vorgefilterte“ (Titel ohne Opus-Einschätzung); die Aktienseite zeigt je Wert, ob er von Opus, Haiku, Gemini, Jev, von Hand oder aus den
  Zahlen stammt, und in der Karte „Wer bewertet hat“ eine Übersicht.
- Jede Strategie hat ihre eigene Watchlist (Tabelle `watchlist`); Aufnehmen, Entfernen und Ausmisten wirken nur auf die der
  gewählten Strategie. Abgleich, Tagesstand und Suche behandeln jeden Titel, der auf irgendeiner Watchlist steht, als beobachtet.
  Ein neu geladener Titel kommt auf die Watchlist der Strategie, die beim Laden gewählt war.
- Die Seite Watchlist ist für jede Strategie dieselbe: Befund, Kennzahlen (Hürde oder Untergrenze, Kandidaten, offene
  Bewertungen, Kurse vom), Rangliste nach der Kennzahl der Strategie mit Punkt für offene Bewertungen und dem Gewicht im
  Zielportfolio. Eine Strategie kann Spalten, Legende und Knöpfe ergänzen (`src/app/watchlistView.tsx`; die Rückflussrendite
  ergänzt Bandbreite, Kurs, Rückfluss, Wachstum, Risiko, Limit, Stand und das Einstufen). Die Seite nimmt ausgewählte Titel
  gesammelt aus der Watchlist (Kästchen je Zeile, eines für alle im Kopf); sie gehen zurück in den Datenvorrat, ihre Werte von
  Hand bleiben. Zum Ausmisten wählt die Leiste über der Tabelle eine Gruppe auf einmal (Ausgeschlossene, zweifelhafte Zahlen,
  unter der Anleiherendite oder Untergrenze), nennt, wie viele der gewählten im Bestand liegen, und bietet danach „Rückgängig“ an.
- Gehaltene Titel tragen auf der Watchlist und im Datenvorrat den Merker „im Bestand“, Titel der Watchlist im Datenvorrat vor
  dem Namen den Chip „Watchlist“. Titel außerhalb tragen dort „Aufnehmen?“, wenn das Zielportfolio (erstes Profil der Strategie, ohne
  Bestand) sie nähme, sobald sie auf der Watchlist stünden: gerechnet aus den Kandidaten der Watchlist und den 100 besten Titeln
  des Datenvorrats mit ihrer Kennzahl und dem Risiko, das der Datenvorrat kennt (Rückflussrendite: vorläufige innere Rendite und
  bisheriges Risiko), für jede Strategie gleich (`src/app/admission.ts`); bei einer fast leeren
  Watchlist sind das die Titel, die sie füllen würden; das ist ein Hinweis,
  keine Regel der Strategie. Stehen gehaltene Titel nicht auf der Watchlist der Strategie, nennt die Watchlist ihre Zahl; aufgeklappt steht jeder mit
  seinem Portfolio und „Aufnehmen“ da, daneben „Alle aufnehmen“; für sein Portfolio bleibt er ohnehin Kandidat (Strategie 7.1). Der Datenvorrat filtert auf Wunsch nur
  Titel außerhalb der Watchlist.

## 4. Daten

- **Fundamentaldaten:** EODHD, Tarif „Fundamentals“, für einen Monat gebucht. Geladen werden alle verfügbaren Geschäftsjahre;
  die vollständige Antwort des Anbieters wird je Aktie unverändert und gepackt aufbewahrt, damit sich weitere Kennzahlen später
  ohne neuen Abruf gewinnen lassen. Von Hand gepflegt wird nichts. Nach Ablauf des Monats gibt es keine neuen Fundamentaldaten
  und keine neuen Titel; die Datenbankdatei ist dann die einzige Kopie (4.2).
- **Felder je Aktie und Geschäftsjahr:** Gewinn je Aktie, Dividende je Aktie, Aktienzahl, Rückkäufe und Ausgabe von Aktien,
  aktienbasierte Vergütung, Umsatz, EBIT, EBITDA, Zinsaufwand, Nettoschulden, Bilanzsumme, Eigenkapital, Umlaufvermögen,
  kurzfristige Verbindlichkeiten, langfristiges Fremdkapital, Zahlungsmittel, operativer Cashflow, freier Cashflow.
- **Gewinn und Dividende je Aktie** werden aus Jahresüberschuss bzw. gezahlter Dividendensumme und Aktienzahl gerechnet (das
  Feld heißt im Code `epsDiluted`, ist aber nicht verwässert). Die fertigen Felder des Anbieters mischen außerhalb der USA
  Einheiten. Die so gerechnete Dividende schwankt leicht; daher die Toleranz in Strategie 3.4.
- **Fehlende Werte:** Nicht gemeldete Dividenden, Rückkäufe, Aktienausgaben und aktienbasierte Vergütung zählen als 0. Fehlt
  die Aktienzahl in der Bilanz eines Jahres, gilt die gemeldete Aktienzahl desselben Jahres (`outstandingShares`), sonst die des
  nächsten Jahres mit Bilanzangabe, höchstens zwei Jahre entfernt (eine einzelne Lücke sperrte sonst die ganze Reihe). Fehlen
  danach Gewinn oder Aktienzahl in einem der Jahre, gibt es keinen Vorschlag. Fehlen die Nettoschulden, stehen für Faktor 2
  langfristiges Fremdkapital minus Zahlungsmittel; fehlt der operative Cashflow der letzten drei Jahre, steht das EBITDA (sonst
  das EBIT) für ihn.
- **Aktienbasierte Vergütung, Datenfehler:** Kein verwertbarer Wert sind fehlende, negative (Vorzeichenfehler des Anbieters,
  etwa Eni) und grob überhöhte Jahre: Ein Jahr über dem Hundertfachen des Medians der positiven Jahre (bei mindestens drei) gilt
  als Datenfehler (Murphy Oil meldet 2021 und 2022 das Tausendfache), die Bewertung nennt das. Erkannt werden nur grobe Fehler;
  ein Fehler um das Zehn- oder Fünfzigfache bleibt unentdeckt. Im Rückflussdeckel zählt ein Jahr ohne verwertbaren Wert nicht
  mit, in den Netto-Rückkäufen als 0 (dort wird je Jahr gerechnet). Ein Vergleich mit dem Umsatz taugt nicht: Unternehmen ohne
  Umsatz (Biotechnik) zahlen real mehr Vergütung, als sie einnehmen.
- **Dividendenhistorie, Splits, Monatskurse:** Mit einem Tarif, der Kursdaten enthält, kommen sie dazu
  (`pnpm run import:history`, drei Abrufe je Aktie; Monatsschlusskurse seit 1990). Die Bewertung nimmt die Dividenden dann aus
  der Historie (ohne Sonderzahlungen, nach Kalenderjahr des Ex-Tags; für das laufende Kalenderjahr die Zahlungen der letzten zwölf Monate), sofern sie zur Rechnung aus gezahlter Summe und Aktienzahl
  passt (Abstand höchstens Faktor 2). Passt sie nicht und entspricht der Abstand einem Aktiensplit, gelten die Zahlen je Aktie
  als nicht bereinigt, und der Titel wird im Screening ausgeblendet. Die Monatskurse nutzt der Rückblick (Abschnitt 8).
- **Kurse:** Tagesschlusskurse von EODHD. Sperrt der Tarif die Kurshistorie (Tarif „Fundamentals“), liefert die Symbolsuche den
  letzten Schlusskurs; das kostet ebenfalls einen Abruf je Aktie. Mit großem Tagesbudget holt der Abgleich die Schlusskurse je
  Börse in einem Sammelabruf (zählt als 100 Abrufe), sobald dort mindestens 150 Titel anstehen. Ein Kurs kann je Aktie von Hand
  eingetragen werden, solange der Anbieter keinen liefert. Der Kurs wird über die Euro-Referenzkurse in die Berichtswährung
  umgerechnet; Kurse in Unterwährungen (Pence, Agorot, Cent) vorher in die Hauptwährung.
- **Wechselkurse:** EZB-Referenzkurse. Währungen, die die EZB nicht führt (Tenge bei Halyk), kommen von open.er-api.com (frei
  mit Quellenangabe). Portfolios werden in Euro geführt.
- **Bezugsgrößen:** Inflationsprognosen des IWF (World Economic Outlook, `src/data/reference.ts`) je Währung und die Rendite
  der zehnjährigen Euro-Staatsanleihe bester Bonität aus der Zinsstrukturkurve der EZB, beide in `reference_rates`.
- **Stammdaten:** Branche (und GICS-Sektor), Land und Kontinent des Sitzes, Berichts- und Kurswährung, Gründungsjahr. Im
  Datenvorrat kommen sie ungeprüft vom Anbieter (das Land ist bei Hinterlegungsscheinen das der Börse). Das Gründungsjahr wird
  aus dem Beschreibungstext gelesen. Finanzwert ist, was der Anbieter unter „Financial Services“ führt; Immobilienwert, was er
  unter „Real Estate“ führt, sofern der GICS-Sektor nicht widerspricht (der Anbieter führt Anleihen von Versorgern ebenfalls als
  REIT).
- **Datenvorrat:** Neben der Watchlist liegen die Fundamentaldaten der Bestandteile von rund 30 Indizes in der Datenbank (USA
  mit Russell 1000 und 2000 und NYSE Composite, Europa mit STOXX 600, FTSE All-Share, HDAX, SDAX, CAC All Shares und den
  nordischen und polnischen Gesamtindizes, dazu Kanada, Australien, Korea, Brasilien und Mexiko). Seit dem 20.11.2026 kommen
  Taiwan (Taiwan Weighted), China (CSI 300), Thailand (SET) und Indonesien (Jakarta Composite) dazu sowie alle Stammaktien der
  Börsen in Johannesburg, Kuala Lumpur, Athen, Prag, Budapest, Bukarest, Santiago, Lima und Buenos Aires. Die Börsen in
  Mailand, Tokio, Hongkong, Tel Aviv und Indien führt der Anbieter nicht (für die Bestandteile von TA-125 und NIFTY 50 gibt es
  weder Abschlüsse noch Kurse); Mailänder Titel werden über ihre deutsche Notiz geladen, israelische und indische nur über
  Notizen in den USA oder London. Welche Märkte tatsächlich abgedeckt sind, zeigt die Seite „Abgedeckte Märkte“ im
  Datenvorrat. Titel der Watchlist und gehaltene Titel bekommen einen Tagesstand mit Verlauf, der Datenvorrat nur eine
  Momentaufnahme für das Screening. Die Rückflussrendite hält dafür Eingaben, Risikowert und innere Rendite fest (`screening`),
  jede andere Strategie ihre Kennzahl für alle Titel (`strategy_screening`, `recomputeAll`), zweifelhafte Werte nur auf Wunsch
  und ans Ende; danach reiht der Datenvorrat, je nachdem, welche Strategie gewählt ist, und die Aktienseite blättert in
  derselben Liste, über Seitengrenzen und auch dann weiter, wenn der Titel gerade aus dem Filter fällt (`stockpileNeighbours`). Diese Kennzahlen rechnet der tägliche Abgleich neu, außerdem der Worker beim Start, wenn sich die Version der
  Rechnung irgendeiner Strategie geändert hat (`calcStamp`); ein Neurechnen zwischendurch lässt sie stehen.
- **Screening des Datenvorrats:** nur Stammaktien. Ausländische Unternehmen in Buenos Aires notieren als CEDEAR, ein Zertifikat
  mit eigenem Bezugsverhältnis; der Anbieter führt sie als Stammaktie, die Anwendung markiert sie als CEDEAR und lässt sie aus.
- **Zweite Quelle Yahoo Finance:** Führt EODHD einen Titel nicht oder ohne Jahresabschlüsse (Tokio, Hongkong, Indien, Tel
  Aviv), nimmt „Titel aufnehmen“ ihn über Yahoo auf (`src/data/yahoo.ts`), außer er steht schon ohne ISIN in der Datenbank
  (`src/data/isinMatch.ts`, wie beim Abgleich, 6.1; dann bekommt der vorhandene Titel sie): Suche nach der ISIN, Notiz an der Heimatbörse laut
  Land der ISIN, Name, Währung und Sektor von dort, Land aus der ISIN. Der Titel trägt die Quelle „yahoo“, eine Kennung mit
  `.YAHOO` am Ende (beide Anbieter kennen etwa `0700.HK`) und sein Kürzel bei Yahoo, das sich auf der Aktienseite ändern lässt,
  falls die Suche eine falsche Notiz fand; ein neues Kürzel muss Kurse liefern. Beim Aufnehmen und bei „Daten aktualisieren“
  kommen die ganze Historie (Monatskurse, Dividenden, Splits) und die Tageskurse eines Jahres, im täglichen Abgleich die
  Tageskurse seit dem letzten gespeicherten und etwa wöchentlich die Historie (4.2), ohne Budget und neben EODHD her. Yahoo liefert Kurse und Dividenden
  splitbereinigt; Abschlüsse gibt es von dort nicht, solche Titel rechnet die Rückflussrendite erst nach dem CSV-Import. Beide
  Schnittstellen sind inoffiziell und ohne Zusage; scheitert ein Abruf an drei Abgleichen in Folge, warnt die Seite „Abgleich“,
  und der Kurs gilt wie jeder andere nach 30 Tagen als veraltet. Die Positionen eines Wikifolios nennen keinen Kurs; die eines
  comdirect-Depots zählen mit dem Kurswert der Bank, bis der Titel aufgenommen ist.
- **Einzelne Titel** außerhalb der Indizes werden über ihre ISIN geladen (`pnpm run import:isin`) und kommen auf die Watchlist.
  Die Positionen der Vorbild-Wikifolios (des Buchautors) stehen nur angemeldeten Nutzern offen und lassen sich deshalb nicht
  automatisch abrufen; die Portfolio-Tabelle wird kopiert und als Textdatei übergeben.
- **CSV:** Jede Kennzahl kann per CSV eingetragen und korrigiert werden (`pnpm run import:fundamentals`; bereinigte Gewinne,
  Titel ohne Anbieterdaten).
- **Abschlüsse aus dem Geschäftsbericht:** Für Titel, die ein Verwalter gezielt bewerten will (meist solche ohne Abschlüsse
  bei EODHD), liest Gemini (Modell aus den Einstellungen, Vorgabe `gemini-3.8-flash`) einen Geschäftsbericht und schlägt die Jahreszeilen vor (Seite
  `/aktie/<id>/abschluesse`, `src/data/annualReport.ts`). Nur der Verwalter und nur auf Anstoß, weil jeder Aufruf je nach
  Länge meist wenige Cent kostet; ohne Schlüssel für Gemini geht es nicht. Gemini braucht dafür oft mehrere Minuten, länger als die
  100 Sekunden, nach denen Cloudflare eine Anfrage abbricht: Der Vorschlag läuft nach der Antwort an den Browser im Server
  weiter (`after`, Stand in `raw_documents`, Art `bericht-lauf`), die Seite zeigt „läuft“ und holt den Vorschlag selbst, sobald er da ist (6, Läufe im Hintergrund); nach
  acht Minuten ohne Antwort gilt er als gescheitert. Der Bericht ist eine Adresse (ein PDF geht so, wie es ist, an Gemini, eine Seite
  als Text) oder ein hochgeladenes PDF bis 20 MB. Gemini antwortet nach festem Schema (JSON-Modus) mit allen
  Spalten des CSV-Imports, Beträgen in ganzen Einheiten der Berichtswährung und einer Fundstelle je Jahr; zum Abgleich der
  Einheiten bekommt es die letzten drei gespeicherten Jahre. Der Vorschlag liegt als CSV zur Prüfung neben den gespeicherten
  Jahren (neue Jahre und Abweichungen über 1 % markiert, mit Verbrauch und ungefähren Kosten), lässt sich bearbeiten und
  wird erst mit „Geprüft, speichern“ übernommen: Quelle `bericht` an jeder Zeile, Bericht und Fundstellen bleiben mit dem
  Tag des Speicherns im Rohdatenspeicher (`raw_documents`, Art `bericht-vorschlag`), danach wird die Bewertung neu gerechnet.
  „Auffrischen“ von Hand überschreibt die Jahre, die EODHD selbst liefert, wie beim CSV-Import; der nächtliche Abgleich nicht (4.2).
- **Ist-Positionen:** je Portfolio nach seiner Art, die beim Anlegen gewählt und später umgestellt wird: Depot bei der comdirect
  (Übernahme auf Knopfdruck, Abschnitt 6.1; Depot aus den Depots, die ein Abruf schon gesehen hat, oder beim ersten Abruf
  gewählt), eigenes Wikifolio (Abgleich, sobald Symbol und die Schlüssel des Nutzers da sind; bis dahin von Hand) oder von Hand. Von Hand
  pflegbar ist jedes Portfolio, das nicht gerade aus wikifolio abgleicht. Jede Aktie trägt dazu ihre ISIN aus den Stammdaten des Anbieters oder aus der Aufnahme über die ISIN.
- **wikifolio:** Ein eigenes Wikifolio wird über die offizielle Trading-API angebunden (`src/data/wikifolio.ts`, ADR 0002); die
  Schlüssel (Client- und User-API-Key) gibt wikifolio nach schriftlicher Zustimmung aus; jeder Nutzer hinterlegt seine auf der
  Seite „Konto“, der Abgleich meldet sich je Nutzer mit dessen Schlüsseln an. Das Symbol
  steht am Portfolio; solange es mit Schlüsseln abgleicht, lässt sich der Bestand nicht von Hand ändern, aus der comdirect nie. Der Abgleich
  (`src/jobs/wikifolio.ts`) übernimmt Bargeld und Stückzahlen und ordnet Positionen über die ISIN zu, bei mehreren Notizen nach
  derselben Reihenfolge wie die comdirect (6.1). Fehlt die ISIN in der Datenbank, schlägt er sie wie dort bei EODHD und
  dann bei Yahoo nach (`src/jobs/isinLookup.ts`, je ISIN ein Abruf bei EODHD) und ordnet sie einer Notiz zu, die schon in der Datenbank steht;
  neue Titel nimmt er nicht auf. Positionen ohne passende Aktie stehen mit ihrem Einstandswert unter sonstige
  Anlagen und werden auf der Portfolioseite genannt; aufgenommen werden sie von Hand über den Datenvorrat. Das Anlageuniversum
  (Strategie 7.1) kommt seitenweise mit höchstens 1000 ISINs je Abruf und wird höchstens einmal je Woche geladen; gespeichert
  werden alle seine ISINs (`tradable_isins`), die Aktien hängen beim Lesen über ihre ISIN daran. Eine Aktie, die nach dem Laden
  dazukommt oder deren ISIN erst dann gefunden wird, ist damit sofort handelbar. Ohne Schlüssel bleibt der letzte Stand stehen. Orders gibt die Anwendung noch nicht auf.
- **Lizenz:** Der Tarif ist ein Privattarif für einen einzelnen Nutzer. Die Daten dürfen lokal gespeichert, aber nicht für
  andere angezeigt werden (9).

### 4.1 Plausibilitätsprüfung

Eine grobe Prüfung, ob Kurs und Fundamentaldaten zusammenpassen (`doubtfulNumbers` in `src/strategies/rueckflussrendite/valuation/valuation.ts`). Sie fängt
vor allem Hinterlegungsscheine, deren Zahlen sich auf eine andere Stückelung oder Währung beziehen, trifft aber auch echte
Sonderfälle. Als unplausibel gelten ein Rückflussniveau über 30 % des Kurses, ein Kurs unter dem Doppelten des Gewinnniveaus
und ein Aktiensplit, um den die Zahlen je Aktie offenbar nicht bereinigt sind.

- Im Datenvorrat werden solche Titel ausgeblendet; Rückblick und Vorwärtsprotokoll (Arm „zahlen“) lassen sie aus.
- Titel der Watchlist und gehaltene Titel werden markiert: Die Seite Watchlist stellt sie ans Ende, Aktien- und Portfolioseite nennen
  den Grund, und ihre Rendite zählt nicht in den Schnitt des Portfolios. Das Zielportfolio kauft sie nicht; gehaltene bleiben
  stehen, bis der Nutzer die Zahlen geprüft hat (Strategie 7.1, 7.4).
- Nur in der Anwendung, nicht im Rückblick (dort verschlechterte die Prüfung das Ergebnis, Strategie 11.20), gelten zusätzlich
  als unplausibel: eine Aktienzahl, die zeitweise die Stückelung wechselt, also um mindestens das Dreifache springt und später
  ungefähr zurück (Datenfehler; XYF, NLB; echte Kapitalmaßnahmen und Gratisaktien kehren nicht zurück und zählen nicht), und
  ein Split nach dem letzten Abschluss, solange nicht
  erkennbar ist, ob dessen Zahlen bereinigt sind (Sandisk 2026; nur in der Anwendung, der Rückblick überspringt solche Monate
  selbst). Liegt der Split nach dem Ende des letzten Geschäftsjahrs, gilt er erst als bereinigt, wenn der Anbieter ein Quartal
  danach führt und die Aktienzahl der Notiz zum Abschluss passt (`openSplit` in `src/data/plausibility.ts`). Beide bleiben auch bei einem Rückflussniveau von Hand bestehen, weil es die übrigen Werte je Aktie nicht behebt.
  Ebenfalls nur in der Anwendung: Weist der letzte Abschluss mindestens das Dreifache der Dividende aus, die der Titel im Jahr
  des Abschlusses oder im Jahr davor gezahlt hat (`plausibilitaet.dividende`), verbrieft der Titel nur einen Bruchteil der
  Aktie, auf die sich Aktienzahl und Werte je Aktie beziehen (Lindt: Partizipationsschein zu einem Zehntel der Namenaktie,
  Rendite 30 % statt 5 %; ebenso Partizipationsscheine von Kantonalbanken, Vorzugspapiere mit den Zahlen der Stammaktie,
  Hinterlegungsscheine). Nur diese Richtung, weil sie die Rendite überzeichnet. Ein Rückflussniveau von Hand hebt die Warnung
  auf, weil die Dividendenhistorie manchmal selbst falsch ist (Halyk: Beträge in anderer Einheit). Dasselbe gilt für eine
  Aktienzahl, die um mindestens das Doppelte von der der Notiz abweicht (`plausibilitaet.stueckzahl`; Halyk, Samsung und
  NLB als Hinterlegungsscheine, OPAP nach der Fusion mit Allwyn). Beide Warnungen entfallen auch, wenn jemand die Zahlen mit dem Geschäftsbericht verglichen und bestätigt hat (4.3).
  Im Datenvorrat gilt zusätzlich ein Kurs als unbrauchbar, der mehr als 30 Tage hinter dem jüngsten Kurs seiner Börse liegt
  (`plausibilitaet.kursalter`); meist gehört er zu einem umbenannten oder eingestellten Kürzel (ASGN → EFOR). Veralten alle
  Kurse einer Börse gemeinsam (Abgleich ausgesetzt, ältere Kopie der Datenbank), gilt das nicht.
- Hinweise „Daten prüfen“ auf der Aktienseite (`src/strategies/rueckflussrendite/valuation/dataChecks.ts`, nur Anwendung, ohne Wirkung auf die Rechnung):
  Berichtswährung passt weder zum Sitzland noch ist sie USD, EUR oder GBP (HDFC in TWD); Finanzwert nach GICS oder ohne Sektor,
  aber nicht als Finanzwert geführt (Kaspi, Bank of Cyprus); Dividendenhistorie endet mehr als ein Jahr vor dem letzten
  Abschluss, obwohl die letzten beiden Abschlüsse gezahlte Dividenden ausweisen (fehlende Zahlungen wie bei Acsion oder ein
  Abschluss, der Zinsen und Minderheiten mitzählt, wie bei chinesischen Titeln); Netto-Rückkäufe über 5 % des Kurses je Jahr bei nicht gesunkener
  Aktienzahl (Stabilus, PGAS); EBIT über dem Umsatz, fehlender operativer Cashflow in mindestens zwei, Schulden ohne
  Zinsaufwand in mindestens zwei der letzten fünf Jahre; eine Dividende der letzten drei Jahre über dem 2,5-Fachen der
  Zahlungen derselben Art im Jahr davor und danach, ohne Kennzeichnung als Sonderzahlung; zwei Schlussdividenden in einem Kalenderjahr der letzten drei Jahre. Ein Split im
  Fenster der Rückkäufe schaltet deren Hinweis ab; Unterwährungen (GBX, ZAC) zählen als Hauptwährung. Die Muster stammen aus der Opus-Bewertung von 150 Titeln; als
  Regeln für die Rechnung sind die beiden Dividendenmuster geprüft und verworfen (Strategie 11.21, 11.22).
- Ist das Rückflussniveau von Hand gesetzt, entfallen die Grenzen für Rückfluss und Kurs-Gewinn-Verhältnis: Wer es setzt, hat
  Kurs und Zahlen angesehen, und ein sehr niedriges KGV kann echt sein, wenn der Markt einen Gewinneinbruch erwartet (FinVolution
  nach dem Zinsdeckel 2025). Ein unbereinigter Split wird weiter gemeldet. Rückblick und Vorwärtsprotokoll rechnen ohne Werte von
  Hand und sind nicht betroffen.
- Aktienseite (bei „Kurs“) und Watchlist zeigen das KGV als Kurs geteilt durch das Gewinnniveau (Strategie 3.3), nicht durch den
  Gewinn eines einzelnen Jahres.
- Die früheren Schwellen (20 % und das Dreifache) trafen, was der Autor als Gelegenheit nennt: Petrobras, Halyk und Stalexport
  mit rund 20 % Ausschüttung, Höegh Autoliners mit über 25 % und einem Kurs beim Dreifachen des Gewinns. Über den heutigen
  Schwellen liegen im Datenvorrat fast nur Vorzugspapiere und Hinterlegungsscheine.
- Die Bewertung meldet, wenn der letzte Abschluss älter als zwei Jahre ist.
- Kurssprünge ohne Split (`src/data/priceJumps.ts`): Ein Schlusskurs der letzten 30 Tage beim mehr als 2,5-Fachen oder unter dem
  0,4-Fachen des vorigen, ohne Split höchstens sieben Tage daneben, steht als Warnung auf der Aktienseite und, für Titel der
  Watchlisten und Bestände, oben im Abgleich. Der Kurs bleibt gespeichert und zählt weiter; ein echter Einbruch soll nicht
  verschwinden. Meist ist es ein Fehler des Anbieters (999999.9999) oder ein Split, den die Historie noch nicht kennt.

### 4.2 Betrieb nach der Kündigung des Tarifs

Die Anwendung ist so gebaut, dass sie mit dem kostenlosen Tarif (20 Abrufe am Tag) weiterläuft:

- **Vor der Kündigung:** `pnpm run import:index --auffrischen` lädt alle gespeicherten Titel noch einmal, damit die jüngsten
  Abschlüsse enthalten sind. Danach die Datenbankdatei sichern.
- **Kurse:** Der tägliche Abgleich fragt das Tagesbudget des Kontos ab und hält zwei Abrufe in Reserve. Reicht es nicht für alle
  Titel, kommen zuerst gehaltene Aktien, dann die Watchlist, jeweils die mit dem ältesten Kurs zuerst. Der Rest folgt am
  nächsten Tag; die Watchlist meldet das. Bei 18 Abrufen am Tag sind bis zu 18 Titel täglich aktuell, 36 Titel jeden zweiten
  Tag.
- **Splits:** Für gehaltene und beobachtete Titel mit Rückflussniveau von Hand, gemeinsam oder als eigener Wert eines Nutzers, holt
  der Abgleich aus dem verbleibenden Budget täglich die Splits (ein Abruf je Titel); siehe Abschnitt 2.
- **Dividenden:** Aus dem Rest des Budgets frischt der Abgleich Dividenden und Splits der gehaltenen und beobachteten Titel auf,
  wenn sie fehlen oder älter als sieben Tage sind (`src/sync/dividendRefresh.ts`, zwei Abrufe je Titel): je Lauf ein Siebtel der
  Titel, mindestens zehn, nie geladene zuerst, dann gehaltene, dann die ältesten. Titel von Yahoo laufen mit, ohne Budget. Eine
  leere Antwort löscht keine bekannten Zahlungen; Fehler stehen im Protokoll des Laufs und machen ihn nicht unvollständig. Der
  übrige Datenvorrat bekommt neue Dividenden nur über den Lauf „Dividenden und Splits laden“.
- **Datenvorrat:** Er bekommt nur Kurse, wenn das Budget über 500 Abrufen liegt, also in einem bezahlten Tarif. Danach altern
  seine Kurse; das Screening zeigt das Kursdatum. Für einen einzelnen Titel lässt sich der Kurs von Hand eintragen oder der Titel
  auf die Watchlist nehmen.
- **Jahresabschlüsse:** Enthält der Tarif sie, frischt der Abgleich sie nach Kursen und Dividenden auf, zehn Abrufe je Titel
  (`src/sync/fundamentalsRefresh.ts`), und rechnet noch im selben Lauf damit. Gehaltene und beobachtete Titel sind nach sieben
  Tagen fällig: je Lauf ein Siebtel, mindestens zehn, nie geladene zuerst, dann gehaltene, dann die ältesten. Der Datenvorrat ist
  nach 30 Tagen fällig: je Lauf ein Dreißigstel, höchstens ein Viertel des Restbudgets, und nur bei einem Budget über 500
  Abrufen. Ein vergeblicher Abruf zählt als Versuch, damit Titel ohne Antwort die übrigen nicht aufhalten. Eine leere Antwort löscht
  nichts. Jahre aus einem Geschäftsbericht oder per CSV überschreibt der Abgleich nicht, das tut nur „Auffrischen“ von Hand.
  Sperrt der Tarif die Daten, ist das Tageslimit erreicht oder fällt der Anbieter aus (zehn Störungen in Folge), endet das
  Auffrischen; der Abgleich gilt trotzdem als vollständig, der Grund steht im Protokoll.
- **Neue Geschäftsjahre ohne diesen Tarif:** einmal im Jahr den Tarif für einen Monat buchen (der Abgleich frischt dann selbst
  auf), oder die Zahlen einzelner Titel per CSV eintragen.
- **Neue Titel**, die nicht im Datenvorrat liegen, brauchen den bezahlten Tarif oder die CSV-Eingabe.
- **Mehr als etwa 20 Titel mit täglichem Kurs:** Tarif „EOD Historical Data“ für rund 20 € im Monat (100.000 Abrufe am Tag).

### 4.3 Datenstand: Gegenproben und zweite Quelle

Kein Portfolio kauft oder stockt auf, was nicht bestätigt ist (Strategie 7.1). Jeder Titel hat einen Datenstand
(`src/data/dataStatus.ts`), für alle Strategien und Nutzer gleich:

- **widersprüchlich:** Eine Gegenprobe schlägt an: Aktienzahl gegen die der Notiz, Dividende im Abschluss gegen die gezahlte (hier in
  Berichtswährung umgerechnet), ein Split ohne Beleg für die Bereinigung, oder die Meldungen bei der SEC oder der Geschäftsbericht weichen ab. Anders als in
  4.1 hebt ein Rückflussniveau von Hand keinen Widerspruch auf.
- **bestätigt:** Kein offener Widerspruch, und SEC oder Geschäftsbericht bestätigen die Zahlen.
- **unbestätigt:** alles andere, auch ein Titel ohne Abschlüsse.

Woher die Werte kommen:

- **Aktienzahl der Notiz:** Börsenwert laut Anbieter durch den Kurs am Tag des Abrufs, dazu das jüngste Quartal und das Ende
  des letzten Geschäftsjahrs (`stocks.provider_shares`, `provider_quarter`, `last_report`). Gesetzt beim Laden der Abschlüsse; für ältere Titel trägt das erste Neurechnen sie aus den gespeicherten Antworten nach.
- **SEC:** Der tägliche Abgleich und „Daten aktualisieren“ vergleichen gehaltene und beobachtete Titel mit CIK mit den dort gemeldeten
  Zahlen (`src/data/sec.ts`, kostenlos, höchstens 50 Titel je Lauf): Gewinn, Eigenkapital und Bilanzsumme der letzten drei
  Geschäftsjahre auf 10 %, Aktienzahl auf 10 %, Dividenden auf das Anderthalbfache. Bei Hinterlegungsscheinen darf die Aktienzahl in
  einem festen Verhältnis abweichen, wenn sie zur Notiz passt. Es genügt, dass einer der üblichen Posten passt. Fehlt das letzte
  Geschäftsjahr dort, bleibt der Titel unbestätigt. Verglichen wird neu, wenn sich die Zahlen ändern, sonst nach sieben Tagen,
  solange nichts bestätigt ist. Fällt die SEC aus, bleibt der letzte Stand; der Abgleich gilt trotzdem als vollständig.
- **Gemini:** Was die SEC nicht bestätigt, vergleicht der Lauf „Daten nachprüfen“ mit dem Geschäftsbericht (`src/data/reportCheck.ts`,
  `src/jobs/dataCheck.ts`, braucht den Schlüssel für Gemini). Gemini sucht den Bericht im Netz und nennt Aktienzahl, Gewinn und Dividende
  daraus; unsere Zahlen stehen nicht in der Anfrage. Den Vergleich macht die Anwendung: Aktienzahl (verwässert, unverwässert oder am
  Stichtag) und Gewinn (je Aktie oder Konzerngewinn) auf 10 %, Dividende (beschlossen, gezahlt oder als Summe) auf 15 %, aus anderer
  Währung umgerechnet auf 25 %, bei Hinterlegungsscheinen je Schein. Bestätigt ist ein Titel nur, wenn alle drei passen und der
  Bericht vom Unternehmen stammt und zum selben Geschäftsjahr gehört. Fehlt etwas, bleibt er unbestätigt mit dem Grund. Gesucht wird erst
  mit wenig Denkaufwand; nur wenn dabei keine Bestätigung herauskommt, entscheidet eine gründliche Suche. Der Vergleich
  klärt die Gegenprobe zur Dividende, die zur Aktienzahl nur bei einem Hinterlegungsschein, den Split und einen Widerspruch der SEC
  nie. Eingestellt wird der Lauf nach dem täglichen Abgleich für gehaltene und beobachtete Titel (höchstens 40, derselbe Titel mit
  denselben Zahlen frühestens nach 30 Tagen wieder; das gilt auch für den Knopf der Portfolioseite, nicht für den der Aktienseite), nach „Kandidaten vorbereiten“ für neu aufgenommene und mit einem Knopf auf der
  Aktien- und der Portfolioseite; er fragt zuerst die SEC. Die Seite nennt den Bericht mit Link. Ein Abbruch (Zeitlimit, Ausfall)
  hinterlässt keinen Vermerk, der nächste Abgleich versucht es wieder. Diese Läufe warten nicht auf andere und halten keine auf
  (6, Läufe nebeneinander).
- **Von Hand:** Die Aktienseite zeigt Aktienzahl, Gewinn und Dividende je Aktie des letzten Abschlusses; der Verwalter vergleicht sie mit
  dem Geschäftsbericht und bestätigt. Bekannte Widersprüche sperren danach nicht mehr, außer dem Split: Den zeigt der Bericht
  nicht, weil er selbst von vorher ist. Die Bestätigung lässt sich zurücknehmen und geht dem Befund von Gemini vor. Aus einem Portfolio
  oder der Watchlist führt der Knopf gleich zum nächsten gesperrten Titel derselben Liste (`src/app/unconfirmed.ts`).

Eine Bestätigung gilt auch für neue Geschäftsjahre, solange die Aktienzahl um höchstens ein Viertel und die Dividende je Aktie um
höchstens das Doppelte abweicht; sonst meldet die Aktienseite, dass sie erneut zu vergleichen ist. Die Vermerke stehen in
`data_checks`. Die Portfolioseite und die Übersicht nennen Titel, die nur deshalb nicht gekauft werden, die Watchlist kennzeichnet Kandidaten mit
„Daten offen“. Musterportfolios kaufen ohne Bestätigung, weil
sie ohne Geld die Strategie prüfen; Rückblick und Vorwärtsprotokoll kennen den Datenstand nicht.

## 5. Arbeitsablauf

| Auslöser                             | Was passiert                                                                                                                                           |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Täglich nach Börsenschluss           | Bestand der Wikifolios abgleichen, Kurse, Wechselkurse, Bezugsgrößen, fällige Dividenden und Abschlüsse laden, Zielportfolios rechnen, Stand speichern |
| Knopf „Bestand abgleichen“           | Bestand eines Wikifolios sofort abgleichen, z. B. nach einer ausgeführten Order                                                                        |
| Erster Abgleich eines Monats         | Eintrag im Vorwärtsprotokoll je Arm und Profil (Abschnitt 8.2)                                                                                         |
| Neue Fundamentaldaten                | Vorschläge neu rechnen; Hinweis „prüfen“, wenn sie sich seit der Bewertung verschoben haben (Strategie 7.5)                                            |
| Bewertung älter als 12 Monate        | Hinweis „prüfen“ auf Watchlist und Aktienseite; der Titel bleibt zulässig                                                                              |
| Fehlender Urteilsfaktor oder Eingabe | Aufgabe „Bewertung unvollständig“                                                                                                                      |
| Neue `CALC_VERSION`                  | Der Worker rechnet alle gespeicherten Stände neu (`recomputeAll`); ältere Tagesstände im Verlauf bleiben, wie sie waren                                |

Der tägliche Abgleich läuft mit `mise run sync`, im Betrieb nachts im LXC (`investing-sync.timer`), für die Titel aller
Watchlists aller Nutzer und aller Portfolios. Er holt Kurse ab dem letzten
gespeicherten Tag (höchstens ein Jahr zurück), sodass nach einer Pause keine Lücke bleibt, und richtet sich nach dem
Tagesbudget des Tarifs (4.2). Auf der Seite „Abgleich“ lässt sich der nächtliche Lauf ausschalten, etwa um das Tagesbudget für
Arbeit an einer lokalen Kopie freizuhalten; von Hand startet er dort weiterhin. Scheitert der Abruf für einen Titel, läuft der
Abgleich weiter und rechnet mit dem letzten bekannten Kurs; die Watchlist zeigt, ob der letzte Lauf vollständig war.

Der tägliche Stand (Annahmen, Risikowert, innere Rendite, Zielportfolio, `CALC_VERSION`) wird dauerhaft gespeichert. Er ist
zugleich der Prüfstand für „Bewertung prüfen“ und Grundlage, um die Risikoeinstufung später an der tatsächlichen Entwicklung
zu prüfen.

## 6. Anwendung

- **Nutzer** (ADR 0003): feste Liste erlaubter Google-Konten in Cloudflare Access vor dem Tunnel (ADR 0001), keine eigene
  Passwortverwaltung. Die Anwendung prüft bei jeder Anfrage das Token von Access (`Cf-Access-Jwt-Assertion`, RS256) gegen die
  Schlüssel unter `https://<CF_ACCESS_TEAM_DOMAIN>/cdn-cgi/access/certs` (eine Stunde zwischengespeichert, bei unbekanntem
  Schlüssel neu geladen), die Kennung der Access-Anwendung (`CF_ACCESS_AUD`) und die Gültigkeit, und legt zur E-Mail-Adresse
  beim ersten Besuch einen Nutzer an (`src/app/session.ts`, `src/auth/`). Ohne gültiges Token antwortet jede Seite mit
  „Kein Zugang“ (Status 403); nur `/healthz` bleibt offen. Lokal gilt `INVESTING_DEV_USER` aus `.env.local`: unter
  `next dev` immer, wenn er gesetzt ist (`.env.local` trägt auch die Access-Einstellung für den LXC), sonst nur ohne
  Access-Einstellung (Rauchtest des Images); im LXC steht er nicht in der Umgebung. Der Name eines Nutzers ist anfangs der Teil der Adresse vor dem `@`
  und lässt sich auf der Seite „Konto“ ändern; er steht an seinen Rückmeldungen zu Szenarien.
- **Gemeinsam und je Nutzer:** Datenstamm, Datenvorrat, Abgleich, Strategien, Bewertungen (Annahmen, Risikofaktoren, Kurs von
  Hand), Rückblick und Vorwärtsprotokoll teilen sich alle. Portfolios (auch Musterportfolios), Watchlists und die gesehenen
  comdirect-Depots gehören einem Nutzer; kein Nutzer sieht die eines anderen, eine fremde Portfolio-Adresse ist „nicht
  gefunden“. Jeder kann mehrere Portfolios führen, jedes mit genau einer Strategie und einem ihrer Profile (bei der
  Rückflussrendite Strategie 7.3). Den Datenstamm teilen sich alle Strategien, die Watchlist führt jede für sich. Der
  Abgleich hält die Titel aller Watchlists aller Nutzer aktuell; das Vorwärtsprotokoll misst die Watchlist des ersten Nutzers.
  Die Daten aus der Zeit vor den Nutzern gehören dem ersten Nutzer; die erste Anmeldung einer Adresse aus `ADMIN_EMAILS`
  übernimmt ihn.
- **Eigene Werte:** Die Bewertung eines Titels ist gemeinsam; ihre Werte von Hand (Rückflussniveau, Wachstum, Risiko- und
  Urteilsfaktoren) schreiben der Verwalter und die Einstufungen. Jeder andere Nutzer speichert auf der Aktienseite stattdessen
  eigene Werte (Tabelle `input_overrides`): Sie gelten nur für ihn, in seiner Watchlist, auf seiner Aktienseite und in seinen
  Portfolios (auch in ihren Tagesständen beim Abgleich); alle anderen rechnen mit der gemeinsamen Bewertung. Ein Feld gleich dem
  gemeinsamen Wert oder leer nimmt den eigenen Wert zurück. Die Aktienseite markiert jeden eigenen Wert mit dem gemeinsamen
  daneben und „zurücksetzen“ (einzeln oder alle). Den Tag der Bewertung und den Prüfstand („Bewertung prüfen“) setzt nur die
  gemeinsame Bewertung; Datenvorrat, Vorwärtsprotokoll und Rückblick kennen keine eigenen Werte.
- **Verwalter** (`ADMIN_EMAILS`, durch Komma getrennt): Nur er nimmt Titel auf, startet Abgleich und Läufe, stuft ohne
  Kontingent ein (andere aus ihrem Kontingent, 6.2), ändert die gemeinsamen Bewertungen und den Kurs von Hand und schaltet den nächtlichen Abgleich. Andere Nutzer sehen diese Bedienelemente nicht
  oder gesperrt; die Server Actions lehnen sie für sie ab. comdirect und wikifolio verbindet jeder mit seinen eigenen
  Zugangsdaten.
- **Prüfung der Oberfläche** (`mise run ui:audit`, `scripts/ui-audit.ts`): öffnet jede Seite gegen eine Kopie der Datenbank
  in Chrome, am Rechner (1440 × 900) und am Telefon (390 × 844), und meldet: Status außer 200; NaN, undefined und Ähnliches im
  Text; negative Zahlen mit Bindestrich und Zahlen mit Dezimalpunkt; seitlichen Überlauf am Telefon; Eingabefelder unter 16 px
  (Safari vergrößert sonst die Seite); Knöpfe und Felder unter 44 px Höhe (Apples Richtlinie), anderes Antippbares unter 24 px
  (WCAG 2.5.8), Links im Fließtext und in Tabellen ausgenommen; sichtbare Textblöcke über 140 Zeichen außer Lesetexten
  (`data-lesetext`). Er läuft vor jedem Commit an der Oberfläche, nicht in der CI (braucht Chrome und Daten).
- **Prüfung des Arbeitsalltags** (`mise run ui:alltag`, `scripts/ui-workday.ts`): stellt in einer Kopie der Datenbank einen
  Handelstag (ein Depot, ein Wikifolio, offene Bewertungen) und sucht in Chrome in beiden Größen zu jedem Handgriff den kürzesten
  Weg von der Watchlist, nur über sichtbare Links; ein zugeklapptes Menü kostet einen Klick. Er bricht, wenn ein Handgriff mehr
  Klicks oder Bildschirme braucht als in `src/app/workday.ts` erlaubt oder der Tag sich auf mehr als drei Seiten verteilt, und geht
  den Tag danach einmal wirklich durch. An wikifolio geht dabei nichts. Er läuft wie `ui:audit` von Hand.
- **Zahlen für Menschen** (Oberfläche, Hinweise der Bewertung, Protokolle der Läufe, Rückblick) sind deutsch geschrieben, negative
  mit echtem Minuszeichen (−), auf null gerundete ohne Vorzeichen (`src/numbers.ts`); `src/repo/numbers.test.ts` lässt
  `toFixed` und `toLocaleString` nur dort zu, wo eine Maschine liest.
- **Läufe nebeneinander** (`src/jobs/worker.ts`): Der Worker führt immer nur einen Lauf zur Zeit aus, der Reihe nach. Nur „Daten
  nachprüfen“ läuft daneben, auch mehrfach, mit zusammen höchstens sechs Titeln gleichzeitig (`DATA_CHECK_SLOTS`); ein einzeln
  angeklickter Titel kommt auch neben einem großen Lauf beim nächsten freien Platz dran. Meldet Gemini zu viele Anfragen, wiederholt
  die Anwendung sie mit wachsendem Abstand.
- **Unterbrochene Läufe** (`src/jobs/resume.ts`): Startet der Worker neu, etwa bei einem Deployment, geht ein laufender Lauf als neuer
  weiter; „Einstufen“ und „Kandidaten vorbereiten“ nur mit dem Rest. Nicht, wenn ihn jemand abgebrochen hat oder binnen einer Stunde
  schon ein Lauf derselben Art unterbrochen wurde: Dann bringt er vielleicht selbst den Worker um.
- **Läufe im Hintergrund auf der Seite** (`src/app/liveUpdate.tsx`): Wer auf der Portfolioseite mit wikifolio abgleicht
  (`wikifolioRun`; mit Balken, solange das Anlageuniversum lädt), auf der Aktienseite Daten aktualisiert oder
  Vorschläge holt, im Datenvorrat oder auf der Watchlist einstuft oder Abschlüsse aus dem Geschäftsbericht holt, bleibt, wo er
  ist: Die Server Action stellt den Lauf ein und leitet nicht um (`refresh()` statt `redirect`), die Seite springt also nicht
  nach oben; nur ungültige Angaben leiten mit Fehler um. Auch das Einstufen auf der Aktienseite ist ein Lauf (Art `judge` mit
  einem Titel, „neu recherchieren“ als `fresh`), weil es mit Recherche länger dauert, als Cloudflare eine Anfrage offen hält;
  ein zweiter Klick, solange der Titel eingestuft wird, kostet nichts. Solange ein Lauf für den Titel wartet oder läuft
  (`stockJobs`), steht oben ein Hinweis mit Spinner, der Knopf dazu ist gesperrt („Wird aktualisiert …“, „Wird eingestuft …“),
  und die Seite holt alle vier bis fünf Sekunden neue Daten (`router.refresh()`; Scrollstand und Eingaben bleiben, im
  Hintergrund wird nicht abgefragt). Ist der Lauf fertig, während die Seite offen ist, tauscht sie die Werte aus und meldet unten
  über der Tab-Leiste (auf der Bewertung über der Speicherleiste), was herauskam: neue Zahlen, neue Vorschläge mit Sprung zur
  Bewertung, oder „nicht gelungen“ mit der Zusammenfassung des Laufs; die Meldung bleibt, bis man sie schließt. Wer später kommt,
  sieht einfach die neuen Werte.
- **Seite „Nutzer“** (`/nutzer`, nur Verwalter): alle Nutzer mit Adresse, Name, erstem und letztem Besuch, Zahl der
  Portfolios und Titel auf Watchlists, dazu je Broker, ob Zugangsdaten hinterlegt sind (seit wann; „entfernen“ löscht sie,
  lesen kann sie hier niemand). „Ansehen“ zeigt die Anwendung, wie der Nutzer sie sieht: nur lesen (jede Server
  Action, die schreibt, lehnt ab), mit einem Hinweis oben und einem Knopf zum Beenden; jedes Ansehen wird mit Zeit
  protokolliert. „Löschen“ legt vorher eine Sicherung an (`data/backups` neben der Datenbank) und entfernt den Nutzer mit
  seinen Portfolios, Watchlists, Depots und Zugangsdaten; sich selbst und den ersten Nutzer löscht der Verwalter nicht.
- **Seite „Einstellungen“** (`/einstellungen`, nur Verwalter): Modell je Aufgabe mit Listenpreis und die Schlüssel von
  Anthropic und Google (3, Modelle und Schlüssel); angezeigt wird nur, woher ein Schlüssel kommt und seit wann.
- **Seite „Konto“** (`/konto`, jeder Nutzer): Adresse, Name (änderbar), Rolle, die eigenen Zugangsdaten zu comdirect und
  wikifolio (6.1; eintragen, ersetzen, entfernen, angezeigt werden sie nie, beim Ansehen nur der Stand) und wann ein
  Verwalter das Konto angesehen hat.
- **Umschalten zwischen Strategien:** Die gewählte Strategie gilt für die ganze Oberfläche (Watchlist, Seite „Strategie“ mit
  Szenarien und Änderungsprotokoll, Vorauswahl beim neuen Portfolio). Der Umschalter steht am Rechner im Menü „Strategie“, am Telefon hinter dem Personensymbol oben rechts;
  der Name der gewählten Strategie steht unter dem Namen der Anwendung. Die Wahl steht in der Adresse (`?strategie=<id>`), damit sich jede Ansicht teilen
  lässt; `src/proxy.ts` merkt sie ein Jahr im Cookie `strategie`, ohne Parameter gilt das Cookie, sonst die erste Strategie
  (`chosenStrategy` in `src/app/server.ts`, `src/app/strategyChoice.ts`). Vorab geladene Seiten (erkennbar nur mit `skipProxyUrlNormalize` in `next.config.ts`) und unbekannte Kennungen (alter Link) setzen das Cookie nicht; auf der Aktienseite trägt jeder Link und jedes Formular die gezeigte Strategie, damit Reiter, Blättern und Speichern in derselben Ansicht bleiben; mit unbekannter Kennung in der Adresse gilt die gemerkte Wahl. Der Proxy kennt die Kennungen aus `src/strategies/ids.ts`. Wo
  die Wahl den Inhalt nicht ändert (Portfolio, Aktie, Märkte, Abgleich), sagt ein Hinweis unter dem Umschalter warum. Ein
  Portfolio rechnet immer nach seinem eigenen Paar aus Strategie und Profil; die Karte „Strategien im Vergleich“ nennt für
  jedes Paar Titel und Baranteil im Ziel, die Kennzahl im Schnitt, Zahl der Aufträge und Umschichtung, und ein Klick zeigt Ist
  gegen Ziel nach diesem Paar als Vorschau (`?vorschau=<id>:<profil>`), ohne es zu speichern, mit einem Knopf zum Übernehmen. Teure Zwischenergebnisse (Bewertungen der Rückflussrendite) rechnet eine
  Seite dafür je Titel nur einmal (`ScoreCache`, `src/strategies/strategy.ts`).
- **Musterportfolio** (GLOSSARY): vierte Art eines Portfolios neben von Hand, comdirect und wikifolio, angelegt mit Strategie,
  Profil und Startkapital (Standard 100 000 €). Beim Anlegen und mit jedem täglichen Abgleich (`snapshotPortfolio` mit
  `follow` im Neurechnen nach dem Abgleich) setzt es die Vorschläge um; ein Neurechnen zwischendurch (Urteil gesetzt, Vorfilter,
  „Neu rechnen“) bucht nur Splits und Dividenden und hält den Tagesstand fest: erst die Verkäufe ganz, dann die Käufe aus dem Bargeld, zum letzten Kurs in Euro,
  ohne Kosten, mit Bruchstücken; reicht das Bargeld nicht, werden alle Käufe gekürzt; Titel ohne Kurs bleiben stehen
  (`src/portfolio/musterportfolio.ts`). Vor den Vorschlägen bucht es alle Splits (Stückzahl mal Verhältnis) und Dividenden
  (damals gehaltene Stückzahl, auf heutige Aktien umgerechnet, mal Zahlung, zum Wechselkurs des Ex-Tags in Euro, auch
  Sonderzahlungen, ohne Quellensteuer) seit dem Start, die noch nicht gebucht sind (`settleCorporateActions`); einen Split erst, wenn
  der letzte Kurs vom Tag des Splits oder später ist, damit nicht mehr Stück zum Kurs davor zählen; so kommen auch
  Ereignisse an, die der Abgleich erst Wochen später lädt. Gebucht ist ein Ereignis je Aktie und Tag, unabhängig vom Betrag, den
  ein Split neu lädt; eine Dividende ohne Wechselkurs bleibt bis zum nächsten Lauf offen, eine ohne Währung in der Datenquelle gilt in der Kurswährung der Aktie. Buchung, Aufträge und Tagesstand sind
  eine Transaktion; sie liest das Portfolio selbst neu und hält die Schreibsperre vom Anfang an (`BEGIN IMMEDIATE`), die
  Bewertungen rechnet sie vorher außerhalb. Der Tagesstand hält Strategie, Version, Profil, Bargeld, Aufträge, Buchungen und die Stückzahlen danach fest;
  mehrere Läufe am selben Tag führen ihre Aufträge und Buchungen zusammen. Startkapital und Starttag stehen am Portfolio (`start_eur`, `started_on`), die
  Übersicht der Portfolios zeigt die Entwicklung seither („seit Start“). Bestand, Strategie und Art ändert niemand von Hand; die
  Server Actions lehnen das ab. Ein Knopf auf der Übersicht
  legt für jedes Paar ohne Musterportfolio eines an.
- **Verlauf eines Portfolios** (`src/portfolio/history.ts`, `historyLoad.ts`, Karte „Verlauf“ auf der Portfolioseite): Wert oder
  Performance über wählbare Zeiträume (`?zeitraum=` 1m, 6m, 1j, 3j, 5j, max; `?kurve=wert|performance`). Ab dem ersten
  Tagesstand (`portfolio_snapshots`) ist die Linie echt, am Ende steht der heutige Stand. Davor ist sie gestrichelt
  zurückgerechnet: der Bestand des ersten Tagesstands mit den Monatskursen (Monatsende), der Kurs je Stück in Euro relativ zum
  Kurs dieses Stands (gleicht Notizwährung, Pence und Splits aus), Wechselkurse der EZB (seit 2006, `fx_rates`); Bargeld und
  sonstige Anlagen bleiben gleich, Dividenden gelten dort als ausgezahlt. Stände mit Wert 0 am Anfang (Portfolio angelegt,
  Bestand noch nicht eingetragen) zählen nicht; die Rückrechnung beginnt beim ersten Stand mit Wert. Beim Musterportfolio
  beginnt der Verlauf am Starttag.
  Die Performance ist zeitgewichtet: Zwischen zwei Ständen zählt, was Kurse und Dividenden aus dem Bestand des früheren Stands
  machten (beim Musterportfolio die Stückzahlen nach den Buchungen); was die Wertänderung im echten Teil darüber hinaus
  erklärt, sind Zu- und Abflüsse. Vorab rechnet der Verlauf jeden Stand in heutige Aktien um, vom heutigen Stand rückwärts:
  Ein Tagesstand trägt den letzten bekannten Kurs (oft vom Vortag), und die Bank zieht die Stückzahl nach einem Split manchmal
  Tage später nach. Zwischen zwei Ständen gilt für den Kurs der Split aus den zwei Wochen davor bis zum späteren Stand, mit dem
  er sich am wenigsten bewegt, oder keiner; ein Split senkt den Kurs, steigt er um dessen Verhältnis, ist das ein Datenfehler.
  Für die Stückzahl gilt ein Split, wenn sie sich auf 2 % genau um sein Verhältnis ändert. Hat sie das bei einem Titel nie getan
  (Split nicht nachgetragen), bleiben die Werte von damals; sonst wird der Wert eines Stands angeglichen, in dem Stückzahl und
  Kurs in verschiedenen Aktien gerechnet sind (24 Stück zum Kurs vor dem 8:1-Split). Springt danach der Kurs eines Titels über
  das 2,5-Fache oder unter das 0,4-Fache (Schwelle wie 4.1) und kehrt binnen einer Woche nach dem letzten stimmigen Stand
  zurück, bekommen die Stände dazwischen den Kurs davor, auch im Wert (SNDK am 20. und 23.11.2026 mit dem Achtfachen). Bleibt
  ein solcher Sprung zwischen Ständen höchstens eine Woche auseinander, zählt er nicht als Gewinn. Beides nennt die Karte. Dividenden nennt die Datenquelle je heutiger Aktie; der Verlauf rechnet die
  Stückzahl von damals mit den Splits seither um und zählt brutto am Ex-Tag, ohne Quellensteuer. Ist heute mindestens ein
  Zehntel bar oder in sonstigen Anlagen, sagt die Karte, dass der Vergleichsindex voll in Aktien ist. Kennzahlen: Gewinn/Verlust (Kurse und Dividenden), Performance, pro Jahr (ab einem Jahr),
  Vergleichsindex (SPYI.DE, MSCI ACWI IMI, Kurse von Yahoo in `benchmark_prices`, vom Abgleich aktuell gehalten), Dividenden,
  Zu- und Abflüsse, größter Rückgang, und mit Einstandswerten (`holding_costs`) der Gewinn seit Kauf; darunter der Beitrag je
  Titel im Zeitraum und seit Kauf. Einstandswerte kommen aus der comdirect (6.1) oder von Hand aus „Bestand pflegen“ (leer
  heißt unbekannt, ohne Stückzahl fällt er weg); bei wikifolio fehlen sie noch, beim Musterportfolio zählt der Start.
- Technik: Next.js und TypeScript, SQLite, ein Container; Betrieb im LXC auf dem Proxmox (`deploy/`).
- Das Rechenmodul (innere Rendite, Vorschläge, Risikowert; `src/strategies/rueckflussrendite/calc`, rein rechnende Teile von `src/strategies/rueckflussrendite/valuation`)
  und das gemeinsame Verfahren zum Zielportfolio (`src/portfolio/target.ts`) sind eigene Module ohne Datenbank- und
  Netzwerkzugriff.
- Die Anwendung heißt „Investing“ (Name in `src/app/brand.ts`). Die Seite „Strategie“ zeigt das Dokument der gewählten
  Strategie, bei der Rückflussrendite `docs/strategien/rueckflussrendite/STRATEGIE.md` unverändert, mit Inhaltsverzeichnis und Version, dazu in einem eigenen Kasten die Tageswerte
  (Anleiherendite, Hürde), die nicht ins Dokument gehören. Eine zweite Ansicht zeigt das Änderungsprotokoll. Die Druckansicht
  blendet Navigation und Tageswerte aus und ist die PDF-Fassung für Leser ohne Zugang. Das Markdown wird mit `markdown-it`
  gerendert; rohes HTML im Dokument wird als Text ausgegeben (`src/app/markdown.ts`). Im Image liegen beide Dokumente unter
  `/app/docs`.
- Jede Seite nennt oben ihren Befund in einem Satz und bietet den häufigsten nächsten Schritt als Knopf an (Watchlist: Titel
  aufnehmen; was an Bewertungen offen oder zu prüfen ist, zeigt dort ein Punkt vor dem Namen der Zeile, nicht ein Knopf oben). Auf der Aktienseite stehen die Urteilsfaktoren zuerst, die
  Faktoren aus Zahlen sind eingeklappt.
- Navigation am Rechner: Menüleiste in der Kopfleiste (`src/app/menuBar.tsx`) mit Watchlist, Portfolios, Datenvorrat, Strategie und
  Abgleich. Jedes Ziel ist ein Link, der Pfeil daneben (Zeigen genügt) öffnet, was dahinter liegt: die Portfolios mit ihren offenen
  Vorschlägen, Unterseiten, Umschalter der Strategie, „Kurse abgleichen“. Rechts Suche und Personensymbol (Konto, Nutzer, „Was ist
  neu“). Am Telefon wie eine App: die vier Hauptziele als Tab-Leiste unten mit Symbol über dem Wort (`src/app/icons.tsx`), die Suche
  hinter der Lupe, Umschalter der Strategie und Abgleich im Menü hinter dem Personensymbol. Die Zahl offener Bewertungen und
  Vorschläge steht in beiden Größen am Ziel. Unterseiten eines Ziels sind auch Reiter unter dem Titel (Strategie: Dokument,
  Szenarien, Änderungen; Datenvorrat: Titel, Märkte). Tabellen scrollen
  am Telefon seitlich, die erste Spalte (der Name) bleibt stehen; Kennzahlen stehen dort zu zweit nebeneinander. Die Watchlist
  lässt unter 1600 px Breite Rückfluss und Wachstum weg (beides steht auf der Aktienseite).
- Oberfläche auf Deutsch mit den Begriffen aus Strategie 2 und einem festen Hinweis, dass die Seite keine Anlageberatung ist.

Seiten:

| Seite       | Inhalt                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Watchlist   | Watchlist nach innerer Rendite, mit Spanne, Risikoklasse, Limit und Status der Bewertung                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Suche       | keine eigene Seite: Feld in der Kopfleiste (am Telefon hinter der Lupe), findet alle Titel nach Name, Symbol oder ISIN (Watchlist zuerst, bis acht Vorschläge) und öffnet die Aktienseite; ohne Auswahl filtert es den Datenvorrat                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Aktie       | Eine Seite je Titel. Kopf mit Kurs, innerer Rendite, Risikowert, Limit und, falls gehalten oder im Ziel, Stückzahl, Ist- und Zielgewicht und Vorschlag je Portfolio. Zwei Reiter (`?ansicht=`): Überblick und Zahlen (Rendite pro Jahr, Dividendenrendite und -wachstum, KGV; Monatskurse mit und ohne Dividenden über wählbare Zeiträume, logarithmische Achse bei langen Spannen, Linie beim Kurs, an dem die innere Rendite die Hürde erreicht; innere Rendite bei alternativen Kursen, Hinweise; Dividende je Jahr, KGV und Dividendenrendite zum Jahresende nur bei gleicher Kurs- und Berichtswährung, Abschlüsse der letzten 15 Jahre als Diagramme, Zehnjahrestabelle aufklappbar), Bewertung (Eingaben mit Vorschlag und Übersteuerung, Risikoraster; daneben fest die Zahlen je Geschäftsjahr, was den Risikowert treibt, Herleitung, Dividende und Kurs, unter 1100 px Breite hinter dem Knopf „Zahlen“; darunter Vorschläge des Einstufers mit Begründung, Kurs von Hand, Verlauf der Bewertung). Strategien ohne eigene Seite zeigen alles auf einer Seite ohne Reiter. Monatskurse sind um Splits späterer Monate bereinigt, weil der Anbieter den Monat auf den ersten Handelstag datiert; der jüngste Monat auch um einen Split desselben Monats, wenn sein Kurs am Vormonat gemessen um dessen Verhältnis stärker steigt als der bereinigte (Abruf vor dem Split, `src/data/monthlySplits.ts`). Aus Watchlist und Datenvorrat geöffnet: Vorheriger und Nächster derselben Liste; `/analyse` leitet hierher um |
| Portfolio   | Übersicht aller Portfolios, jedes dort mit Bestätigung löschbar, darunter je Portfolio (außer Musterportfolios) die Vorschläge mit denselben Knöpfen wie auf seiner Seite, Bestand abgleichen und Kandidaten suchen (`src/app/portfolio/desk.tsx`); je Portfolio vier Reiter: Überblick, Entwicklung (Verlauf, Dividenden, Verteilung), Bestand (mit Orderprotokoll), Strategie und Einstellungen. Inhalt: Vergleich der Strategien mit Vorschau; Ist gegen Ziel (sonstige Anlagen belegen ihren Anteil, das Zielportfolio verteilt nur den Rest; ebenso gehaltene Titel, die erst zu bewerten oder zu prüfen sind; ein gehaltener Titel ohne Kurs bekommt keinen Vorschlag, behält aber seinen Platz), Kauf- und Verkaufsvorschläge, Kennzahl der Strategie (innere Rendite) von Bestand und Ziel im Schnitt (nach Wert gewichtet, ohne Bargeld), Verteilung nach Branche und Region; Bestand als Stückzahl je Aktie und Barbestand in Euro, von Hand, aus der comdirect (6.1), aus wikifolio (Knopf „Bestand abgleichen“) oder als Musterportfolio selbsttätig; Auswahl der Kandidaten: Watchlist oder nur Bestand (Strategie 7.1)                                                                                                                                                                                                                                                                                                                                                                                           |
| Datenvorrat | Alle gespeicherten Titel nach der Kennzahl der gewählten Strategie mit Kurs, „Aufnehmen?“, Suche, Region, zweifelhaften Werten auf Wunsch und „nur außerhalb der Watchlist“, für jede Strategie gleich (`src/app/vorrat/source.ts`, Erweiterungen in `stockpileView.tsx`; die Rückflussrendite ergänzt vorläufige innere Rendite mit Rückfluss, Wachstum, Risiko, Einstufen, Risiko-, Rendite- und Bewertungsfilter und die Listen ohne berechenbare Rendite); Herkunft der Bewertung je Titel (Opus, Gemini, Jev, von Hand, offener Vorschlag) und Filter nach bewertet, mit Opus bewertet oder unbewertet; Aufnahme in die Watchlist; Reiter Märkte mit der Abdeckung nach Region und Börse                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Abgleich    | Läufe (Abgleich, Importe), nächtlicher Abgleich an oder aus, für den Verwalter Kontingent und Anfragen der Nutzer (6.2); am Rechner in der Menüleiste, am Telefon im Menü hinter dem Personensymbol (ein Punkt am Symbol), jeweils mit Stand, Zahl laufender Läufe und „Kurse abgleichen“                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Aufgaben    | keine eigene Seite: unvollständige und zu prüfende Bewertungen stehen in der Watchlist und im Zähler der Navigation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Strategie   | Dokument der gewählten Strategie mit Inhaltsverzeichnis, Tageswerte (Rückflussrendite), Druckansicht; unter jedem Abschnitt aufklappbar „Beispiele“ (Szenarien, deren Zeile „Abschnitte:“ ihn nennt) und „Änderungen“ (Einträge, deren Zeile „Regel:“ ihn nennt), nicht im Druck; Reiter Dokument, Szenarien (Übersicht der Funktionalitäten, je Funktionalität eine Seite mit allen Szenarien) und Änderungen                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Abschlüsse  | nur Verwalter, `/aktie/<id>/abschluesse`: Jahreszeilen aus einem Geschäftsbericht vorschlagen lassen, als CSV prüfen und speichern (Abschnitt 4)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Konto       | Adresse, Name (änderbar), Rolle, Läufe des Monats mit Anfrage nach mehr (6.2) und Protokoll, wann ein Verwalter das Konto angesehen hat; im Menü hinter dem Personensymbol oben rechts (dort auch Name, Rolle, Läufe und Version)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Was ist neu | Neuerungen der Anwendung, die neueste zuerst, von Hand gepflegt (`src/app/neu/entries.ts`), Einträge für den Verwalter nur ihm; ein Punkt am Personensymbol zeigt, was seit dem letzten Besuch dazukam (`/neu`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Nutzer      | nur Verwalter: alle Nutzer mit Besuchen, Portfolios, Watchlist-Titeln und Läufen im Monat, „Ansehen“ (nur lesen) und „Löschen“ (nach Sicherung)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |

Start-Watchlist: Imperial Brands, Charter Communications, Halyk Savings Bank, 3i Group, Universal Health Services, BASF.

### 6.1 Bestand aus der comdirect

Der Bestand eines Portfolios lässt sich aus einem Depot bei der comdirect übernehmen (REST-API der Bank, im Online-Banking
einmal freizuschalten; Aufrufe, Felder und Grenzen der Bank in `docs/comdirect-api.md`). Es gibt keinen Abruf im Hintergrund: Jede Sitzung bei der Bank braucht eine TAN.

- **Ablauf:** Knopf „Aus comdirect übernehmen“ auf der Portfolioseite, PIN bzw. Passwort des Online-Bankings eingeben (beliebige Zeichen), Sitzungs-TAN bestätigen (pushTAN in der
  App oder photoTAN: Grafik scannen, TAN eintippen; andere Verfahren lehnt die Anwendung mit Hinweis ab), Vorschau, „Übernehmen“.
  Erst dieser Schritt schreibt. Ein Vorgang verfällt nach 15 Minuten, die TAN muss binnen 9 Minuten nach der Anmeldung
  freigegeben sein (so lange gilt das Token der Bank). Ein Schritt läuft je Vorgang nur einmal zur Zeit; eine falsche TAN beendet
  den Vorgang, statt sie zu wiederholen. Fünf TAN-Anforderungen ohne Freigabe sperren bei der Bank den Zugang; die Anwendung
  hört nach drei auf, bis der Nutzer bestätigt, sich inzwischen im Online-Banking mit TAN angemeldet zu haben. Scheitert nach
  der Freigabe das Laden von Depot oder Bestand, lässt es sich ohne neue TAN wiederholen.
- **Zugangsdaten:** Client-ID, Client-Secret und Zugangsnummer hinterlegt jeder Nutzer auf seiner Seite „Konto“; abgerufen
  wird mit denen des Nutzers, dem das Portfolio gehört. Gespeichert werden sie verschlüsselt (`src/data/credentials.ts`, `seal.ts`,
  AES-256-GCM unter `CREDENTIALS_KEY`, 32 Byte Base64, etwa aus `openssl rand -base64 32`; nur in `.env.local` bzw.
  `/opt/investing/.env`). Ohne `CREDENTIALS_KEY` lässt sich nichts speichern; was vorher als `COMDIRECT_CLIENT_ID`,
  `COMDIRECT_CLIENT_SECRET`, `COMDIRECT_USERNAME` und `WIKIFOLIO_*` in der Umgebung stand, übernimmt der erste Nutzer einmal
  (ohne Schlüssel gilt es für ihn weiter). Die PIN wird bei jedem Abruf
  eingegeben und nie gespeichert, auch nicht im Protokoll; die Tokens der Bank liegen nur für die Dauer des Vorgangs im Speicher
  des Servers und werden am Ende widerrufen.
- **Depot:** Jedes Portfolio merkt sich höchstens ein Depot. Beim ersten Abruf (oder wenn das gemerkte Depot fehlt) wählt der
  Nutzer es aus der Liste der Bank; mehrere Portfolios aus einem Depot gibt es nicht.
- **Zuordnung über die ISIN:** Aktien, deren ISIN bekannt ist, gehen mit ihrer Stückzahl in den Bestand; stehen mehrere Notizen
  mit derselben ISIN in der Datenbank, gewinnt die auf der Watchlist, dann die fertig bewertete, dann die schon gehaltene, dann eine Stammaktie (kein
  CEDEAR, keine Vorzugsaktie), dann eine mit Kurs. Gehaltenen und beobachteten Aktien ohne gespeicherte ISIN trägt der Abruf sie
  aus der gespeicherten Antwort des Anbieters nach; Aktien-ISINs aus dem Depot, die dann noch fehlen, schlägt er in der
  Symbolsuche des Anbieters nach (ein Abruf je ISIN) und ordnet sie einer Notiz zu, die schon in der Datenbank steht. Nennt die
  Antwort keine ISIN (so bei US-Titeln), zählt nur die US-Notiz oder eine, die als einzige in der Datenbank steht, damit kein
  CEDEAR oder CDR mit eigenem Bezugsverhältnis die ISIN bekommt. Nennt EODHD keine vorhandene Notiz, zählt die, die Yahoo zur
  ISIN an der Heimatbörse nennt, sofern sie in der Datenbank steht. Das Depot
  ist führend: Gehaltene Aktien, die es nicht führt, fallen weg, auch ohne bekannte ISIN. Aktien, die noch nicht in der Datenbank stehen, werden über die ISIN aufgenommen (Lauf „Titel
  aufnehmen“, nicht auf die Watchlist; führt EODHD sie nicht, über Yahoo, Abschnitt 4) und zählen bis dahin mit ihrem Kurswert
  laut Bank zu den sonstigen Anlagen; der nächste Abruf ordnet sie richtig zu. Eine ISIN, deren Aufnahme angestoßen war und
  weder bei EODHD noch bei Yahoo eine Notiz brachte, stößt er 30 Tage lang nicht erneut an; ist Yahoo nur nicht erreichbar,
  sperrt das die ISIN nicht. Fonds, ETF, Anleihen, Zertifikate
  und alles andere, was keine Aktie ist, zählen immer mit dem Kurswert laut Bank zu den sonstigen Anlagen. Jede dieser Positionen
  wird mit Name, ISIN (ohne ISIN die WKN), Stückzahl und Kurswert gespeichert und steht in „Ist gegen Ziel“ unter „Im Depot“;
  Titel des Zielportfolios ohne Bestand stehen getrennt darunter unter „Neu ins Depot“.
- **Barbestand:** der Saldo des Verrechnungskontos, das zum Depot gehört. Tagesgeld und andere Konten zählen nicht.
- **Einstand:** der Einstandswert laut Bank (`purchaseValue`, nur in Euro), je Aktie über ihre Positionen addiert; fehlt er bei
  einer davon, nennt die Übernahme keinen. Er ersetzt die Einstandswerte des Portfolios (`holding_costs`); ein von Hand
  eingetragener bleibt, solange die Bank keinen nennt und die Aktie im Bestand ist.
- **Vorschau:** je Position alte und neue Stückzahl, neue und weggefallene Positionen, Barbestand und sonstige Anlagen alt und
  neu. Weicht der Wert einer Aktie mit dem Kurs der Anwendung mehr als 20 % vom Kurswert laut Bank ab, nennt die Vorschau sie
  (falscher oder veralteter Kurs, falsche Notiz, Split, den die Kurse noch nicht kennen). Die Übernahme ersetzt den ganzen Bestand; zurück geht es von Hand oder über den Tagesstand. Meldet die Bank mehr
  Positionen, als sie liefert, lässt sich nichts übernehmen.
- **Zugriff:** Erreichbar nur über den Cloudflare-Tunnel hinter Cloudflare Access (Google); die Anwendung prüft das Token
  von Access (Abschnitt 6). Ein Vorgang gehört zum Portfolio eines Nutzers; einen fremden lehnt sie ab. Die gesehenen Depots
  merkt sie sich je Nutzer. Antworten der Bank werden mit zod geprüft.

### 6.2 Kontingent an Läufen

Einstufungen kosten Geld (Einstufer, Recherche im Netz) und schreiben gemeinsame Vorschläge. Jeder Nutzer darf sie anstoßen:
auf der Aktienseite („Vorschläge holen“) und auf der Watchlist (gewählte oder alle offenen Titel). Wer nicht Verwalter ist,
zahlt dafür aus einem Kontingent (`src/data/runQuota.ts`):

- **Lauf:** ein eingestufter Titel, gezählt beim Anstoßen (Tabelle `run_usage`), je Kalendermonat (UTC). Läufe des Verwalters
  zählen nicht. Reicht das Kontingent nicht für alle gewählten Titel, wird nichts eingestellt, und die Seite nennt, wie viele
  noch gehen („Kontingent erschöpft …, mehr Läufe erfragst du auf der Seite „Konto““). Die Knöpfe nennen, was übrig ist.
- **Kontingent:** 20 Läufe im Monat, solange der Verwalter auf der Seite „Abgleich“ kein anderes Grundkontingent einstellt
  (Einstellung `laeufe-limit`); je Nutzer dauerhaft anders (`laeufe-limit:<Nutzer>`) und für einen Monat mehr über eine
  Anfrage.
- **Anfrage:** Auf der Seite „Konto“ bittet ein Nutzer mit einer Begründung um mehr Läufe, eine Anfrage zur Zeit (Tabelle
  `run_requests`). Der Verwalter sieht sie auf der Seite „Abgleich“ (Abschnitt „Läufe der Nutzer“, Zähler am Menüpunkt) mit
  „+10 diesen Monat“, „+20 diesen Monat“, „Kontingent ändern“ (dauerhaft, Zahl wählbar) und „Ablehnen“. Was entschieden wurde,
  steht beim Nutzer unter „Läufe“ auf der Seite „Konto“.
- **ntfy:** Mit `NTFY_TOPIC` in der Umgebung schickt die Anwendung bei jeder neuen Anfrage eine Benachrichtigung an
  `NTFY_URL` (Standard `https://ntfy.sh`, mit `NTFY_TOKEN` für einen geschützten Server), ein Tippen öffnet die Seite
  „Abgleich“. Sie nennt weder Namen noch Begründung, weil sie über einen fremden Dienst geht. Scheitert sie, bleibt die Anfrage
  trotzdem stehen.
- **Seite „Nutzer“:** je Nutzer die genutzten Läufe des Monats von seinem Kontingent.

### 6.3 Titelwünsche

Neue Titel kosten Abrufe, deshalb nimmt nur der Verwalter auf. Findet eine Suche im Datenvorrat nichts, wünscht sich ein anderer
Nutzer den Suchtext mit einem Klick (Tabelle `stock_requests`, höchstens zehn offene je Nutzer, derselbe Text nur einmal). Der
Verwalter sieht die Wünsche auf der Seite „Abgleich“ (Abschnitt „Gewünschte Titel“, Zähler am Menüpunkt), trägt ISIN oder Symbol
mit Börse ein und nimmt auf (Datenvorrat, nicht Watchlist) oder lehnt ab; das Ergebnis steht beim Nutzer auf der Seite „Konto“.
Die Nachricht über ntfy nennt weder Nutzer noch Titel.

### 6.4 Vom Vorschlag zur Order

„Zu tun“ auf der Portfolioseite (`src/portfolio/orders.ts`, `orderBooking.ts`) ist reine Anzeige; welche Titel ins Ziel gehören und
mit welchem Gewicht, entscheidet allein die Strategie.

- **Orderzettel:** Jede Zeile klappt auf: ISIN und Stückzahl zum Kopieren, Kurs mit seinem Tag, geschätzte Gebühr, bei einem Verkauf
  auf 0 der Gewinn nach Gebühr und vor Steuer. Ein Limit schlägt die Anwendung nur für ein Wikifolio vor (nächster Punkt). Der
  Abgleich trägt fehlende ISINs aus den gespeicherten Abschlüssen nach.
- **Orders bei wikifolio** (`src/portfolio/brokerOrders.ts`, `placeWikifolioOrders`; nur mit den Schlüsseln des Nutzers, ADR 0002):
  Jeder Vorschlag trägt ein Kästchen „aufgeben“, eine Stückzahl und ein Limit; ein Knopf gibt alle angekreuzten als Limit-Orders
  auf, die Verkäufe zuerst. Ohne diesen Klick geht keine Order hinaus, auch nachts nicht. Vorgeschlagen werden die Stückzahl zum
  letzten Kurs, abgerundet auf ganze Stücke (bei einem Verkauf auf 0 alle), und ein Limit 1 % über dem letzten Kurs beim Kauf,
  1 % darunter beim Verkauf; die Order gilt fünf Tage. Vor dem Senden prüft die Anwendung jede Order gegen den Vorschlag von
  jetzt, nicht gegen den der geladenen Seite: Der Vorschlag muss noch bestehen, der Titel eine ISIN und einen höchstens sieben Tage alten Kurs haben und im
  Anlageuniversum stehen oder schon gehalten sein (Strategie 7.1), für ihn darf keine Order warten, die Stückzahl ist ganz und beim Verkauf höchstens der Bestand, das Limit liegt
  höchstens 10 % vom letzten Kurs, und ein Kauf ist höchstens 10 % größer als der Vorschlag. Fällt eine durch, wird keine
  gesendet. wikifolio lässt fünf Anfragen je Sekunde zu: Die Anwendung schickt höchstens vier und wiederholt, was deshalb trotzdem
  abgewiesen wird (`src/data/wikifolio.ts`). Lehnt wikifolio eine ab, bleiben die davor aufgegebenen bestehen, und die Seite nennt beides.
- **Aufgegeben, ausgeführt, verfallen:** Eine gesendete Order steht mit dem Status „aufgegeben“, Limit, Gültigkeit und der
  Nummer von wikifolio im Orderprotokoll und auf der Seite unter „Bei wikifolio aufgegeben“ statt unter „Zu tun“; „Order löschen“
  nimmt sie bei wikifolio zurück. Jeder Abgleich des Wikifolios fragt vor dem Bestand den Zustand der wartenden Orders ab: eine
  ausgeführte wird mit Stückzahl und Ausführungskurs „ausgeführt“, eine gelöschte, abgelehnte oder abgelaufene „verfallen“, und
  ihr Vorschlag steht wieder unter „Zu tun“. Stückzahlen und Barbestand bringt weiter nur der Abgleich. Bei einer
  Teilausführung meldet die Schnittstelle die Stückzahl der Order, nicht die ausgeführte; maßgeblich ist der Bestand.
- **Mindestbetrag:** Vorschläge unter 1.000 € stehen bei „comdirect“ und „von Hand“ eingeklappt darunter und zählen nirgends mit
  (Feststellung, Spalte „Vorschläge“, Zähler, Nachricht), weil die Gebühr dort mehr als 1 % kostet; ein Verkauf auf 0 steht immer
  oben. Ein Wikifolio handelt ohne Gebühr; dort liegt die Grenze bei 0,5 % des Portfoliowerts, auf 10 € gerundet, sonst hielte jede
  kleine Abweichung vom Zielgewicht einen Vorschlag offen. Eingeklappte Orders sind nicht angehakt und gehen nur mit, wenn der Nutzer
  sie selbst anhakt. Musterportfolios und Rückblick setzen weiter jeden Vorschlag um.
- **Gebühr:** comdirect 4,90 € und 0,25 % des Volumens, mindestens 9,90 €, höchstens 59,90 €, ohne Entgelt des Börsenplatzes. Die
  Werte stammen aus Vergleichsportalen (12/2026), nicht aus dem Preisverzeichnis der Bank, und sind im Orderzettel änderbar. „Von
  Hand“ kennt die Anwendung keine Gebühr.
- **„Ausgeführt“** bucht Stückzahl, Barbestand und Einstand in einem Schritt: Der Einstand wächst um den Kaufpreis ohne Gebühr und
  sinkt beim Verkauf anteilig; ein unbekannter bleibt unbekannt. Reicht der Barbestand nicht, steht er danach auf 0. „Rückgängig“
  geht, solange die Position so steht wie nach der Buchung und der Bestand nicht neu gespeichert oder übernommen wurde; eine
  spätere Buchung derselben Aktie oder ein Kauf aus dem Erlös muss zuerst zurück. Bei der
  comdirect gilt eine Buchung bis zur nächsten Übernahme, ein Wikifolio mit Schlüsseln bucht nur sein Abgleich.
- **„Übergehen“** blendet einen Vorschlag aus, bis er die Richtung oder das Portfolio die Strategie wechselt oder sein Betrag um
  mehr als ein Viertel abweicht; ein Grund ist freiwillig.
- **Orderprotokoll** (Tabelle `order_log`): jede dieser Entscheidungen mit Betrag, Kennzahl, Rang und Version der Strategie.
- **Bestand bestätigt am:** Tag, an dem der Nutzer den Bestand zuletzt gespeichert, übernommen oder eine Order gebucht hat.
- **Neu seit …** (`src/portfolio/changes.ts`): Was gegenüber dem jüngsten Tagesstand, der mindestens sieben Tage alt ist, neu im
  Ziel ist, herausfällt oder zweifelhaft wurde, dazu auffällige Dividenden (6.5); höchstens fünf Zeilen. Nach einem Wechsel von
  Strategie oder Profil gibt es keinen Vergleich.
- **Zähler** an „Portfolios“: offene Vorschläge aller Portfolios des Nutzers, ohne Musterportfolios.

### 6.5 Dividenden: Hinweis und Ausblick

Beides ist Anzeige (`src/portfolio/dividends.ts`): Keine Strategie entscheidet danach, ein Hinweis macht keinen Titel zweifelhaft.
Verglichen wird in der Währung der Zahlung; Sonderdividenden zählen nicht (Kennzeichen der Quelle oder mehr als das Dreifache des
Medians der drei Jahre davor).

- **Gekürzt:** Die jüngste Zahlung, auch eine angekündigte, liegt mehr als 5 % unter der Zahlung desselben Termins im Vorjahr; der
  Hinweis steht bis 120 Tage nach dem Ex-Tag. Wer öfter und dafür kleiner zahlt, kürzt nicht.
- **Ausgeblieben:** 45 Tage nach dem Jahrestag einer Zahlung gibt es um ihn herum keine, und die Dividenden wurden seither geladen;
  der Hinweis steht bis 180 Tage nach dem Jahrestag.
- **Wo:** Aktienseite, Spalte „Grund“ der Tabelle „Ist gegen Ziel“, „Neu seit …“. Am Bestand vom 20.11.2026 gab die Regel bei 33
  gehaltenen Titeln einen Hinweis, bei 184 beobachteten 16.
- **Ausblick:** Karte „Dividenden, nächste 12 Monate“ mit der Summe in Euro, brutto, zum heutigen Wechselkurs, nach Monat des
  Ex-Tags. Angekündigte Zahlungen gelten, wie sie sind; sonst wiederholt sich das letzte Jahr, nach einer Kürzung nur im gekürzten
  Anteil (schon gekürzte Zahlungen und ein Wechsel auf häufigere bleiben, wie sie sind), eine Erhöhung wird nicht fortgeschrieben.

### 6.6 Nachrichten nach dem Abgleich

Über ntfy (6.2), ohne Namen, Titel und Beträge (`src/notify/nightly.ts`):

- **Verwalter** (`NTFY_TOPIC`), höchstens eine Warnung am Tag: Der Abgleich brach ab, bekam keine Wechselkurse oder mehr als ein
  Fünftel der Kurse beobachteter und gehaltener Titel fehlt; oder seit 26 Stunden lief keiner. Das zweite prüft `investing-watch.timer` täglich um 05:15 UTC in einem
  eigenen Container (`scripts/sync-watch.ts`), damit auch ein stehender Worker auffällt; ist der nächtliche Abgleich ausgeschaltet,
  meldet er nichts.
- **Nutzer**, die es auf der Seite „Konto“ mit einem eigenen Thema einschalten: höchstens eine je Abgleich und nur, wenn etwas
  dazukam (offener Vorschlag, wartende Position, fällige Prüfung, auffällige Dividende, mangels bestätigter Daten gesperrter Titel, sobald der Lauf „Daten nachprüfen“ ihn nicht mehr von selbst
  ansieht). Was beim Einschalten offen ist, gilt als
  bekannt; was 14 Tage weg war, gilt wieder als neu. Kommt eine Nachricht nicht an, versucht es der nächste Abgleich wieder.
  Einschalten geht nur, wenn die Probe ankommt.
- **Link:** Die Adresse der Anwendung merkt sich die Oberfläche nur aus Anfragen des Verwalters (Entscheidung auf „Abgleich“ oder
  eigenes Thema); bis dahin kommen die Nachrichten des Workers ohne Link.

### 6.7 Kandidaten vorbereiten

Der Lauf „Kandidaten vorbereiten“ (`src/jobs/candidates.ts`, Karte „Neue Kandidaten“ auf der Portfolioseite, nur für den
Verwalter) nimmt dem Nutzer die Handarbeit vor einer Order ab: Titel suchen, Daten holen, einstufen, bewerten, beobachten. Er
gilt für Portfolios einer Strategie mit Urteilsfaktoren, deren Auswahl der Watchlist folgt. Orders gibt er nicht auf; die
schlägt danach das Zielportfolio vor, und aufgegeben werden sie mit einem Klick (6.4).

1. **Offene Urteile:** Gehaltene und beobachtete Titel, denen nur die Urteilsfaktoren fehlen, werden eingestuft und gespeichert.
2. **Auswahl:** Aus den 300 renditestärksten Titeln des Datenvorrats außerhalb der Watchlist kommen die in Frage, deren Kennzahl
   über der Hürde liegt: über dem schwächsten Titel im Ziel, wenn das Ziel voll belegt ist, sonst über der Mindestrendite des
   Profils. Fehlt einem Titel, der an der Reihe wäre, die ISIN, schlägt der Lauf sie vorher nach (`src/data/isinByLei.ts`, höchstens
   40): Der Anbieter nennt die LEI des Unternehmens, das öffentliche LEI-Register (GLEIF) dessen ISINs, und nur die gilt, bei der die
   Suche des Anbieters genau diese Notiz findet. Übergangen werden Titel ohne ISIN, mit zweifelhaften Zahlen, mit widersprüchlichem
   Datenstand (4.3), mit Eingaben, die der Einstufer nicht vorschlägt (etwa ein
   Rückflussniveau ohne Zahlen), solche außerhalb des Anlageuniversums des Wikifolios, die zweite Notiz derselben
   ISIN und Titel, die in den letzten 30 Tagen schon eingestuft und nicht aufgenommen wurden.
3. **Je Kandidat**, höchstens zehn je Lauf: Fundamentaldaten, Dividenden und Splits neu laden (13 Abrufe; ohne Schlüssel des
   Anbieters entfällt der Schritt), neu rechnen, und nur wenn der Titel dann noch über der Hürde liegt, mit Recherche einstufen
   und die Bewertung speichern. Auf die Watchlist kommt er, wenn die Bewertung vollständig ist, die Zahlen nicht zweifelhaft
   sind, der Risikowert unter der Ausschlussgrenze liegt und die Kennzahl weiter über der Hürde. Die Bewertung bleibt auch bei
   einem abgelehnten Titel gespeichert; das Protokoll des Laufs nennt je Titel Kennzahl, Risikowert und den Grund.

„Jetzt vorbereiten“ stellt den Lauf ein; „Jede Nacht so viele“ (Spalte `portfolios.auto_candidates`, 0 = aus) stellt ihn vor
jedem nächtlichen Abgleich ein, sodass der Abgleich danach schon mit den neuen Titeln rechnet. Ein Fehler bei einem Titel
bricht den Lauf nicht ab.

## 7. Abnahmetests für das Rechenmodul

| Fall                                                   | Eingaben                                                                                                                 | Erwartet                                                                | Toleranz             |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- | -------------------- |
| Imperial Brands, Kurs 30,00 GBP (Folie 7)              | R0 = 3,09 (1,59 + 1,50), g0 = 2,3 %, p = 1,8 %                                                                           | 10,6 % (Modell: 10,57 %)                                                | ± 0,2 Prozentpunkte  |
| Imperial Brands, Kurs 25,00 GBP (Folie 7)              | wie oben                                                                                                                 | 12,7 % (Modell: 12,60 %)                                                | ± 0,2 Prozentpunkte  |
| BASF, Wachstum (Buch Kap. 5.2)                         | Gewinn je Aktie 2002 bis 2011                                                                                            | 15,5 %                                                                  | ± 0,1 Prozentpunkte  |
| BASF, Gewinnniveau aus 10 Jahren                       | wie oben                                                                                                                 | 5,42 EUR (Modell: 5,415)                                                | ± 0,01               |
| BASF, Gewinnniveau aus 5 Jahren                        | wie oben                                                                                                                 | 5,38 EUR                                                                | ± 0,01               |
| Wal-Mart, Gewinnniveau aus 10 Jahren                   | Gewinn je Aktie 2002/03 bis 2011/12                                                                                      | 4,60 USD (Modell: 4,58)                                                 | ± 0,05               |
| Positionslimit                                         | Basislimit 12,5 %, Risikowert 40 %                                                                                       | 7,5 %                                                                   | exakt                |
| Deckelung Rückfluss                                    | Dividendenniveau 2,00, Netto-Rückkäufe 3,00, freier Cashflow je Aktie 4,00                                               | R0 = 4,00                                                               | exakt                |
| Obergrenze Wachstum                                    | historisch 7 %, R0 = 3,00, Gewinnniveau 4,00, Eigenkapital je Aktie 20,00                                                | g0 = 7 % (Grenze: 0,25 · 20 % + 2 % = 7 %)                              | exakt                |
| Obergrenze Wachstum bei Vollausschüttung               | historisch 7 %, R0 = 4,00, Gewinnniveau 4,00                                                                             | g0 = 2 %                                                                | exakt                |
| Ausschüttungsquote am Ende, teilweise angerechnet      | R0 = 2,00, Gewinnniveau 10,00, g0 = 8,5 %                                                                                | 76,9 % (Rendite des Einbehaltenen 8,125 %, Anrechnung 81,25 %)          | ± 0,1 Prozentpunkte  |
| Ausschüttungsquote am Ende, voll angerechnet           | R0 = 4,00, Gewinnniveau 10,00, g0 = 8,5 %                                                                                | 90 %                                                                    | exakt                |
| Wertfalle                                              | R0 = 2,00, Gewinnniveau 10,00, g0 = 2 %                                                                                  | Quote bleibt 20 %, Rendite wie ohne Gewinnniveau                        | exakt                |
| Bandbreite                                             | Imperial Brands, Kurs 30,00 GBP                                                                                          | vorsichtig < Basis < optimistisch                                       | –                    |
| Wachstumsgrenzen je Währung                            | Kurs 100, R0 = 5, g0 = 8,5 %, p = 2 %; in Lira (Abstand 17,5 Punkte) R0 = 5,875, g0 = 27,5 %, Grenzen nach Strategie 4.6 | Euro 7,4 %; Lira nach Währungsabgleich 7,4 % (ohne Verschiebung −8,6 %) | ± 0,01 Prozentpunkte |
| Wachstumsvorschlag in Lira                             | Gewinnwachstum 30 %, Abstand 17,5 Punkte, übrige Grenzen nicht bindend                                                   | g0 = 27,5 % (8,5 % in Euro-Kaufkraft)                                   | ± 0,1 Prozentpunkte  |
| Schrumpfen in Lira                                     | Gewinnwachstum 5 % nominal, Abstand 17,5 Punkte                                                                          | schrumpfend; Vorschlag 11,6 % (−5 % in Euro-Kaufkraft)                  | ± 0,1 Prozentpunkte  |
| Abstand 0                                              | alle Fälle oben                                                                                                          | wie ohne Strategie 4.6, bitgleich                                       | exakt                |
| Zykliker, Hoch in den letzten fünf Jahren              | Cashflow je Aktie 1 (fünf Jahre), 8 (fünf Jahre), Verlustjahr in der Reihe                                               | Cashflow für den Deckel 4,5 (Median) statt 8                            | exakt                |
| Zykliker ohne Abzug in Faktor 1                        | wie oben, Gewinn jedes Jahr gestiegen                                                                                    | 8, unverändert                                                          | exakt                |
| Zykliker, kurze Reihe                                  | 1, 1, 1, 1, 8, 8, 8 (sieben Jahre), Verlustjahr                                                                          | Median 1 statt Mittel 5,2 und Hinweis auf nicht abgedeckten Zyklus      | exakt                |
| Zykliker, Buchungsartefakt                             | Cashflow je Aktie −8, −7, −2, 5, 5, 5, 5, 5, 7, 7                                                                        | Median 5 (das Mittel läge bei 2,2); Fünfjahresmittel 5,8; es gilt 5     | exakt                |
| Zykliker in Fremdwährung                               | wie erster Fall, Abstand 5 Punkte                                                                                        | Median der mit `1,05^k` hochgerechneten Werte                           | ± 0,001              |
| Zyklusregel erhöht die Rendite nicht                   | Dividende 3, Rückkäufe 1, Cashflow 0 (fünf Jahre) und 5 (fünf Jahre), Verlustjahr, kleines Eigenkapital                  | R0 2,5 statt 4; Wachstum und Quote wie ohne Regel; Rendite niedriger    | exakt                |
| Deckel erhöht die Rendite nicht                        | Dividende 3, Cashflow 4, Vergütung 1,5 (Deckel 2,5) gegen ohne Vergütung (Rückfluss 3)                                   | R0 2,5 statt 3; Wachstum und Quote wie ohne Abzug; Rendite niedriger    | exakt                |
| Aktienbasierte Vergütung bringt den Deckel zum Greifen | Dividende 3,00, keine Rückkäufe, Cashflow 4,00, Vergütung 1,50                                                           | Deckel 2,50, R0 = 2,50 (ohne Vergütung 3,00) und Hinweis                | exakt                |
| Rückkäufe über der Vergütung                           | Dividende 3,00, Rückkäufe 3,00, Vergütung 1,00, Cashflow 4,00                                                            | Netto-Rückkäufe 2,00, Deckel 3,00, R0 = 3,00, kein Hinweis              | exakt                |

Die Folienwerte lassen sich nicht exakt treffen, weil die Zahlungskonvention des Autors nicht veröffentlicht ist. Die
Wal-Mart-Abweichung stammt aus gerundeten Tabellenwerten im Buch. Dazu kommt der Abgleich von Dokument und Code
(Abschnitt 1).

## 8. Rückblick und Vorwärtsprotokoll

Zwei Werkzeuge prüfen die Strategie und jede Änderung daran. Beide sind Skripte, keine Seiten der Oberfläche. Ergebnisse und
Grenzen der geltenden Fassung stehen in Strategie 8; der Ablauf einer Änderung (Vermutung, Rückblick, Änderungsprotokoll) in
Strategie 11 und `AGENTS.md`. Der Plan, die Werkzeuge zu einer kontrollierten Verbesserung auszubauen, steht in
`docs/Selbstlernende-Strategie.md`.

### 8.1 Rückblick (`pnpm run backtest`)

Rechnet rückwirkend, was das Zielportfolio eines Profils einer Strategie gebracht hätte (`--strategie <id>`, Standard
Rückflussrendite; `--profil` nimmt ein Profil dieser Strategie, Standard ihr erstes). Er dient dazu, eine Änderung am
Rechenmodell, an den Profilen oder an den Regeln vor dem Einbau zu prüfen und Strategien nebeneinanderzustellen; er sagt nichts
über künftige Renditen.

Jede Strategie liefert dafür `scoreAt`: ihre Kennzahl zu einem Stichtag aus dem, was damals bekannt war (`PointInTime` in
`src/strategies/strategy.ts`). Kurs, Splits, Wechselkurs, Marktwert und Doppelnotierungen (Punkte 2 und 4) prüft der Rückblick
für alle Strategien gleich, damit sie aus derselben Auswahl wählen; die Punkte 2 und 3 zur Bewertung gelten für die
Rückflussrendite. Die Hürde (Punkt 5) gilt nur für Strategien, deren Untergrenze der Anleiherendite folgt; die anderen behalten
die Untergrenze ihres Profils, und ihr Lauf speichert keine Hürde. Die Kennung der Strategie steht in den Optionen des Laufs,
außer bei der Rückflussrendite (damit ältere Läufe vergleichbar bleiben); der Vergleich nennt eine andere Strategie als
geänderte Option und warnt dann nicht vor der abweichenden Hürde. Zwei Strategien vergleichen:
`pnpm run backtest --name rueckfluss`, dann `pnpm run backtest --strategie dividendenrendite --name dividende --vergleich rueckfluss`.

Verfahren:

1. Stichtage sind die Monatsschlüsse im Abstand von drei Monaten ab dem Start (Standard Oktober 2016).
2. Je Stichtag werden alle Titel des Datenvorrats mit demselben Rechenmodell wie in der Anwendung bewertet (`proposeInputs`,
   `evaluate`), aber nur mit dem, was damals bekannt war: Abschlüsse bis zum letzten Geschäftsjahr, das ab Juni des Folgejahres
   als veröffentlicht gilt, Schlusskurs und EZB-Kurs des Monatsschlusses (für Währungen, die die EZB nicht führt, etwa Tenge,
   Lari und Taiwan-Dollar, die Tagesreihe `EUR<Währung>=X` von Yahoo Finance ohne Ausreißer, `src/backtest/fx.ts`), Dividenden bis zum Stichtag. Splits kennt der
   Rückblick alle: Der Rohkurs des Stichtags wird durch die Splits danach geteilt, damit er zur Basis der (heutigen, bereinigten)
   Abschlüsse passt.
3. Der Risikowert kommt nur aus den Zahlenfaktoren mit den Ersatzabzügen für Finanzwerte (Strategie 6.4); Urteile und Eingaben
   von Hand fehlen. Das Ergebnis ist ein unbeurteiltes Screening, nicht das Depot des Autors.
4. Ausgeschlossen werden: Titel mit einem Marktwert unter 300 Mio. Euro; Titel, bei denen nach dem letzten bekannten Abschluss
   ein Split lag (vor oder nach dem Stichtag) und die Abschlüsse ihn nicht nachweislich abbilden (die Aktienzahl springt nicht);
   Anleihen, die der Anbieter als Stammaktie führt (Namen mit „Series“, „Notes“, „Preferred“); von mehreren Notierungen mit
   gleichen Zahlen alle bis auf die mit dem größten Marktwert; Währungen ohne Kursreihe bei EZB und Yahoo; Titel, deren Zahlen die
   Plausibilitätsprüfung (4.1) verwirft. Die Auswahl (Stammaktie, Anleihen, Marktwert, Doppelnotierung) steht in
   `src/portfolio/universe.ts` und gilt ebenso für das Vorwärtsprotokoll.
5. Das Zielportfolio entsteht mit `targetPortfolio` des Profils; gehaltene Titel erhalten den Aufschlag der Tauschschwelle.
   Gehandelt wird zum Monatsschlusskurs des Stichtags. Kosten 0,25 % je Handelsumsatz, Bargeld und Hürde folgen
   der Zinsstrukturkurve der EZB (AAA-Staatsanleihen, Dreimonatszins für das Bargeld, Zehnjahreszins für die Hürde) am jeweiligen
   Stichtag, negative Zinsen gelten als 0; fehlt ein Wert, gelten die festen Werte (Bargeld 3,4 %, Hürde die heutige
   Anleiherendite, ohne sie 3 %). Der Bargeldzins gilt für den Monat ab dem Stichtag davor (kein Vorgriff), die Güte je Fenster zieht den mittleren Bargeldzins des
   Fensters ab. Mit `--feste-zinsen` gelten die festen Werte für alle Stichtage; Monate ohne Zinswert zählt der Bericht. In den Optionen des Laufs steht
   dann `ratesHistory` und das Mittel von `cashRate` und `hurdle`; Läufe mit und ohne Zinsverlauf gelten im Vergleich als
   verschiedene Einstellungen, und die Güte (die den Bargeldzins abzieht) ist zwischen ihnen nicht vergleichbar.
6. Die Rendite je Monat ist die Gesamtrendite aus den um Splits und Dividenden bereinigten Kursen, umgerechnet in Euro. Fehlt
   ein Monatsbalken, gilt der letzte davor. Endet eine Monatsreihe, bevor der Zeitraum zu Ende ist, und laufen auch die
   Tageskurse nicht weiter, wird im dritten Monat ohne Kurs ein Verlust von 50 % angesetzt (Annahme: Einstellung). Eine
   Übernahme gegen bar zählt damit ebenfalls als Verlust; die Zahl der Abschläge steht im Bericht.
   Der Verlust ist mit `--einstellung` einstellbar (0 bis 1). Eingestellte Titel, die `pnpm run import:delisted` geladen hat
   (Spalte `stocks.delisted_on`, Kurse, Abschlüsse, Dividenden und Splits wie bei lebenden Titeln), lädt der Rückblick mit
   (`db.stocks({ includeDelisted: true })`); Abgleich, Bewertung, Suche und Titelsuche im Datenvorrat überspringen sie. Der Import
   liest die Monatskurse aus `survivorship/monthly-prices.jsonl` neben der Datenbank, wählt nach Umsatz und Ende der Reihe
   (`src/data/delisted.ts`), braucht 12 Abrufe je Titel und lässt dem Abgleich die Reserve (`SYNC_RESERVE`).
   Bei eingestellten Titeln schließt der Rückblick Schuld- und Vorzugstitel, Kursfehler (bereinigter Kurs springt über das
   Neunfache; Sprung oder Absturz nur im bereinigten, nicht im rohen Kurs; roher und bereinigter Kurs bewegen sich gemeinsam im
   Verhältnis eines Splits; verglichen werden nur benachbarte Monate) und Umbenennungen
   (Abschlüsse über die Einstellung hinaus) aus (`delistedArtefact`); echte Abstürze bleiben drin. Der Bericht zählt die
   Ausgeschlossenen unter „ausgeschlossen“.
7. Umschlag ist zweiseitig gemessen (Käufe plus Verkäufe, als Anteil des Depots; ein voller Austausch zählt 200 %). Die Kosten
   gelten je Handelsumsatz in diesem Sinn. Der Bericht nennt außerdem die Zahl der Ausreißer (Positionsmonate über +100 % oder
   unter −60 %), die Gründe für übersprungene Titel und die Hürde des Laufs.

Vergleichsgrößen:

- **Index:** SPDR MSCI ACWI IMI (SPYI.DE, thesaurierend, Euro), der Fonds, an dem sich der Autor des Vorbilds misst (Webinar):
  ganzer Markt mit Schwellenländern und kleineren Werten. Bis zum 25.11.2026 war es der iShares Core MSCI World (EUNL.DE);
  ältere Läufe und die Zahlen in Strategie 8.2 beziehen sich auf ihn. Die Kurse kommen von der inoffiziellen Schnittstelle von
  Yahoo Finance; fehlen sie, läuft der Rückblick ohne Vergleich. Die Reihe von SPYI.DE hat 2017 zwei Tage mit Fehlkursen
  (Anfang Juni und Anfang Juli, je rund +13 % und am Folgetag zurück); sie liegen auf keinem Monatsschluss.
- **Zufallsauswahl:** dieselben Kandidaten (nach Hürde und Filtern), Risikoabzüge, Limits und Kosten; die Rangfolge wird je
  Titel und Kalenderjahr gewürfelt (gezogene Rendite 10 bis 30 %, gehaltene Titel behalten den Aufschlag der Tauschschwelle).
  200 Läufe mit festen Startwerten; der Bericht nennt auch deren Umschlag. Sie zeigt, was das Ranking über Zufall hinaus
  beiträgt.
- **Rollende Fenster:** Dreijahresfenster, Start alle drei Monate. Sie überlappen stark; unabhängig sind nur wenige Zeiträume.
- **Güte:** Rendite über dem Bargeldzins des Laufs je Einheit Schwankung (Sharpe-artig) und Rendite p. a. je größtem Rückgang
  (Calmar-artig; der Rückgang zählt mindestens 1 %). Der Bericht nennt beides für den ganzen Zeitraum (Strategie und Index) und
  für die Fenster als Median und als schwaches Viertel (25 %-Quantil); der Vergleich zeigt sie für Stand und Änderung und den
  Anteil der Fenster, in denen die Güte besser ist. Sie bewertet Rendite und Risiko zusammen; sie folgt der Gesamtrendite eng
  und filtert einen Gewinn aus einem einzigen Zyklus nicht heraus, das leistet erst der Blick auf das schwache Viertel der
  Fenster und den Zeitraumvergleich. Das Maß wird aus den gespeicherten Läufen gerechnet; ältere Läufe lassen sich damit weiter
  vergleichen.

Eine Änderung prüfen: auf `main` `pnpm run backtest --name main`, auf dem Zweig
`pnpm run backtest --name aenderung --vergleich main` (beide Läufe im selben Checkout, mit derselben Datenbank und am selben
Tag; die Läufe liegen in `backtest/` neben der Datenbank; der Vergleich bricht ab, wenn Zeitraum, Enddatum oder Fensterlänge
abweichen, und warnt bei abweichenden Kosten, Hürde oder Datenbasis). Schnell geht es mit `--zufall 0 --ohne-index`. Gelesen
wird der Median der Fenster vor dem Mittel, dazu der Anteil der Fenster, in denen die Änderung besser ist, die Güte (auch im
schwachen Viertel), der Umschlag und der größte Rückgang. Ein Vorsprung nur im Mittel oder nur in einem Zeitraum trägt keine
Änderung. Das Ergebnis gehört in die Commit-Nachricht und in das Änderungsprotokoll, zusammen mit den Grenzen (Strategie 8.3).

### 8.2 Vorwärtsprotokoll (`pnpm run forward`)

Der Abgleich schreibt zum ersten Abgleich eines Monats in die Tabelle `forward_log`, welches Zielportfolio die Anwendung
vorgeschlagen hätte, je Strategie (`strategy`), mit dem Euro-Kurs von damals, der Rechenversion (`calc_version`) und der
Strategieversion (`strategy_version`). Einträge vor der Einführung der Strategieversion tragen nachträglich „1.0“ (Vorbehalt
im Änderungsprotokoll), Einträge vor der Einführung der Spalte `strategy` die Rückflussrendite. Jede Strategie hat je Profil
zwei Arme. Die Rückflussrendite protokolliert in `src/strategies/rueckflussrendite/valuation/forwardLog.ts`:

- **zahlen:** der ganze Datenvorrat, nur Zahlenfaktoren, ohne Eingaben von Hand (Titel mit Handeingaben werden ohne sie neu
  gerechnet), mit denselben Filtern wie der Rückblick (`src/portfolio/universe.ts`: Marktwert, Anleihen, Mehrfachnotierungen)
  und ohne unplausible Titel; die Zahlen kommen zum heutigen Kurs, nicht zu einem Stichtag. Offene Faktoren zählen wie im
  Rückblick mit den Ersatzabzügen beziehungsweise als 0.
- **urteil:** die Watchlist mit allen Risikofaktoren, nur vollständige Bewertungen, so wie die Anwendung vorschlägt.

Jede andere Strategie protokolliert über das gemeinsame Verfahren (`src/portfolio/forward.ts`) aus den Kennzahlen, die der
Abgleich für ihren Datenvorrat ohnehin rechnet; eine neue Strategie braucht dafür nichts Eigenes:

- **vorrat:** der ganze Datenvorrat, nur vollständige und nicht zweifelhafte Kennzahlen mit Euro-Kurs, Stammaktien ab dem
  Mindestmarktwert, je Unternehmen eine Notierung (die mit dem größeren Marktwert).
- **watchlist:** die Watchlist der Strategie mit denselben Bedingungen außer Marktwert und Mehrfachnotierung.

Dazu kommt je Arm die Rangliste der ersten 100 zulässigen Titel nach der Kennzahl der Strategie (`forward_ranking`). Gehaltene Titel
(Aufschlag der Tauschschwelle) sind die des letzten Eintrags derselben Strategie im selben Arm und Profil. `pnpm run forward`
zeigt je Eintrag Strategie, Strategieversion und Rendite seit dem Eintrag, die Überschneidung der beiden Arme einer Strategie
und die Ranglisten; `--strategie <kennung>` beschränkt die Ausgabe auf eine Strategie.
Das Protokoll ist die einzige Grundlage, auf der sich der Nutzen von Jev und Webrecherche ohne Rückschaufehler messen lässt;
mit zehn bis zwölf Titeln ist ein Unterschied der Arme erst nach etwa zwei Jahren mehr als Rauschen.

## 9. Offene Fragen zu Daten, Lizenz und Anwendung

Offene Fragen zur Methode stehen in Strategie 11.

- **Lizenz für mehrere Nutzer (entschieden, ADR 0003):** Die Privattarife der Datenanbieter erlauben keine Anzeige für andere
  Nutzer. Bewusst hingenommen, solange der Kreis privat bleibt (eine feste Liste in Cloudflare Access, keine öffentliche
  Anmeldung); wächst der Kreis oder kommt Geld ins Spiel, ist ein Tarif für mehrere Nutzer nötig.
- **Halyk Savings Bank:** Die Zahlen des Anbieters sind je Hinterlegungsschein und passen damit zum Londoner Kurs. Das ist aus
  der Aktienzahl geschlossen, nicht am Geschäftsbericht geprüft.
- **Gezahlte Dividenden bei Sonderfällen:** Das Feld des Anbieters enthält bei einzelnen Titeln Ausschüttungen an Minderheiten
  (Charter 2016 und 2020).
- **Datenfehler, die die Plausibilitätsprüfung nicht fängt:** gemischte Stückelung in der Reihe (Nova Ljubljanska Banka:
  Aktienzahl springt um den Faktor 5, Rendite 28,6 % statt rund 12 %) und „Rückkäufe“ ohne sinkende Aktienzahl (Hua Xia Bank:
  23,9 % statt 12,8 %). Ein Abgleich der Rückkäufe mit der Aktienzahl und eine Prüfung auf Sprünge der Aktienzahl würden beides
  finden.
- **Treffsicherheit von Jev:** Vorschläge an Titeln prüfen, deren späterer Verlauf bekannt ist; die Sicherheit laut Jev ist
  nicht an echten Ergebnissen geeicht.
- **Warnungen ohne Sperrwirkung:** die in Abschnitt 2 geplanten Warnungen für Werte von Hand umsetzen.
- **Vergleichsmaßstab anzeigen:** Abstand der inneren Rendite zur Anleiherendite und zu einem Weltindex in der Oberfläche
  zeigen (zur Methode: Strategie 11.14).

## 10. Nicht in Version 1

Steuern (Quellensteuer, Abgeltungsteuer), Transaktionskosten in der Auswahl des Zielportfolios (geschätzt nur im Orderzettel, 6.4), Screening über den Gesamtmarkt
(der Lauf „Kandidaten vorbereiten“ sieht nur den Datenvorrat durch, 6.7),
Aufträge an die Bank (die comdirect liefert nur den Bestand, 6.1), Orders bei wikifolio ohne Bestätigung (6.4), Backtest als Funktion der Oberfläche (als Werkzeug gibt es ihn, Abschnitt 8.1; er setzt Kosten an, das
Zielportfolio nicht), maximaler Kaufpreis nach Buchmethode, Währungsprognosen, Einstellungen für Strategie-Parameter (Abschnitt 1).
