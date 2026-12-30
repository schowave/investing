# Eigene Strategie „Rückflussrendite“ (innere Rendite), ihr Testportfolio und ihr Blick auf die 14 Titel des Wikifolios „wffoyieldi“

Stand der Untersuchung: 2026-12-29, nur lesend. Quellen sind Dateien des Worktrees `/Users/dsh/orca/workspaces/investing/Strategien`
(Pfade unten relativ dazu) und die lokale Datenbank `data/investing.sqlite` (geöffnet mit `mode=ro`).

**Wichtige Vorbemerkungen zur Datenlage (Fakten):**

- Die lokale Datenbank ist eine veraltete Kopie: jüngster Kurs `2026-11-23`, letzter Abgleich in `sync_runs` am `2026-11-20`,
  Bewertungen (`valuations`) zuletzt am `2026-12-20` neu gerechnet, aber mit Kursen vom 19./20./23.11.2026 (`details.priceDate`).
  Maßgeblich ist laut `AGENTS.md` („Betrieb“) die Datenbank im LXC; sie wurde nicht angefasst. Alle Scores unten sind daher
  „Stand Kurs ca. 19.–23.11.2026, Rechnung 20.12.2026“.
- Der lokalen Datenbank fehlen neuere Tabellen des Schemas (z. B. `order_log`, `stock_requests`); `pnpm run backtest` und
  `pnpm run forward` wurden bewusst **nicht** gestartet, weil `Database` beim Öffnen Migrationen anwendet (`AGENTS.md`,
  „Datenbank und Migrationen“), also schreiben würde. Ausgewertet wurden die gespeicherten Läufe in `data/backtest/*.json`.
- In „Cited Findings“ stehen nur Dinge, die in Dateien oder der DB stehen (auch einfache Auszählungen daraus, als solche
  markiert). Eigene Schlüsse stehen unter „Inferences“.

## 1. Was sind die Regeln der Rückflussrendite (Eingaben, Filter, Gewichte, Profile, Universum)?

### Takeaway

Die Strategie ist ein invertiertes DCF: Sie sucht den Zinssatz, bei dem der Barwert der erwarteten Rückflüsse (Dividende plus
Netto-Rückkäufe, gedeckelt auf den freien Cashflow nach Aktienvergütung und Schuldentilgung) dem Kurs entspricht, kürzt jeden
Rückfluss um eine aus einem 15-Faktoren-Risikoraster abgeleitete Ausfallwahrscheinlichkeit und kauft nach Rang, mit
Positionsgröße `Basislimit · (1 − Risikowert)`. Sie ist ausdrücklich eine Nachbildung der Methode von Stefan Meißner
(„Yield Investing“), also des Betreibers der Wikifolios, mit eigenen, deutlich vorsichtigeren Zusatzregeln.

### Cited Findings

**Version und Herkunft**

- Geltende Fassung ist Version 1.1 vom 29.12.2026 — [STRATEGIE.md, Kopf](docs/strategien/rueckflussrendite/STRATEGIE.md); `export const VERSION = "1.1"` — [index.ts](src/strategies/rueckflussrendite/index.ts). Technische Rechenversion im jüngsten gespeicherten Rückblick: 11 (`meta.rechenversion`) — [main-r.json](data/backtest/main-r.json).
- Selbstbeschreibung im Code: „Titel mit der höchsten inneren Rendite aus Dividende, Rückkauf und Wachstum, nach Risiko gewichtet“; `metricLabel: "innere Rendite"` — [index.ts](src/strategies/rueckflussrendite/index.ts).
- Quellen der Strategie sind die Folien „Yield Investing“ von Stefan Meißner (Stand 23.11.2026), sein Buch „Langfristige Vermögensvermehrung mit wertorientierten Investments“ (2012, Kap. 5 und 6), seine Wikifolios „FocusedYieldInvesting“ und „Global Yield Investing“, ein Podcast-Interview, ein Börsenradio-Gespräch, ein Webinar bei finanzen.net (November 2026) und eine eigene Recherche „Quelle R“ — [STRATEGIE.md 9.1](docs/strategien/rueckflussrendite/STRATEGIE.md).
- „Dieses Dokument ist kein Angebot von Stefan Meißner und nicht mit ihm abgestimmt. Es gibt seine Methode so wieder, wie sie sich aus den genannten Quellen erschließt, und ergänzt sie um eigene Regeln.“ — [STRATEGIE.md 9.4](docs/strategien/rueckflussrendite/STRATEGIE.md). Der Bewertungs-Skill sagt: „Die Strategie bildet das Vorgehen von Stefan Meißner nach.“ — [.claude/skills/bewertung/AGENT.md](.claude/skills/bewertung/AGENT.md).
- Vom Vorbild übernommen: Ordnung nach innerer Rendite, jährliche Ausfallwahrscheinlichkeit, Rückfluss aus Dividenden und Rückkäufen, Gewinn-/Dividendenniveau und Wachstum aus der 10-Jahres-Reihe, Risikoraster mit 15 Faktoren, Risikoklassen mit Ausschluss, Positionslimit nach Risiko, Streuung, zurückhaltendes Umschichten, Auswahl nach Rang ohne Renditeziel und ohne Bargeldquote, zwei Profile, datierte Bewertungen. Nicht übernommen: die Buchmethode „innerer Wert minus Sicherheitsmarge“ — [STRATEGIE.md 9.2](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Bekannte Abweichungen vom Autor: (a) er stützt das Niveau auf Analystenschätzungen, die Strategie nur auf Abschlüsse; (b) er bewertet Unternehmen ohne Ausschüttung über Gewinn und spätere Ausschüttung, die Strategie rechnet bei Rückfluss 0 keine Rendite; (c) er füllt nur die oberen Positionen bis zum Limit und hat höhere Limits; (d) er setzt Dividende und Rückkäufe vom heutigen Stand an, die Strategie aus der Reihe (5-Jahres-Mittel); (e) er führt hohe Schulden nur über das Risiko, die Strategie zieht zusätzlich eine Tilgung vom Rückfluss ab — [STRATEGIE.md 9.3](docs/strategien/rueckflussrendite/STRATEGIE.md).

**Grundgedanke (Abschnitt 1)**

- Kein fairer Wert, keine Kursziele; gefragt wird, welche jährliche Rendite im heutigen Kurs steckt, wenn Rückflüsse wie angenommen kommen und das Unternehmen mit einer bestimmten Wahrscheinlichkeit ausfällt. Keine Stop-Loss-Marken, keine Währungsprognose, keine Steuern; ein fallender Kurs bei unveränderten Aussichten ist Grund nachzukaufen — [STRATEGIE.md 1](docs/strategien/rueckflussrendite/STRATEGIE.md).

**Rückfluss (Abschnitt 3)**

- Datengrundlage: Jahresabschlüsse der letzten 10 Jahre (`reihe.jahre`), mindestens 5 (`reihe.mindestjahre`); darunter kein Vorschlag. Fehlen in einem Jahr Gewinn oder Aktienzahl, gibt es keinen Vorschlag. Bei kürzerer Reihe entfallen Stetigkeits-Bonus (Faktor 1) und -Nachlass (Faktor 2). Die Mindestlänge 5 wurde gesetzt, „weil der Autor jüngere Börsenwerte wie Höegh Autoliners und Kaspi hält“ — [STRATEGIE.md 3.1, 10.1](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Wachstum einer Reihe: Durchschnitt der letzten Hälfte gegen Durchschnitt der ersten Hälfte, annualisiert; nicht bestimmbar, wenn einer der Durchschnitte nicht positiv ist — [STRATEGIE.md 3.2](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Gewinnniveau `G0`: letzter Gewinn je Aktie bei jährlich gestiegenem Gewinn; sonst Minimum aus hochgerechnetem Reihendurchschnitt, hochgerechnetem 5-Jahres-Durchschnitt und höchstem Gewinn der letzten 3 Jahre; unbereinigte Gewinne — [STRATEGIE.md 3.3](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Dividendenniveau: letzte reguläre Dividende, wenn nie um mehr als 3 % gekürzt; sonst `max(0, min(hochgerechneter Durchschnitt, letzte Dividende))`; Sonderdividenden zählen nicht — [STRATEGIE.md 3.4](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Netto-Rückkäufe: Durchschnitt der letzten 5 Jahre aus (Rückkäufe − Aktienausgabe − aktienbasierte Vergütung) je Aktie, mindestens 0; gilt auch für Finanzwerte — [STRATEGIE.md 3.5](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Rückflussdeckel `D = max(0, C − V − T)`: `C` = 5-Jahres-Durchschnitt des freien Cashflows je Aktie (bei Immobilienwerten operativer Cashflow); Zyklusregel: zeigt Faktor 1 einen Abzug, gilt der niedrigere Wert aus 5-Jahres-Mittel und Median der ganzen Reihe (ab 6 Jahren); `V` = aktienbasierte Vergütung; `T` = Tilgung des Nettoschulden-Überhangs über dem 3-fachen EBITDA über 10 Jahre. Finanzwerte: `D` = Gewinnniveau, ohne Zyklusregel, Vergütung und Tilgung — [STRATEGIE.md 3.6](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Rückflussniveau `R0 = min(A, D)` mit `A = Dividendenniveau + Netto-Rückkäufe`. „Ist das Rückflussniveau 0, lässt sich keine innere Rendite rechnen.“ — [STRATEGIE.md 3.7](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Jede Eingabe (Rückflussniveau, Wachstum, jeder der 15 Risikofaktoren) kann von Hand gesetzt werden und geht dem Vorschlag vor; „Das Urteil ist Teil der Methode, nicht eine Ausnahme von ihr“ — [STRATEGIE.md 3.8](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Schuldentilgung wird nicht berücksichtigt als Rückfluss an Eigentümer, sondern im Gegenteil abgezogen: „Die Tilgung gehört den Gläubigern; hohe Schulden dürfen einen Titel nicht attraktiver machen.“ — [STRATEGIE.md 3.6](docs/strategien/rueckflussrendite/STRATEGIE.md).

**Wachstum (Abschnitt 4)**

- Wachsender Gewinn: `g0 = min(g_G, max(0, g_U), 8,5 %, E)` mit `E = Einbehaltungsquote · Eigenkapitalrendite + 2 %`; Gewinn- und Umsatzwachstum jeweils der niedrigere Wert aus „je Aktie“ und „Gesamtunternehmen“ (damit Rückkäufe nicht doppelt zählen) — [STRATEGIE.md 4.1](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Schrumpfender Gewinn: gemessenes Wachstum, mindestens −5 % — [STRATEGIE.md 4.2](docs/strategien/rueckflussrendite/STRATEGIE.md). Nicht bestimmbares Gewinnwachstum (Verlustjahre): aus dem Umsatzwachstum, begrenzt auf −5 % bis 3 %, bei Verlusten am Reihenende höchstens 0 — [STRATEGIE.md 4.3](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Abschmelzen linear über 15 Jahre auf ein Dauerwachstum von höchstens 3 % — [STRATEGIE.md 4.4](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Steigende Ausschüttungsquote: Einbehaltene Gewinne zählen, soweit sie nachweislich Wachstum über 2 % Preissteigerung gebracht haben (volle Anrechnung ab 10 % Rendite auf Einbehaltenes); begründet mit Titeln niedriger Ausschüttung („3i, TBC, Adobe“) — [STRATEGIE.md 4.5](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Alle Wachstumsgrenzen gelten in Euro-Kaufkraft und werden je Berichtswährung um den Inflationsabstand verschoben — [STRATEGIE.md 4.6](docs/strategien/rueckflussrendite/STRATEGIE.md).

**Innere Rendite (Abschnitt 5)**

- Formel: `P = Σ R_t·(1−p)^t/(1+r)^t + Endwert`, `q = (1+g∞)(1−p)`; einstufig geschlossen `r = R0·(1−p)/P + q − 1` — [STRATEGIE.md 5.1](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Bandbreite: vorsichtig (R0·0,9; g0−1 Punkt), Basis, optimistisch (R0·1,1; g0+1 Punkt); Rang, Hürde und Zielportfolio verwenden den Basisfall — [STRATEGIE.md 5.2](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Währungsvergleich: `r_vergleichbar = (1+r)/(1+a) − 1`, `a` = IWF-Inflationsprognose der Berichtswährung minus Euroraum (Mittel der 4 Folgejahre) — [STRATEGIE.md 5.3, 10.1](docs/strategien/rueckflussrendite/STRATEGIE.md).

**Risiko (Abschnitt 6): 15 Faktoren, Höchstabzug / Bonus**

- 1 Gewinn- und Umsatzentwicklung 50 %/10 % (Zahlen); 2 Finanzierung 50 % (Zahlen); 3 Größe 40 % (Zahlen; Bilanzsumme 20 Mrd. € ohne Abzug bis 20 Mio. € voller Abzug, logarithmisch); 4 Existenzdauer 30 % (20 Jahre ohne Abzug, 3 Jahre voll); 5 Branche 25 % (Urteil); 6 Land 25 % (Sitz in Europa, Nordamerika oder Japan: 0; sonst Ausgangswert 12,5 %); 7 Wettbewerbsvorteile 20 %/20 % (Urteil); 8 Kapitalrendite 15 %/5 %; 9 EBIT-Marge 15 %/5 %; 10 Management 100 %/10 % (Urteil); 11 Zuverlässigkeit der Prognosen 40 % (Urteil); 12 Free Cashflow und Ausschüttung 25 %; 13 Abhängigkeiten 20 % (Urteil); 14 Währung 10 % (ohne Abzug nur EUR, USD, CHF, GBP, JPY); 15 Aktuelle Situation 30 % (Urteil) — [STRATEGIE.md 6.1, 6.2](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Faktor 1 Stufen: ab 3 Verlustjahren Höchstabzug 50 %; 1–2 Verlustjahre 25 %; Einbruch ohne Verlust 12,5 %; jedes Jahr gestiegen: Bonus 10 % — [STRATEGIE.md 6.2](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Faktor 2: Nettoschulden zu operativem Cashflow 3- bis 6-fach (bis 30 %), Zinsdeckung 8- bis 2-fach (bis 20 %), der höhere zählt, plus 10 % wenn kurzfristige Verbindlichkeiten > Umlaufvermögen; Nachlass bei stetigem Gewinn — [STRATEGIE.md 6.2](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Finanzwerte (ganzer Sektor Finanzdienstleistungen inkl. Zahlungsdienste, Vermögensverwalter, Beteiligungsgesellschaften): Faktoren 2, 8, 9 sind Urteil; solange offen, Ersatzabzug 10 % / 5 % / 2,5 %; Rückflussdeckel = Gewinnniveau — [STRATEGIE.md 6.4, 10.1](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Risikoklassen: bis 20 % hervorragend, bis 50 % durchschnittlich, bis unter 75 % riskant, **ab 75 % „Spekulation“ und ausgeschlossen**. Ausfallwahrscheinlichkeit `p = 0,5 % + 5 % · Risikowert` pro Jahr. Risiko wirkt zweimal: in der Rendite und im Positionslimit — [STRATEGIE.md 6.5](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Eichung der Urteilsstufen am Autor (Webinar): Coca-Cola nahe 0, Daimler um 50 %, „ein chinesisches Fintech wie Qfin mit 2 bis 3 % [Höchstgewicht] bei 70 bis 75 %, also noch unter dem Ausschluss“; Charter „eher moderat“, Universal Health „relativ defensiv“, Sandisk „relativ riskant“; er hält alle drei. „Am 25.11.2026 lagen von 18 Titeln aus seinen Depots 9 über dem Ausschluss; nach einer Neubeurteilung mit diesem Maßstab auf einer Testkopie waren es 5, jeder mit einem Befund aus dem Jahr 2026 (Qfin, X Financial, JD.com, Mutares, Sandisk).“ — [STRATEGIE.md 6.3](docs/strategien/rueckflussrendite/STRATEGIE.md).

**Portfolio (Abschnitt 7)**

- Kandidat ist, wer vollständig bewertet ist, keine zweifelhaften Zahlen hat, Risikowert unter 75 % hat, im Basisfall mindestens die Hürde (Rendite der zehnjährigen Euro-Staatsanleihe, Aufschlag 0) erreicht und vom Portfolio handelbar ist (Wikifolio: Anlageuniversum). Kandidaten kommen aus der Watchlist plus gehaltenen Titeln. Kein Renditeziel, kein gewolltes Bargeld — [STRATEGIE.md 7.1](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Verfahren: absteigend nach vergleichbarer innerer Rendite (gehaltene mit Aufschlag der Tauschschwelle); Gewicht `min(Positionslimit, freier Rest, freier Raum Branche, freier Raum Region)`, `Positionslimit = Basislimit · (1 − Risikowert)`; neue Titel unter der Mindestposition werden übersprungen. Im globalen Profil schließt das neue Titel mit Risikowert über etwa 69 % aus — [STRATEGIE.md 7.2](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Profile: fokussiert (Basislimit 15 %, Mindestposition 3 %, keine Branchen-/Regionsgrenzen, Tauschschwelle 3 Punkte, erfahrungsgemäß 6–12 Titel) und global (Basislimit 6,5 %, Mindestposition 2 %, höchstens 2 neue Titel je Branche und Region, Höchstanteil 20 % je Branche und 40 % je Region, Tauschschwelle 2 Punkte, 20–25 Titel) — [STRATEGIE.md 7.3](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Verkaufsregeln: Verkauf, wenn ein gehaltener Titel kein Kandidat mehr ist (Risikowert ab Ausschluss, Rendite unter Hürde) oder trotz Aufschlag aus dem Zielportfolio fällt; Limits gelten nur beim Kauf (gewachsene Positionen werden nicht gekürzt); keine Stop-Loss; unvollständige Bewertung oder zweifelhafte Zahlen sind kein Verkaufsgrund („stehen bleiben“); alles sind Vorschläge — [STRATEGIE.md 7.4](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Prüfung der Bewertung fällig nach 12 Monaten, bei Verschiebung der Vorschläge über die Bandbreite, Kursrückgang über 25 % oder Verschiebung der Analystenschätzung über 20 % (ab 3 Analysten) — [STRATEGIE.md 7.5, 10.1](docs/strategien/rueckflussrendite/STRATEGIE.md).

**Universum und Datenfilter**

- Es gibt **keinen** harten Ausschluss nach Land, Börse oder Branche und **keine** Mindest-Dividendenhistorie: Länder außerhalb Europa/Nordamerika/Japan kosten 12,5 % Risiko (Ausgangswert, Urteil kann anpassen), Nicht-Hauptwährungen 10 % — [STRATEGIE.md 6.1, 6.2](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Datenbestand: „Bestandteile von rund 30 Indizes weltweit und einzelne Börsen“; Watchlist = von einem Menschen ausgewählte, vollständig bewertete Titel; nur sie kommen ins Zielportfolio — [STRATEGIE.md 2](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Plausibilitätsgrenzen (10.3): Rückflussniveau über 30 % des Kurses oder Kurs unter dem 2-fachen Gewinnniveau gilt als Datenfehler; „Diese Grenzen fangen vor allem Hinterlegungsscheine mit Zahlen in anderer Stückelung, treffen aber auch echte Sonderfälle“. `plausibilitaet.dividende` (3-fach) erkennt Papiere, die nur einen Bruchteil der Aktie verbriefen. Rückblick und Arm „zahlen“: Mindestmarktwert 300 Mio. €, Währungen ohne EZB-Referenzkurs ausgeschlossen, von Doppelnotierungen bleibt die mit dem größten Marktwert — [STRATEGIE.md 8.1, 10.3](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Lokale DB: 13.211 Titel in `stocks`, 184 Titel auf der Watchlist der Rückflussrendite (dieselben 184 bei der Dividendenrendite); davon 170 vollständig bewertet, 110 mit Risikowert unter 75 %, 60 ab 75 % (eigene Auszählung) — [data/investing.sqlite, Tabellen stocks/watchlist/valuations](data/investing.sqlite).

### Inferences

- „Stefan“ und das Wikifolio „wffoyieldi“ sind sehr wahrscheinlich Stefan Meißner und sein Wikifolio „FocusedYieldInvesting“ (das Kürzel `wffoyieldi` selbst kommt im Repository nicht vor; die Strategie nennt „FocusedYieldInvesting“ und „Global Yield Investing“ als Vorbild der beiden Profile). Die eigene Strategie ist also kein unabhängiger Ansatz, sondern eine regelgebundene, vorsichtigere Nachbildung des fremden Portfolios; ein Vergleich misst vor allem, was die eigenen Zusatzregeln (Cashflow-Deckel, Tilgungsabzug, 5-Jahres-Mittel der Rückkäufe, keine Analystenschätzungen, keine Bewertung ausschüttungsloser Titel) und das mechanische Urteil kosten oder bringen.
- Schuldenabbau ist kein positiver Eingang in die Rechnung (anders, als die Bezeichnung „Rückfluss“ vermuten lassen könnte): Er senkt den Deckel. Wachstum ist auf 8,5 % gedeckelt und schmilzt ab; hochwachsende Titel ohne Ausschüttung haben in dieser Rechnung strukturell keine oder eine niedrige Rendite.
- Die Addition der Risikoabzüge führt bei Schwellenländer-Titeln schnell an den Ausschluss: Land 12,5 % + Währung 10 % = 22,5 % vor jedem weiteren Befund.

### Gaps

- Der Regeltext der Folien/des Buchs selbst liegt nicht im Repository (nur die Wiedergabe in STRATEGIE.md und Mitschriften in `docs/Interview.md`, `docs/webinar.md`, `docs/podcast.md`, nicht gelesen).
- Ob „wffoyieldi“ tatsächlich das Kürzel von „FocusedYieldInvesting“ ist, ist aus dem Repository nicht belegbar.

## 2. Was hält das Änderungsprotokoll fest, was sind die offenen Fragen (11) und die Grenzen (8.3)?

### Takeaway

Seit Version 1.0 (22.11.2026) wurde nur eine Schutzregel angenommen (1.1: zweifelhafte Zahlen werden nicht gekauft); alle
Versuche, die Strategie näher an das Vorgehen des Autors zu rücken (Rückkäufe des letzten Jahres, höhere Basislimits, keine
Tilgung bei stabilen Schuldnern), wurden im Rückblick verworfen. Der Rückblick selbst ist nach eigener Aussage stark nach oben
verzerrt; mit eingestellten Titeln fällt das fokussierte Profil von +20,7 % auf etwa +12,7 bis +16,5 % p. a.

### Cited Findings

**Angenommen**

- 29.12.2026, Version 1.1: Zweifelhafte Titel sind keine Kandidaten, gehaltene bleiben stehen; stehende Titel belegen ihren Anteil vorab. Schneller Rückblick vorher = nachher: +20,7 % p. a., Fenstermedian +67 %, Güte 0,77, schwaches Viertel 0,35, Umschlag 68 %, größter Rückgang −34 %. „angenommen als Schutz vor Datenfehlern, nicht wegen eines Vorsprungs“ — [AENDERUNGEN.md, 29.12.2026](docs/strategien/rueckflussrendite/AENDERUNGEN.md).
- 20.12.2026 (ohne Version): neue Warnung `plausibilitaet.dividende`; trifft auf einer LXC-Kopie (19.889 Titel) 290 Titel, u. a. „Kazakhtelecom; dagegen Halyk mit fehlerhafter Historie“ — [AENDERUNGEN.md, 20.12.2026](docs/strategien/rueckflussrendite/AENDERUNGEN.md).
- 20.11.2026 (vor Versionierung): Tauschschwelle fokussiert 1 → 3 Punkte. Gesamtrendite/Güte/Umschlag je Schwelle: 0 Punkte +313 %/0,47/90 %; 1 Punkt +356 %/0,51/84 %; 2 Punkte +422 %/0,57/76 %; 3 Punkte +562 %/0,68/68 %; 5 Punkte +472 %/0,61/58 %. „Gestützt ist allenfalls ‚höher als 0 bis 1 Punkt‘.“ — [AENDERUNGEN.md, 20.11.2026](docs/strategien/rueckflussrendite/AENDERUNGEN.md).
- 19./20.11.2026 (vor Versionierung, ohne Rückblick): Ersatzabzug Finanzwerte (Finanzwerte unter den 200 höchsten Renditen 82 → 64); Euro-Kaufkraft, Zyklusregel, Vergütung im Deckel (mittlere Rendite Tenge 7,51 % → 9,65 %); Wachstum aus dem Umsatz; kurze Historie ab 5 Jahren (Anlass: Höegh Autoliners, Kaspi); Auswahl nach Rang statt Hürde „Anleihe + 5 Punkte, mind. 7 %“ (Anlass: „Im Depot des Autors standen 17 von 18 Titeln auf ‚verkaufen‘; die alte Hürde ließ nur einen von 18 Titeln zu und hielt drei Viertel bar“) — [AENDERUNGEN.md, Einträge 19./20.11.2026](docs/strategien/rueckflussrendite/AENDERUNGEN.md).

**Verworfen (jeweils mit Kennzahlen)**

- 20.12.2026, konvexe/flachere Ausfallwahrscheinlichkeit (11.1), LXC-Kopie mit allen eingestellten Titeln, 2016-10 bis 2026-12: Stand fokussiert +12,7 % p. a., Fenstermedian +37 %, Güte 0,53, Umschlag 65 %, größter Rückgang −30 %, 9,4 Titel; quadratisch +14,1 % (besser in 55 % der Fenster); exponentiell +13,6 %; linear 0,2 % + 6,15 %: +13,9 %. Global Stand: +12,4 % p. a., Fenstermedian +43 %, Güte 0,62, Umschlag 49 %, Rückgang −30 %, 21,5 Titel. Verworfen: Varianten gewinnen fast nur 2016–2020 — [AENDERUNGEN.md, 20.12.2026](docs/strategien/rueckflussrendite/AENDERUNGEN.md).
- 25.11.2026, Rückfluss vom heutigen Stand (11.25; Anlass Imperial Brands: Autor 3,09 GBP, Strategie 2,17 GBP): Variante A (Netto-Rückkäufe des letzten Jahres) +15,6 % statt +20,7 % p. a., besser in 28 % der Fenster; Variante B +14,4 %, besser in 38 %. „Die Abweichung vom Autor bleibt; er kennt das laufende Programm, die Regel nur die Zahl des letzten Jahres.“ — [AENDERUNGEN.md, 25.11.2026](docs/strategien/rueckflussrendite/AENDERUNGEN.md).
- 25.11.2026, Basislimits 20 %/10 % wie beim Autor (11.4): fokussiert +20,9 % statt +20,7 %, aber 7,6 statt 9,8 Titel, schwaches Viertel 0,19 statt 0,35; global mit eingestellten Titeln +11,2 % statt +12,7 %, besser in 24 % der Fenster. „Größere Positionen brauchen das Urteil, das der Autor hat und der Rückblick nicht.“ — [AENDERUNGEN.md, 25.11.2026](docs/strategien/rueckflussrendite/AENDERUNGEN.md).
- 25.11.2026, keine Tilgung bei stetigem Gewinn und nicht schrumpfendem Umsatz (11.8; Anlass Charter: Rückfluss 38,04 → 4,01 je Aktie): mit eingestellten Titeln fokussiert +13,3 % statt +15,4 % p. a., global +11,7 % statt +12,7 % — [AENDERUNGEN.md, 25.11.2026](docs/strategien/rueckflussrendite/AENDERUNGEN.md).
- 25.11.2026, gehaltene Titel vorab zur Branchen-/Regionsgrenze zählen (11.23): global +9,2 % statt +12,7 % p. a. — [AENDERUNGEN.md, 25.11.2026](docs/strategien/rueckflussrendite/AENDERUNGEN.md).
- 23.11.2026, Schlussdividende dem Vorjahr zuordnen (Fenstermedian +73 %, aber nur in 45 % der Fenster besser) und Sonderdividenden nach Höhe (besser in 14 %) — [AENDERUNGEN.md, 23.11.2026](docs/strategien/rueckflussrendite/AENDERUNGEN.md).
- 23.11.2026, Mengenprobe bei Rückkäufen (Aktienzahl muss sinken) und Sprung der Aktienzahl: besser nur in 14 % der Fenster, größter Rückgang −41 % — [AENDERUNGEN.md, 23.11.2026](docs/strategien/rueckflussrendite/AENDERUNGEN.md).
- Vor Versionierung ohne festgehaltene Kennzahlen probiert und nicht übernommen: Grenze bei 20 % innerer Rendite, Auswahl ohne Asien, jährliches Umschichten — [AENDERUNGEN.md, 20.11.2026 „Weitere Varianten“](docs/strategien/rueckflussrendite/AENDERUNGEN.md).

**Offene Fragen (Strategie 11), nach Stand**

- Nicht geprüft: 11.3 Steuern beim Tausch; 11.5 Wachstum aus dem Umsatz bei Zyklikern (genannt: Sandisk, Höegh Autoliners, Safe Bulkers); 11.6 Reichweite der Zyklusregel; 11.7 Deckel zu hart bei investierenden Unternehmen und Finanzsparten (BMW, Mercedes-Benz, ADM); 11.10 Median ohne Trendkorrektur; 11.11 Zykliker doppelt bestraft (Safe Bulkers 68 % allein aus Zahlen); **11.12 Unternehmen ohne Ausschüttung** (Autor: Gewinn und bereinigten FCF fortschreiben, später Ausschüttungsquote; Beispiel Sandisk); 11.14 Abstand zu Anleihe/Weltindex als Maß der Investitionsquote; 11.16 Faktor 12 bei Immobilienwerten; 11.18 Tauschschwelle global; 11.19 Bargeldpuffer Wikifolio; 11.24 Beteiligungsgesellschaften nach dem Geschäft einordnen (3i mit Action) — [STRATEGIE.md 11](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Offen/unentschieden: 11.2 Sicherheitsmarge in der Hürde (durchgerechnet: aus der Watchlist fiele nur Universal Health heraus); 11.9 bekannte Unstimmigkeit beim Rückflussniveau von Hand; 11.13 Analystenschätzungen fürs Niveau; 11.15 Finanzwerte im Datenbestand (goeasy, PennantPark: 15–24 % Ausschüttungsrendite, Risikoabzug hilft wenig); 11.17 Nutzen der Urteilsfaktoren (nur per Vorwärtsprotokoll, frühestens in 2–3 Jahren) — [STRATEGIE.md 11](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Geprüft und verworfen: 11.1, 11.4 (offen bleibt „ein Verfahren, das wie der Autor nur die oberen Positionen auffüllt“), 11.8, 11.20–11.23, 11.25. Angenommen: 11.26 — [STRATEGIE.md 11](docs/strategien/rueckflussrendite/STRATEGIE.md).
- 11.8 wörtlich: „Die Regel widerspricht dem Autor: Im Webinar ist Charter seine größte Position mit ‚eher moderatem‘ Risiko, die Schulden nennt er als Risiko […] und zählt die Rückkäufe voll.“ — [STRATEGIE.md 11.8](docs/strategien/rueckflussrendite/STRATEGIE.md).

**Grenzen (8.3)**

- Survivorship-Bias: Mit 3.638 nachgeladenen eingestellten Titeln (ab 20 Mio. USD Monatsumsatz) fällt der Rückblick fokussiert von +20,7 % auf +16,5 % p. a. (+565 % → +365 %; Index +12,4 % p. a.), Güte 0,77 → 0,59, schwaches Viertel 0,35 → 0,12, größter Rückgang −34 % → −37 %; Index geschlagen in 52 statt 69 % der Fenster. Treiber 2016–2020: schuldenfinanzierte Rückkäufer bei schrumpfendem Geschäft (Bed Bath & Beyond, QVC, Tupperware). „der Bias ist rund 4 Punkte im Jahr“ — [STRATEGIE.md 8.3](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Weitere Grenzen: nur Zahlenfaktoren (keine Urteile, keine Handwerte); Abschlüsse in heutiger Fassung; heutige Inflationsprognose für alle Stichtage; Handel zum Schlusskurs, keine Steuern; nur etwa drei unabhängige Dreijahreszeiträume; Tauschschwelle auf derselben Reihe gewählt; dünne Auswahl vor 2016 — [STRATEGIE.md 8.3](docs/strategien/rueckflussrendite/STRATEGIE.md).

### Inferences

- Das Protokoll zeigt ein Muster: Jede Regel, die den Autor genauer nachbildet (heutiger Rückfluss, größere Positionen, Tilgung weglassen), verschlechtert die mechanische Auswahl, weil sie ohne sein Einzelurteil auch die „falschen“ Titel (schuldenfinanzierte Rückkäufer, einmalige Programme) nach oben holt. Der Unterschied zum Wikifolio ist damit überwiegend eine Urteils-, keine Formelfrage.
- Die je nach Datenstand genannten Zahlen für „Stand fokussiert mit eingestellten Titeln“ schwanken (15,4 % am 25.11., 16,5 % in 8.3, 12,7 % am 20.12. bis 2026-12); die Größenordnung des Survivorship-Effekts ist also selbst unsicher (4 bis 8 Punkte p. a.).

### Gaps

- Für mehrere frühe Änderungen sind keine Kennzahlen festgehalten („nicht festgehalten“).
- Ein Rückblick mit Urteilsfaktoren existiert nicht und ist rückwirkend nicht möglich.

## 3. Wie unterscheidet sich die zweite Strategie „Höchste Dividendenrendite“?

### Takeaway

Sie ist eine absichtlich simple Messlatte: die zehn Watchlist-Titel mit der höchsten Dividendenrendite der letzten zwölf Monate,
je 10 %, ohne Bewertung, Urteil, Grenzen oder Tauschschwelle. Im Rückblick liegt sie klar hinter der Rückflussrendite.

### Cited Findings

- Version 1.2 vom 29.12.2026; zehn Titel je 10 %; Sonderdividenden (Kennzeichnung der Quelle oder über dem 3-fachen Median der drei Vorjahre) zählen nicht; Rendite über 15 % gilt als zweifelhaft; Zahlungen nur in Kurswährung („Hinterlegungsscheine, deren Dividende der Anbieter in der Heimatwährung meldet, fallen heraus“); „angelehnt an ‚Dogs of the Dow‘“ — [dividendenrendite/STRATEGIE.md 1–2.3](docs/strategien/dividendenrendite/STRATEGIE.md).
- Zweck: „Bringt die aufwendige Rechnung der Rückflussrendite […] mehr als die schlichte Regel?“ — [dividendenrendite/STRATEGIE.md, Einleitung](docs/strategien/dividendenrendite/STRATEGIE.md).
- Rückblick Version 1.1/1.2 (2016-10 bis 2026-11, nach Kosten): +9,4 % p. a., Fenstermedian +29 %, Güte 0,32, schwaches Viertel −0,02, Umschlag 155 %, größter Rückgang −60 %; gegen die Rückflussrendite nur in 28 % der Fenster besser (Median der Differenz −56,3 Punkte). Version 1.0 (+18,0 % p. a.) kaufte vor allem Datenfehler und Sonderdividenden — [dividendenrendite/AENDERUNGEN.md](docs/strategien/dividendenrendite/AENDERUNGEN.md).
- Gespeicherter Lauf vom 29.12.2026: Gesamt +148,0 %, CAGR 9,44 %, Schwankung 25,8 %, größter Rückgang −59,9 %, Umschlag 155 %, 10 Titel — [main-d.json, `full.strategy`](data/backtest/main-d.json).

### Inferences

- Rückkäufer ohne oder mit kleiner Dividende (Charter, SanDisk, Qfin, Kaspi über ADR) sind für die Dividendenrendite-Strategie unsichtbar; sie ist als Vergleich zu einem Rückkauf-lastigen Portfolio wie „wffoyieldi“ ungeeignet.

### Gaps

- `strategy_screening` ist in der lokalen DB leer (0 Zeilen); Dividendenrenditen der 14 Titel wurden nicht ermittelt.

## 4. Wie werden Änderungen bewertet (Selbstlernende-Strategie.md, Spezifikation 8.1/8.2)?

### Takeaway

Änderungen laufen durch einen festen Kreislauf (Vermutung → Rückblick gegen `main` → Änderungsprotokoll → Version), gelesen wird
der Median rollender Dreijahresfenster vor dem Mittel; ein Vorsprung nur im Mittel oder in einem Zeitraum trägt keine Änderung.
Die einzige Messung ohne Rückschaufehler ist das Vorwärtsprotokoll, das erst nach etwa zwei Jahren aussagekräftig wird.

### Cited Findings

- Rückblick: Stichtage alle drei Monate ab Oktober 2016; Bewertung aller Titel des Datenvorrats nur mit damals Bekanntem (Abschlüsse gelten ab Juni des Folgejahres als veröffentlicht); Risikowert nur aus Zahlenfaktoren mit Ersatzabzügen; Kosten 0,25 % je Handelsumsatz; Bargeldzins und Hürde aus der EZB-Zinskurve; Verlust von 50 % bei eingestellter Kursreihe; Vergleich mit SPDR MSCI ACWI IMI (SPYI.DE) und 200 Zufallsläufen; rollende 36-Monats-Fenster; Güte Sharpe- und Calmar-artig, als Median und schwaches Viertel — [SPEZIFIKATION.md 8.1](docs/SPEZIFIKATION.md).
- „Das Ergebnis ist ein unbeurteiltes Screening, nicht das Depot des Autors.“ — [SPEZIFIKATION.md 8.1, Punkt 3](docs/SPEZIFIKATION.md).
- Leseregel: „Gelesen wird der Median der Fenster vor dem Mittel, dazu der Anteil der Fenster, in denen die Änderung besser ist, die Güte (auch im schwachen Viertel), der Umschlag und der größte Rückgang. Ein Vorsprung nur im Mittel oder nur in einem Zeitraum trägt keine Änderung.“ — [SPEZIFIKATION.md 8.1](docs/SPEZIFIKATION.md).
- Vorwärtsprotokoll: zum ersten Abgleich eines Monats je Profil zwei Arme, „zahlen“ (ganzer Datenvorrat, nur Zahlenfaktoren, Filter wie Rückblick) und „urteil“ (Watchlist mit allen Risikofaktoren); dazu die Rangliste der besten 100 (`forward_ranking`); „mit zehn bis zwölf Titeln ist ein Unterschied der Arme erst nach etwa zwei Jahren mehr als Rauschen“ — [SPEZIFIKATION.md 8.2](docs/SPEZIFIKATION.md); ebenso [STRATEGIE.md 8.4](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Stufenplan: 1 Rückblick als Werkzeug, 2 Vorwärtsprotokoll, 3 Gütemaß, 4 kleine erklärbare Parametersuche (walk-forward, jüngster Zeitraum ab Oktober 2023 gesperrt), 5 Jev/Webrecherche über die Arme prüfen, 6 Survivorship, 7 maschinelles Lernen (später). Grundsatz: „Erst die Messung vertrauenswürdig machen, dann Parameter suchen, erst zuletzt maschinell lernen.“ — [Selbstlernende-Strategie.md](docs/Selbstlernende-Strategie.md).
- Signalstärke: „etwa 1,5 Punkte Folgerendite je Quartal zwischen bestem und schlechtestem Dezil“ (Auswertung vom 20.11.2026, nicht Teil des Werkzeugs) — [Selbstlernende-Strategie.md, Entscheidungen](docs/Selbstlernende-Strategie.md).
- Survivorship-Pilot (Stufe 6): mit bereinigten eingestellten Titeln +562 % → +315 % (15,2 % p. a.), ohne den Datenartefakt Cosan +378 %; „Der Survivorship-Effekt ist groß: −184 bis −247 Prozentpunkte Gesamtrendite“; gekauft wurden sieben eingestellte Titel, u. a. Bed Bath & Beyond (14,6 % Gewicht, −46 % und −52 %) — [Selbstlernende-Strategie.md, Stufe 6](docs/Selbstlernende-Strategie.md).
- Kreislauf und Commit-Hook (Version nur mit Änderungsprotokoll, Abdruck, Szenario und Kennzahlen des Rückblicks) — [AGENTS.md, „Regeln für Änderungen“](AGENTS.md).

### Inferences

- Nach den eigenen Maßstäben des Projekts wäre „das Wikifolio hat uns in einem Zeitraum geschlagen“ kein hinreichender Grund für eine Regeländerung; verlangt wäre eine prüfbare Vermutung, die im Rückblick über die Mehrheit der Fenster und im schwachen Viertel trägt.

### Gaps

- Der Abschnitt 8.2 nennt für Stufe 5 einen Vergleich der Arme; in der lokalen DB gibt es dafür noch keine Daten (siehe Frage 5).

## 5. Was enthält das Muster-/Zielportfolio, wie hat es sich entwickelt, gibt es einen gespeicherten Wikifolio-Vergleich?

### Takeaway

Belastbare Live-Performance gibt es lokal nicht: Das Vorwärtsprotokoll hat genau einen Eintrag (23.11.2026, nur Arm „zahlen“),
das Testportfolio „Wikifolio Test“ hat zwei verwertbare Tagesstände (rund 99.000 €), ein Musterportfolio und ein gespeicherter
Vergleich mit „wffoyieldi“ existieren in der lokalen Kopie nicht. Die einzige lange Reihe ist der (verzerrte) Rückblick:
fokussiert +565 % bzw. 20,7 % p. a. von Oktober 2016 bis November 2026 ohne eingestellte Titel.

### Cited Findings

**Gespeicherter Rückblick, Rückflussrendite 1.1, fokussiert (Lauf `main-r`, erstellt 2026-12-29, 2016-10 bis 2026-11, Enddatum 2026-11-23, ohne Zufall und Index)**

- Gesamt +564,9 % (Indexstand 100 → 664,9), CAGR 20,72 %, Schwankung 25,5 %, größter Rückgang −33,5 %, Umschlag 67,9 % je Umschichtung, im Mittel 9,77 Titel; mittlere Hürde 1,27 %, mittlerer Bargeldzins 1,08 % — [main-r.json, `full`, `meta.optionen`](data/backtest/main-r.json).
- Zeiträume: 2016-10 bis 2020-02 +67,7 %; 2020-02 bis 2023-07 +140,8 %; 2023-07 bis 2026-11 +64,6 % — [main-r.json, `periods`](data/backtest/main-r.json).
- 29 Dreijahresfenster: Median +67,2 %, schlechtestes +4,5 %, bestes +224,1 % (eigene Auszählung aus `windows`) — [main-r.json](data/backtest/main-r.json).
- Verlauf zum Jahresende (Start 100): 2016 117,9; 2017 111,5; 2018 131,7; 2019 176,9; 2020 286,5; 2021 441,2; 2022 412,6; 2023 435,8; 2024 492,8; 2025 578,1; 2026-11 664,9 — [main-r.json, `strategy`](data/backtest/main-r.json).
- Der Lauf `aenderung-r` (Vergleich vom selben Tag) hat identische Kennzahlen — [aenderung-r.json](data/backtest/aenderung-r.json).
- Letzte Umschichtung im Rückblick (2026-10), Gewichte danach: goeasy 12,4 %, Nova Ljubljanska Banka 11,6 %, Western Union 11,6 %, Kumba Iron Ore 11,3 %, Alamtri Resources 11,0 %, Indo Tambangraya 10,2 %, Perusahaan Gas Negara 9,4 %, Hua Xia Bank 8,2 %, Verra Mobility 7,7 %, FinVolution 6,5 % — [main-r.json, `trades["2026-10"]`](data/backtest/main-r.json).
- Über alle 41 Umschichtungen hielt der Rückblick 109 verschiedene Titel; am häufigsten Novonesis (25 Stichtage), Prima Andalan Mandiri (14), Alliance Resource Partners (12), Bukit Asam (12), AMC Global Media (10). Mittleres Zielgewicht nach Sektor: Financial Services 28,4 %, Basic Materials 18,4 %, Consumer Cyclical 16,8 %, Energy 15,4 %, Communication Services 5,2 %, Healthcare 4,4 %, Real Estate 4,4 %, Technology 0,7 %. Nach Region: Europa 38,1 %, Nordamerika 35,3 %, Asien 20,1 %, Südamerika 4,3 %, Afrika 1,7 %. Nach Land: US 33,1 %, GB 13,1 %, DK 11,8 %, ID 10,2 %, CN 7,1 % (eigene Auszählung aus `trades`, Sektor/Region aus `stocks`) — [main-r.json](data/backtest/main-r.json), [data/investing.sqlite](data/investing.sqlite).
- Diagnose des Laufs: übersprungene Titel-Stichtage wegen „unplausibel“ 225.333, Kurs 81.048, Wechselkurs 44.995, Split 30.990, Marktwert 30.605; Kandidaten je Stichtag 2.251 (2016-10) bis 3.401 (2026-10); `delistings: []` (dieser lokale Lauf enthält keine eingestellten Titel) — [main-r.json, `diagnostics`, `candidatesPerDate`](data/backtest/main-r.json).
- Dokumentierte Vergleichswerte Version 1.0 (Lauf 22.11.2026): Strategie +562 %, MSCI World +215 %, Zufallsauswahl (Median aus 200) +156 %; Rendite p. a. 20,7 % gegen 12,1 %; Schwankung 25 % gegen 13 %; größter Rückgang −34 % gegen −19 %; Güte 0,68 gegen 0,65; schlägt den Index in 69 % der Fenster; je Zeitraum +68 %/+141 %/+64 % gegen Index +33 %/+53 %/+55 % — [STRATEGIE.md 8.2](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Globales Profil (nur im Änderungsprotokoll): ohne eingestellte Titel +14,8 % p. a., Fenstermedian +46 %, Güte 0,65, größter Rückgang −38 %, 22,1 Titel; mit eingestellten Titeln +12,7 % p. a. (25.11.) bzw. +12,4 % (20.12.) — [AENDERUNGEN.md, 25.11. und 20.12.2026](docs/strategien/rueckflussrendite/AENDERUNGEN.md).

**Vorwärtsprotokoll (lokale DB)**

- `forward_log` hat 34 Zeilen, alle vom 2026-11-23, Strategie rueckflussrendite, Arm „zahlen“, Strategieversion 1.0, Rechenversion 10: fokussiert 10 Titel (Summe 100 %), global 24 Titel (99,2 %). `forward_ranking`: 100 Zeilen, nur Arm „zahlen“. Für den Arm „urteil“ stehen in `settings` zwar Marken (`forward-log:urteil:*` = `2026-11`), aber keine Zeilen — [data/investing.sqlite, forward_log/forward_ranking/settings](data/investing.sqlite).
- Arm „zahlen“, fokussiert, 23.11.2026 (Gewicht, innere Rendite, Risikowert): SLM Corp 12,4 % (21,8 %, 0,18); Nova Ljubljanska Banka 11,6 % (27,9 %, 0,23); Western Union 11,5 % (25,5 %, 0,23); Kumba Iron Ore 11,2 % (24,2 %, 0,25); Alamtri Resources Indonesia 11,0 % (22,9 %, 0,27); Indo Tambangraya Megah 10,1 % (22,5 %, 0,33); Future PLC 9,6 % (21,3 %, 0,28); goeasy 8,7 % (22,3 %, 0,42); Hua Xia Bank 8,2 % (22,8 %, 0,45); GQG Partners 5,7 % (26,2 %, 0,62) — [data/investing.sqlite, forward_log](data/investing.sqlite).
- Arm „zahlen“, global, 23.11.2026 (24 Titel): Lennar 6,5 %, LKQ 5,9 %, Allwyn 5,5 %, United Tractors 5,1 %, NLB 5,0 %, Western Union 5,0 %, Kumba 4,9 %, Alamtri 4,8 %, Future 4,7 %, Indo Tambangraya 4,4 %, **Halyk (GDR) 4,2 %** (r 20,0 %, Risiko 0,35), Perusahaan Gas Negara 4,1 %, Exxaro 4,1 %, Vale (zwei Notierungen, 4,0 % + 3,8 %), Kia 3,9 %, Hua Xia 3,6 %, Yancoal 3,4 %, Stabilus 3,2 %, TeamViewer 3,0 %, Brightstar Lottery 2,9 %, Banco do Brasil 2,8 %, GQG 2,5 %, Wienerberger 2,2 % — [data/investing.sqlite, forward_log](data/investing.sqlite).
- Rangliste Top 100 („zahlen“): Sektoren Financial Services 42, Consumer Cyclical 16, Energy 13, Basic Materials 10, Technology 2; Regionen Nordamerika 31, Asien 29, Europa 27, Südamerika 8 — [data/investing.sqlite, forward_ranking](data/investing.sqlite).
- Mehrere Titel dieses Arms sind im Projekt selbst als Datenfehler oder Problemfälle benannt: Hua Xia („Rückkäufe“ ohne sinkende Aktienzahl, 23,9 % statt 12,8 %), Nova Ljubljanska Banka (Aktienzahl springt um Faktor 5, 28,6 % statt rund 12 %) — [SPEZIFIKATION.md 9](docs/SPEZIFIKATION.md); Stabilus (Tilgungen als Rückkäufe, Vorschlag rund 14-mal zu hoch), goeasy (erwartete Kürzung) — [STRATEGIE.md 11.15, 11.20](docs/strategien/rueckflussrendite/STRATEGIE.md).

**Portfolios in der lokalen DB**

- Es gibt zwei Portfolios, beide `source = hand`, Profil global, Strategie rueckflussrendite, Auswahl Watchlist: „Depot comdirect“ (id 2, 18 Titel, 16.263 € sonstige Anlagen) und „Wikifolio Test“ (id 3, 20 Titel, 11.918 € bar). Spalten `wikifolio`, `synced_at`, `start_eur`, `started_on` sind leer; `tradable_stocks` ist leer — [data/investing.sqlite, portfolios/holdings](data/investing.sqlite).
- „Wikifolio Test“ Tagesstände: 2026-11-23 0 €; 2026-11-24 99.213,93 €; 2026-11-25 98.964,96 € — [data/investing.sqlite, portfolio_snapshots](data/investing.sqlite).
- „Wikifolio Test“, Ist und Ziel am 2026-11-25 (Ziel-Bargeld 0,9 %): NLB 6,5 %; Toll Brothers 6,3 %; Adobe 6,2 %; Halyk 6,1 %; Shurgard 5,4 %; Gruma 5,1 %; Kaspi 5,0 %; SLM 4,9 %; Murapol 4,8 %; UFP Industries 4,7 %; Universal Health 4,6 %; Allwyn 4,6 %; Betsson 4,5 %; Navigator 4,5 %; KB Home 4,3 %; Boise Cascade 4,2 %; EVS Broadcast 3,9 %; Dekuple 3,3 %; Western Union 2,8 %; Kumba 2,7 %; neu zu kaufen: 3i 2,4 %, BriQ Properties 2,1 % — [data/investing.sqlite, portfolio_snapshots.details (id 3)](data/investing.sqlite).
- „Depot comdirect“ hält (Stand lokal): Adobe, Charter, Comcast, FinVolution, Halyk, 3i, Inter & Co., JD.com, Kaspi, Mutares, Petrobras, Qfin, Sandisk, Stalexport, TBC Bank, Universal Health, Western Union, X Financial. Vorschlag der Strategie am 2026-11-25: halten Comcast 6,7 %, Halyk 6,5 %, Kaspi 6,4 %, TBC 5,2 %, Inter 4,2 %, FinVolution 3,6 %, UHS, Stalexport, Western Union; aufstocken Adobe, 3i (auf 6,1 %); neu kaufen NLB, Toll Brothers, Shurgard, Gruma, Murapol, Betsson, Boise Cascade, EVS, KB Home, Vipshop, BriQ; **verkaufen Sandisk (gehalten 15,1 %, „Risikowert ab 75 %“), Charter (5,6 %, „von Titeln mit höherer Rendite verdrängt oder Regelgrenze erreicht“), Mutares (3,7 %, Risikowert), Petrobras (verdrängt), JD.com, Qfin (2,0 %), X Financial (jeweils Risikowert ab 75 %)** — [data/investing.sqlite, portfolio_snapshots.details (id 2)](data/investing.sqlite).
- Musterportfolio ist im Code definiert als „ein Portfolio ohne echtes Geld, das den Vorschlägen seiner Strategie selbst folgt“, Startkapital standardmäßig 100.000 €, ohne Kosten und Steuern — [musterportfolio.ts](src/portfolio/musterportfolio.ts); vierte Portfolio-Art neben Hand, comdirect, wikifolio — [SPEZIFIKATION.md 6](docs/SPEZIFIKATION.md).
- Die wikifolio-Anbindung gilt dem **eigenen** Wikifolio über die offizielle Trading-API (Bestand übernehmen), nicht einem fremden — [SPEZIFIKATION.md 4, Zeile „wikifolio“](docs/SPEZIFIKATION.md); jüngste Commits `ac2d7db`, `8edf896`, `9d5497d` betreffen diesen Abgleich (`git log`).

### Inferences

- Das „Depot comdirect“ ist mit seinen 18 Titeln vermutlich das in Strategie 6.3 genannte Paket „18 Titel aus seinen Depots“ (des Autors), also eine Nachbildung der Meißner-Depots zum Testen und nicht zwingend ein echtes Depot; 9 der 14 Titel des Auftrags liegen darin (Charter, FinVolution, Halyk, 3i, Inter, Kaspi, Mutares, Qfin, Sandisk). Die Strategie würde 7 dieser 18 Positionen verkaufen, darunter die mit Abstand größte (Sandisk 15,1 %).
- Ein „Vergleich“ im Sinne der Commit-Nachrichten meint den Vergleich der Strategien je Portfolio in der Oberfläche, keinen gespeicherten Performance-Vergleich gegen „wffoyieldi“; ein solcher ist lokal nicht vorhanden.
- Die mechanische Auswahl (Rückblick, Arm „zahlen“) und die beurteilte Auswahl (Watchlist) sind zwei sehr verschiedene Portfolios: Erstere ist voll von indonesischer Kohle, Eisenerz, BDCs und Titeln mit bekannten Datenfehlern; die +20,7 % p. a. des Rückblicks beschreiben also nicht das Portfolio, das die Anwendung einem Nutzer vorschlägt.
- Der Rückblick-Verlauf zeigt 2021–2023 praktisch keine Wertsteigerung (441 → 436) nach einem sehr starken 2020/21; die Rendite ist stark auf einen Zeitraum konzentriert.

### Gaps

- Performance des Testportfolios/Musterportfolios seit Ende November 2026 und die Einträge des Vorwärtsprotokolls von Dezember 2026: stehen nur in der LXC-Datenbank, die laut Auftrag nicht berührt wurde. `pnpm run forward` wurde nicht ausgeführt (würde die lokale DB migrieren und Yahoo abrufen).
- Kein Indexvergleich in den lokalen Läufen (`benchmark: null`, `benchmark_prices` leer); Indexzahlen nur aus STRATEGIE.md 8.2 (damals MSCI World, heute ACWI IMI).
- Ein Rückblick des globalen Profils liegt nicht als Datei vor; Zahlen nur im Änderungsprotokoll.
- Warum der Arm „urteil“ am 23.11.2026 keine Zeilen hat, ist ungeklärt (am selben Tag gab es 237 vollständige Bewertungen).

## 6. Wie bewertet die Strategie die 14 Titel von „wffoyieldi“ im Einzelnen?

### Takeaway

Alle 14 Titel sind im Datenvorrat, 13 stehen auf der Watchlist und sind bewertet (Synchrony nicht). Nur vier sind attraktive
Kandidaten (Halyk Rang 1, 3i Rang 4, FinVolution Rang 5, Kaspi Rang 18 von 170); Inter & Co. und Charter sind zulässig, aber
weit hinten; sechs sind über den Risikowert ab 75 % ausgeschlossen (Qfin, SanDisk, Naspers, Geely, mutares, Thungela), Samsung
ist wegen Datenlücken unvollständig.

### Cited Findings

Alle Werte: jüngste Zeile in `valuations` (Datum 2026-12-20, Kurs vom 19.–23.11.2026) bzw. `screening` (2026-11-25); „Rang“ =
eigene Sortierung der 170 vollständigen Watchlist-Bewertungen nach innerer Rendite (in Klammern: Rang unter den 110 mit
Risikowert < 75 %). Handwerte tragen in `manual_inputs` die Notiz „Opus-Einschätzung vom 2026-11-23/25“ (teils „Websuche
(Kennzahlen), 19.11.2026“). Quelle für alle Zeilen: [data/investing.sqlite, valuations/screening/manual_inputs/stocks](data/investing.sqlite).

| Titel (Kennung)                                        | Watchlist  | Rückflussniveau: Vorschlag → Hand | Wachstum             | Risikowert               | Innere Rendite (vors./opt.) | Rang      | Ergebnis                                                         |
| ------------------------------------------------------ | ---------- | --------------------------------- | -------------------- | ------------------------ | --------------------------- | --------- | ---------------------------------------------------------------- |
| Halyk Savings Bank GDR (HSBK.LSE, KZT)                 | ja         | 1.985,7 → 2.250                   | 13,2 % (nominal KZT) | 5,5 %                    | 22,9 % (20,6/25,1)          | 1 (1)     | Kandidat; Ziel 6,1–6,5 % in beiden Portfolios                    |
| 3i Group (III.LSE, GBP)                                | ja         | 0,903 → 1,65                      | 8,4 %                | 5,5 %                    | 16,6 % (14,4/18,4)          | 4 (4)     | Kandidat; Ziel 6,1 % (Depot), 2,4 % (Wikifolio Test)             |
| FinVolution ADR (FINV.US, CNY)                         | ja         | 3,20 → 3,5                        | 7,3 % → 0 % (Hand)   | 69,4 %                   | 15,8 % (13,4/18,7)          | 5 (5)     | Kandidat; knapp unter Ausschluss; gehalten 3,6 %                 |
| Kaspi.kz (KSPI.US, KZT)                                | ja         | 154,9 → 4.200                     | 13,2 % → 9 % (Hand)  | 24,0 %                   | 13,0 % (11,2/14,6)          | 18 (17)   | Kandidat; Ziel 5,0–6,4 %                                         |
| Inter & Co. (INTR.US, BRL)                             | ja         | 0,543 → 0,7                       | 9,6 %                | 71,6 %                   | 8,0 % (6,4/9,6)             | 94 (82)   | zulässig, aber weit hinten; gehalten 4,2 % bleibt                |
| Charter Communications (CHTR.US)                       | ja         | 4,01 → 10                         | 1,9 % → 0 % (Hand)   | 54,7 %                   | 4,1 % (3,3/5,8)             | 135 (104) | zulässig, Verkaufsvorschlag „verdrängt“                          |
| Qfin Holdings ADR (QFIN.US, CNY)                       | ja         | 12,69 → 3,0                       | 7,9 % → 0 % (Hand)   | 88,6 %                   | 4,6 % (3,2/6,5)             | 130       | **ausgeschlossen** (Risikowert ≥ 75 %); Verkaufsvorschlag        |
| Naspers (NNW.F, USD-Berichte)                          | ja         | 0 → 1,2                           | 0 % → 3 % (Hand)     | 87,5 %                   | 2,2 % (−0,1/3,9)            | 149       | **ausgeschlossen**; Vorschlag ohne Hand: keine Rendite rechenbar |
| mutares (MUX.XETRA)                                    | ja         | 1,96 → 2,0                        | 8,5 % → 0 % (Hand)   | 111,3 %                  | 1,0 % (0,3/2,6)             | 154       | **ausgeschlossen**; Verkaufsvorschlag                            |
| Thungela Resources (TGA.LSE / TGA.JSE, ZAR)            | ja (beide) | 12,8 → 13                         | 9,6 % → 0 % (Hand)   | 168,4 %                  | 0,1 % / 0,2 % (−1,8/2,1)    | 157/158   | **ausgeschlossen**                                               |
| Geely Automobile (GELYF.US, CNY)                       | ja         | 0,22 → 0,43                       | 0,8 %                | 105,6 %                  | −0,9 % (−2,2/0,7)           | 161       | **ausgeschlossen**                                               |
| SanDisk (SNDK.US)                                      | ja         | 4,62 → 4,38 (Kurs 6.041,28 USD)   | 2,9 %                | 79,5 %                   | −1,5 % (−2,5/−1,5)          | 162       | **ausgeschlossen**; Verkaufsvorschlag (gehalten 15,1 %)          |
| Samsung Electronics GDR (SMSD.IL, KRW; Kurs 2.900 USD) | ja         | kein Vorschlag → 45.000 KRW       | 3 % (Hand)           | 54,5 % (unvollständig)   | 0,8 % vorläufig (−0,1/1,0)  | –         | **unvollständig**: 6 Zahlenfaktoren fehlen, kein Kandidat        |
| Synchrony Financial (SYF.US)                           | **nein**   | 2,858 (nur Screening)             | 3,25 %               | 17,5 % (mit Ersatzabzug) | 6,9 % (nur Screening)       | –         | nicht bewertet; im Screening Rang 719 von 3.523                  |

Einzelheiten je Titel (aus `valuations.details`, wo nicht anders vermerkt):

- **Halyk:** 10 Geschäftsjahre; Finanzwert, Deckel = Gewinnniveau 3.884 KZT; Dividendenniveau 1.864, Netto-Rückkäufe 122; Faktoren: Land 12,5 %, Währung 10 %, Gewinnentwicklung −10 % (Bonus), Wettbewerbsvorteile −10 %, Kapitalrendite −5 %, EBIT-Marge −5 %, Cashflow 5 %, Prognosen 5 %, Finanzierung 3 %. Hinweise: „Dividendenhistorie und Abschlusszahlen beziehen sich auf verschiedene Stückelungen (Faktor 438.7)“; „Zwei Schlussdividenden im Kalenderjahr 2024“. Die zweite Notierung HSBK.IL (nicht auf der Watchlist) kommt im Screening auf −1,7 % bei Risikowert 57,5 %. Arm „zahlen“ am 23.11.: Rang 14, 20,0 %, Risikowert 0,35.
- Zu Halyk nennt die Spezifikation als offene Frage: „Die Zahlen des Anbieters sind je Hinterlegungsschein und passen damit zum Londoner Kurs. Das ist aus der Aktienzahl geschlossen, nicht am Geschäftsbericht geprüft.“ — [SPEZIFIKATION.md 9](docs/SPEZIFIKATION.md); die Prüfung `plausibilitaet.dividende` trifft „Halyk mit fehlerhafter Historie“ — [AENDERUNGEN.md, 20.12.2026](docs/strategien/rueckflussrendite/AENDERUNGEN.md); ein Rückflussniveau von Hand hebt diesen Zweifel auf — [STRATEGIE.md 10.3](docs/strategien/rueckflussrendite/STRATEGIE.md).
- **3i:** Finanzwert („Beteiligungen“), Gewinnniveau 5,39 GBP, Dividendenniveau 0,90; Faktoren: Gewinnentwicklung 12,5 %, Prognosen 8 %, Abhängigkeiten 5 %, Cashflow 5 %, Management −10 %, Wettbewerbsvorteile −10 %, Kapitalrendite −5 %. Die steigende Ausschüttungsquote (4.5) ist ausdrücklich für Titel wie 3i gebaut — [STRATEGIE.md 4.5](docs/strategien/rueckflussrendite/STRATEGIE.md); offene Frage 11.24: 3i gehöre wegen Action eher nicht in die Branche Finanzwerte — [STRATEGIE.md 11.24](docs/strategien/rueckflussrendite/STRATEGIE.md).
- **FinVolution:** Finanzwert; Gewinnniveau 9,27 CNY, Dividendenniveau 1,82, Netto-Rückkäufe 1,38; Faktoren: Land 12,5 %, Währung 10 %, Größe 10,1 %, Existenzdauer 1,8 %, Cashflow 5 %, Prognosen 12 %, Branche 8 %, aktuelle Situation 10 %. Im Rückblick (nur Zahlen) als einziger der 14 Titel je gekauft: 2026-10 mit 6,5 % — [main-r.json, `trades["2026-10"]`](data/backtest/main-r.json).
- **Kaspi:** nur 7 Geschäftsjahre (2019–2025); in den Anbieterdaten Dividendenniveau 0 und nur Netto-Rückkäufe 154,9 KZT, daher Vorschlag 154,9 gegen Handwert 4.200 (Gewinnniveau 5.465; Cashflow-Deckel 3.162); Hinweis: „Sektor nach GICS ist ‚Financials‘, der Titel gilt aber nicht als Finanzwert; Rückflussdeckel und Faktoren 2, 8, 9 rechnen dann wie bei einem Industrieunternehmen.“ Faktoren: Land 12,5 %, Währung 10 %, Existenzdauer 3,5 %, Branche 8 %, Prognosen 10 %, Finanzierung 5 % (Vorschlag 20 %), Wettbewerbsvorteile −15 %, Management −5 %, Kapitalrendite −5 %, Marge −5 %.
- **Inter & Co.:** Finanzwert; Gewinnniveau 2,95 BRL, Dividendenniveau 0,54, keine Netto-Rückkäufe; Faktoren: Land 12,5 %, Währung 10 %, Gewinnentwicklung 12,5 % (Vorschlag 25 %), Prognosen 12 %, Finanzierung 8 %, Branche 5 %, Wettbewerbsvorteile 5 %, Cashflow 5 %, Größe 1,6 %.
- **Charter:** Dividendenniveau 0; Netto-Rückkäufe 38,04 USD je Aktie; freier Cashflow 31,78; Vergütung 3,80; Tilgungsabzug 23,97 → Deckel 4,01. Hinweise: „Hohe Schulden: 23.97 je Aktie und Jahr sind für die Tilgung angesetzt und zählen nicht als Rückfluss.“ / „Ausschüttungsniveau 38.04 auf den Rückflussdeckel 4.01 begrenzt.“ Handwert 10. Faktoren: Finanzierung 28 %, Prognosen 12 %, Kapitalrendite 5,7 %, Situation 5 %, Wettbewerbsvorteile 5 %, Branche 4 %, Marge −5 %.
- **Qfin:** Finanzwert; Vorschlag hoch (Gewinnniveau 44,0 CNY, Dividendenniveau 2,8, Netto-Rückkäufe 9,9 → 12,69), von Hand auf 3,0 und Wachstum 0 gesenkt; Faktoren: Prognosen 20 %, Existenzdauer 17,6 %, Land 12,5 %, Währung 10 %, Situation 10 %, Branche 8 %, Größe 5,5 %, Cashflow 5 % = 88,6 %. Der Autor nennt Qfin „sehr riskant“ mit 2–3 % Höchstgewicht, was nach der Eichung 70–75 % Risikowert entspräche — [STRATEGIE.md 6.3, 11.4](docs/strategien/rueckflussrendite/STRATEGIE.md).
- **Naspers:** Freier Cashflow deckt nichts: „Ausschüttungsniveau 1.83 auf den Rückflussdeckel 0.00 begrenzt.“ / „Rückflussniveau ist 0, eine innere Rendite lässt sich daraus nicht rechnen.“ Dazu Datenhinweis „EBIT über dem Umsatz in 2023, 2024, 2025, 2026“. Faktoren: Finanzierung 30 %, Land 12,5 %, Gewinnentwicklung 12,5 %, Cashflow 12,5 %, Prognosen 12 %, Abhängigkeiten 10 %, Branche 8 %, Management 5 %, Wettbewerbsvorteile −10 %, Marge −5 %. Die Hauptnotierung NPN.JSE hat im Screening Rückflussniveau 0 und keine Rendite.
- **mutares:** Finanzwert; Faktoren: Gewinnentwicklung 25 %, Prognosen 25 %, Finanzierung 20 %, Situation 10 %, Größe 7,8 %, Cashflow 5 %, Management 5 %, Kapitalrendite 5 %, Marge 5 %, Existenzdauer 3,5 %. Dividendenniveau 1,96 € bei Kurs 26,65 € (rund 7,4 % Ausschüttung), aber `p` rund 6 %.
- **Thungela:** 8 Geschäftsjahre; Zyklusregel greift (Median des freien Cashflows 19,48 statt Fünfjahresmittel 42,91 ZAR); Rückflussniveau 13 ZAR bei Kurs rund 117 ZAR (rund 11 %); Faktoren: Gewinnentwicklung 50 % (Höchstabzug), Finanzierung 20 %, Abhängigkeiten 20 %, Prognosen 20 %, Wettbewerbsvorteile 15 %, Größe 13,4 %, Land 12,5 %, Cashflow 12,5 %, Währung 10 %, Branche 5 %, Kapitalrendite −5 %, Marge −5 % = 168,4 %.
- **Geely:** Zyklusregel (Median 0,61 statt 1,52 CNY); Faktoren: Marge 15 %, Kapitalrendite 13,6 %, Land 12,5 %, Gewinnentwicklung 12,5 %, Prognosen 12 %, Währung 10 %, Finanzierung 10 %, Branche 10 %, Cashflow 5 %, Abhängigkeiten 5 %. Datenhinweis: „Berichtswährung CNY passt nicht zum Sitzland HK (HKD)“.
- **SanDisk:** nur 5 Geschäftsjahre (2022–2026, also genau die Mindestlänge); Dividendenniveau 0, Netto-Rückkäufe 4,62 USD bei Kurs 6.041 USD (unter 0,1 % des Kurses); Gewinnwachstum nicht bestimmbar (Verluste am Anfang der Reihe), Wachstum aus dem Umsatz auf 2,9 % begrenzt; Faktoren: Gewinnentwicklung 25 % (Vorschlag 50 %), Prognosen 18 %, Branche 15 %, Cashflow 12,5 %, Abhängigkeiten 10 %, Marge 4 %, Kapitalrendite −5 %.
- **Samsung GDR:** 7 Geschäftsjahre, „Gewinn je Aktie oder Aktienzahl fehlt in mindestens einem Jahr“ → kein Vorschlag für Niveau, Wachstum und die Faktoren 1, 2, 3, 8, 9, 12; Handwert 45.000 KRW bei Kurs 3,85 Mio. KRW je GDR (rund 1,2 %). Kurs 2.900 USD am 19.11.2026 bei 1,0992 USD/EUR = rund 2.638 €, passt zum genannten Kurs von rund 2.670 €. Stammaktie 005930.KO im Screening: 1,7 %, Risikowert 42,3 %; SMSN.IL −0,4 %.
- **Synchrony:** Abschlüsse 2011–2025 vorhanden, kein Eintrag in `watchlist`, keine Zeile in `valuations`, keine Handwerte.

Kontext aus dem Regelwerk:

- Hürde am 19.11.2026: 3,4 % — [STRATEGIE.md 8.2](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Position im globalen Profil: neue Titel brauchen `6,5 % · (1 − Risikowert) ≥ 2 %`, also Risikowert bis etwa 69 % — [STRATEGIE.md 7.2, 7.3](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Sandisk und Charter sind im Regeldokument als bekannte Konfliktfälle mit dem Autor benannt (11.5, 11.8, 11.12) — [STRATEGIE.md 11](docs/strategien/rueckflussrendite/STRATEGIE.md).

### Inferences

- **Trefferquote:** Von 14 Titeln des Wikifolios würde die Strategie im heutigen Stand höchstens 4 von sich aus kaufen (Halyk, 3i, Kaspi; FinVolution nur im fokussierten Profil: `15 % · (1 − 0,694) = 4,6 %` ≥ 3 %, im globalen `6,5 % · 0,306 = 1,99 %` < 2 %, also dort nicht neu kaufbar). Inter & Co. (`6,5 % · 0,284 = 1,85 %`) ist im globalen Profil nicht neu kaufbar und im fokussierten zu weit hinten (Rang 82). Charter liegt mit 4,1 % nur knapp über der Hürde.
- **Was die Strategie strukturell nie auswählen kann, solange Regeln und Urteile so bleiben:**
  - _SanDisk:_ praktisch kein Rückfluss (keine Dividende, Rückkäufe unter 0,1 % des Kurses); die Formel kennt keinen Wert aus künftigem Gewinn (offene Frage 11.12). Ein Titel, der über Gewinnwachstum und Kursvervielfachung trägt, ist für die Methode unsichtbar. Das ist mit 15 % Gewicht im Depot die größte Einzelabweichung.
  - _Samsung, Naspers:_ niedrige laufende Ausschüttung (rund 1 % bzw. gedeckelt auf 0), dazu Datenlücken (Samsung-GDR) bzw. Holdingstruktur mit negativem freiem Cashflow (Naspers). Ohne Handwert keine Rendite.
  - _Charter:_ Rückkäufe von 38 USD je Aktie werden durch den Tilgungsabzug auf 4 USD gedeckelt; nur ein großzügiger Handwert könnte den Titel heben. Die Regel wurde bewusst behalten, obwohl sie dem Autor widerspricht.
  - _Thungela, Geely, mutares, Qfin:_ Addition der Risikoabzüge über 75 %. Bei Thungela (168 %) und mutares (111 %) ist der Abstand so groß, dass kein Urteil in üblicher Bandbreite sie rettet; Qfin (88,6 %) und SanDisk (79,5 %) liegen nahe genug, dass eine mildere Beurteilung sie zulässig machte, sie blieben aber wegen der niedrigen Rendite hinten.
  - _Synchrony:_ nichts Strukturelles; mit Ersatzabzug 6,9 % Rendite, Rang 719 im Screening, also schlicht nicht attraktiv genug (5-Jahres-Mittel der Netto-Rückkäufe, Deckel = Gewinnniveau).
- **Rolle des Urteils:** Bei 11 der 13 bewerteten Titel wurde das Rückflussniveau von Hand gesetzt, alle Urteilsfaktoren stammen aus einer maschinellen „Opus-Einschätzung“ (23./25.11.2026). Rang und Ausschluss dieser Titel sind also kein reines Regelergebnis, sondern hängen an einer einmaligen KI-Beurteilung; z. B. hebt der Handwert Kaspi von 154,9 auf 4.200 KZT (Faktor 27), senkt Qfin von 12,69 auf 3,0 und setzt bei FinVolution, Qfin, mutares, Thungela, Charter das Wachstum auf 0.
- **Datenqualität bei Hinterlegungsscheinen:** Halyk (Stückelungsfaktor 438,7, fehlerhafte Dividendenhistorie), Kaspi (Dividenden fehlen in den Daten), Samsung-GDR (Aktienzahl/Gewinn fehlen), Geely (Währungs-Mismatch), Naspers (EBIT über Umsatz) zeigen, dass gerade die Schwellenländer-ADR/GDR des Wikifolios bei EODHD schlecht abgebildet sind. Die Spitzenränge von Halyk (22,9 %) und der Nicht-Rang von Samsung sind entsprechend unsicher.
- Dass der mechanische Rückblick nur einen der 14 Titel je gekauft hat (FinVolution, einmal), bestätigt: Die +20,7 % p. a. des Rückblicks stammen aus ganz anderen Titeln als das Wikifolio.

### Gaps

- Die Begründungstexte der „Opus-Einschätzungen“ je Faktor wurden nicht gelesen (`judgements.proposals`, `manual_inputs.note` enthält nur das Datum); warum z. B. Qfin 20 % bei Prognosen bekam, ist hier nicht dokumentiert.
- Ob ein Titel im Sinne von Version 1.1 als „zweifelhaft“ gilt, wird nicht in `valuations` gespeichert, sondern beim Anzeigen gerechnet; für Halyk ist das trotz Handwert nicht abschließend geprüft.
- Aktuelle Kurse (Dezember 2026) fehlen lokal; alle Renditen beziehen sich auf Kurse vom 19.–23.11.2026. Gewichte der 14 Titel im Wikifolio „wffoyieldi“ selbst liegen im Repository nicht vor.
- Die Einheiten bei ADR mit fremder Berichtswährung (z. B. Qfin „Kurs 31,6“ in der Bewertung) wurden nicht gegen Geschäftsberichte geprüft.

## 7. Welche strukturellen Unterschiede zwischen eigenem Zielportfolio und „wffoyieldi“ sind sichtbar?

### Takeaway

Das eigene, beurteilte Zielportfolio ist breiter (20–22 Titel im globalen Profil), stärker in Europa und Nordamerika, lastig in
Banken und Hausbauern und meidet genau die Positionen, die das Wikifolio prägen: ausschüttungslose oder ausschüttungsarme
Technologie- und Zykliker-Wetten (SanDisk, Samsung, Geely), hoch verschuldete Rückkäufer (Charter) und alles mit addiertem
Risikowert über 75 % (chinesische Fintechs, mutares, Thungela, Naspers).

### Cited Findings

- Zielportfolio „Wikifolio Test“ (2026-11-25, 22 Titel inkl. zwei Neukäufe, eigene Summen aus den Zielgewichten): Europa rund 42 % (NLB, Shurgard, Murapol, Allwyn, Betsson, Navigator, EVS, Dekuple, 3i, BriQ), Nordamerika rund 38 % (Toll Brothers, Adobe, SLM, UFP, UHS, KB Home, Boise Cascade, Western Union), Asien rund 11 % (Halyk, Kaspi), Südamerika 5 % (Gruma), Afrika 3 % (Kumba) — [data/investing.sqlite, portfolio_snapshots.details (id 3)](data/investing.sqlite).
- Die 14 Wikifolio-Titel nach Sitzland in `stocks`: KZ 2 (Halyk, Kaspi), CN/HK 3 (Qfin, FinVolution, Geely), KR 1 (Samsung), ZA 2 (Naspers, Thungela), BR 1 (Inter), US 3 (SanDisk, Synchrony, Charter), GB 1 (3i), DE 1 (mutares). Nach Sektor: 7 Finanzwerte im Sinne der Strategie (Halyk, Qfin, Inter, 3i, Synchrony, mutares, FinVolution; Kaspi ist nach GICS „Financials“, wird aber als „Technology“ geführt), 3 Technology (Kaspi, SanDisk, Samsung), 2 Consumer Cyclical (Naspers, Geely), 1 Telekommunikation (Charter), 1 Energy (Thungela) — [data/investing.sqlite, stocks](data/investing.sqlite).
- Watchlist (184 Titel) nach Sektor: Financial Services 69 (+ Banken 1, Beteiligungen 1), Consumer Cyclical 33, Energy 17, Basic Materials 14, Technology 12, Industrials 9, Communication Services 8; nach Region: Nordamerika 56, Europa 54, Asien 49, Südamerika 13, Afrika 9, Ozeanien 3 — [data/investing.sqlite, watchlist/stocks](data/investing.sqlite).
- Unter den 45 renditestärksten vollständigen Watchlist-Bewertungen sind rund 30 Finanzwerte (Banken, Broker, Konsumentenkredit), dazu Hausbauer (Murapol, Toll Brothers, KB Home, NVR) — [data/investing.sqlite, valuations](data/investing.sqlite).
- Profilgrenzen des globalen Profils: höchstens 20 % je Branche, 40 % je Region, höchstens 2 neue Titel je Branche und Region, Positionen bis 6,5 % · (1 − Risikowert); der Autor hält dagegen laut Folien Charter mit 15,8 % im fokussierten und Comcast 8,7 %, Charter 8,3 %, Universal Health 7,8 % im globalen Depot und „füllt nur die oberen Positionen auf“ — [STRATEGIE.md 7.3, 11.4](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Laut Webinar bewertet der Autor Sandisk „am erwarteten Gewinn der nächsten zwei Jahre mit Abschlag“ und setzt bei Unternehmen ohne Ausschüttung später eine Ausschüttungsquote an — [STRATEGIE.md 11.12](docs/strategien/rueckflussrendite/STRATEGIE.md).
- Der Autor misst sich am MSCI ACWI IMI — [STRATEGIE.md 8.1](docs/strategien/rueckflussrendite/STRATEGIE.md).

### Inferences

- **Ausschüttungsart:** Das eigene Portfolio verlangt belegten, aus freiem Cashflow gedeckten Rückfluss im Fünfjahresmittel. Das Wikifolio trägt nach den 14 Titeln drei Arten von Positionen, die diese Rechnung nicht abbildet: (1) laufende große Rückkaufprogramme, schuldenfinanziert oder aktuell hochgefahren (Charter, Qfin, Synchrony), die der Autor vom heutigen Stand ansetzt; (2) Gewinn-/Zykluswetten ohne nennenswerte Ausschüttung (SanDisk, Samsung, Geely, Naspers als Abschlag auf Tencent/Prosus); (3) Sondersituationen mit hoher, aber unsicherer Ausschüttung (mutares, Thungela).
- **Region/Risiko:** Etwa 9 von 14 Wikifolio-Titeln sitzen in Schwellenländern (Kasachstan, China, Korea, Südafrika, Brasilien); das eigene Raster startet solche Titel mit 22,5 % Abzug (Land + Währung, bei USD-Berichten 12,5 %) und lässt im beurteilten Zielportfolio nur die qualitativ hoch eingestuften zu (Halyk, Kaspi). Schwellenländer-Finanzwerte sind die einzige echte Schnittmenge (Halyk, Kaspi, FinVolution, dazu 3i).
- **Konzentration:** Der Autor nimmt wenige große, urteilsgetragene Positionen (SanDisk 15 % im nachgebildeten Depot, Charter 8–16 %); die eigene Strategie verteilt mechanisch und begrenzt riskante Titel auf 2–3 %. Ein Ausreißer wie SanDisk (lokal gespeicherter Kurs 6.041 USD; Commit `d3df5ee` nennt „Ausreißer von SanDisk“) kann die Outperformance des Wikifolios dominieren, ohne dass die eigene Methode ihn je hätte halten können.
- **Zykliker:** Die Strategie bestraft Zykliker doppelt (Faktor 1 und Zyklusregel, selbst als offene Frage 11.11 notiert); Thungela, Geely und SanDisk fallen genau darunter.
- **Mechanisch vs. beurteilt:** Das mechanische Portfolio (Rückblick/Arm „zahlen“) ist dem Wikifolio noch unähnlicher als das beurteilte: Kohle und Rohstoffe aus Indonesien, BDCs, Titel mit Datenfehlern. Wer „unsere Strategie“ mit dem Wikifolio vergleicht, muss angeben, welches der beiden gemeint ist.

### Gaps

- Gewichte, Kaufzeitpunkte und Performance des Wikifolios „wffoyieldi“ liegen im Repository nicht vor; die Aussagen zur Struktur des Wikifolios stützen sich nur auf die Liste der 14 Titel aus dem Auftrag und auf das lokal nachgebildete „Depot comdirect“.
- Ein Marktkapitalisierungs-Vergleich wurde nicht gerechnet (Marktwert ist in `stocks` nicht gespeichert).
- Ob die Outperformance des Wikifolios aus wenigen Titeln (SanDisk) stammt, ist hier nur eine Vermutung; eine Attributionsrechnung fehlt.
