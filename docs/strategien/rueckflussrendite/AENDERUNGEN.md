# Änderungsprotokoll der Strategie „Rückflussrendite“

Hier steht jede geprüfte Änderung an der Strategie (`docs/strategien/rueckflussrendite/STRATEGIE.md`), angenommen oder verworfen, die jüngste zuerst. Ein
Eintrag nennt Datum, Version, die betroffene Regel (Abschnitt der Strategie), was vorher und nachher galt, die Kennzahlen der
Prüfung und die Entscheidung. Kennzahlen stammen aus dem Rückblick (Strategie 8) im Vergleich mit der damals geltenden
Fassung; wo keine Prüfung stattfand, steht das so da.

Ablauf einer Änderung: Die Anregung wird als prüfbare Vermutung unter „Offene Fragen“ (Strategie 11) eingetragen, mit dem
Rückblick gegen die geltende Fassung geprüft und hier festgehalten. Wird sie angenommen, ändern sich Strategie, Rechenmodul
und Tests im selben Schritt, und die Version steigt.

Die Einträge vor Version 1.0 sind rückwirkend aus der Entwicklungsgeschichte zusammengestellt. Sie nennen nur Kennzahlen, die
damals festgehalten wurden; Abschnittsnummern beziehen sich auf Version 1.0.

## 31.12.2026 · Version 1.4 · angenommen · Drei Urteile statt sechs

- **Anlass:** Der Nutzer fragte, ob Einstufungen und Risikoabschläge überhaupt etwas bringen und ob Faktoren wegfallen können. Eine
  Simulation (Strategie 11.17) fand keinen Beleg für einen Nutzen der Urteile. Drei der sechs fragten dasselbe, nämlich wie sicher
  die künftigen Gewinne sind, und zählten einen Befund leicht mehrfach.
- **Regel:** Strategie 6.1 (Raster), 6.3 (Stufen), 6.4 (Verweis auf die Krise), 7.4 (Ausnahme bei unvollständiger Bewertung), 11.17.
- **Vorher:** 15 Faktoren, 6 davon Urteil; Bonus bis 20 % für Wettbewerbsvorteile und 10 % für das Management. **Nachher:** 12 Faktoren,
  3 davon Urteil. Branche unverändert. Prognosen, Abhängigkeiten und aktuelle Situation gehen in „Sicherheit der künftigen Gewinne“
  auf (0, 10, 20, 35, 60 %). Management kennt nur noch 0, 20 % (Warnung) und 100 % (Ausschluss). Wettbewerbsvorteile entfallen.
  Kein Urteil gibt mehr einen Bonus; ein Titel ab 75 % aus gesetzten Faktoren ist deshalb auch ohne vollständige Bewertung
  ausgeschlossen. Ausfallwahrscheinlichkeit, Ausschluss bei 75 % und Basislimits bleiben.
- **Umrechnung:** Bestehende Werte bekommen die Summe der drei alten Faktoren, höchstens 60 %; ein Bonus fürs Management wird 0. Die
  alten Werte stehen im Verlauf. Gespeicherte Vorschläge des Einstufers verfallen, seine Recherchen bleiben gültig.
- **Eichung der Risikowerte (271 bewertete Titel, Kopie der Datenbank):** Risikowert im Mittel 60,8 → 61,1 %, im Median 58,0 → 58,0 %;
  je Titel zwischen −15 und +20 Punkten, bei 28 um mehr als 10. Ab 75 % lagen 86, jetzt 82: Neu ausgeschlossen sind BBAS3.SA,
  MAERSK-A.CO und PGAS.JK, wieder darunter 6483.KLSE, CAPMAN.HE, MEDC.JK, NAVIERA.SN, PCR.WAR, PFLT.US und VIN.WAR.
- **Zielportfolio aus diesen Titeln, ohne Bestand:** Fokussiert stimmen 83 % des Gewichts überein (9 → 10 Titel; 3i fällt heraus, Murapol
  und Dekpol kommen hinzu), global 89 % (24 → 26; Equatorial Pará heraus, Dekuple, Indofood und Stalexport hinzu). Kleiner
  werden vor allem Titel, die bisher von einem Bonus lebten (Kaspi 24 → 44 % Risikowert, 3i 6 → 26 %).
- **Probe der Stufen:** Gemini (`gemini-3.8-flash`) stufte acht Titel mit gespeicherter Recherche neu ein, ohne zu speichern. Faktor 11 lag im
  Mittel bei 21 %, die drei alten Faktoren in Geminis früherer Einstufung zusammen bei 24 %. Am weitesten auseinander: Kumba 11
  statt 26 %, weil Rohstoff und Zyklus nun einmal zählen statt zweimal. Der Maßstab „Qualitätswerte etwa 0 %, BASF 22 %“ ist mit
  den neuen Stufen nicht nachgemessen; für diese Titel liegt keine Recherche vor.
- **Kennzahlen:** schneller Rückblick vom 31.12.2026, 2016-10 bis 2026-12, ohne Zufallsgegenprobe und Index, gegen Version 1.3:
  unverändert, weil der Rückblick ohne Urteile rechnet. Fokussiert +16,0 % im Jahr, Median der Fenster +60 %, besser in 0 % der
  Fenster (Median der Differenz 0,0), Güte 0,72, im schwachen Viertel 0,65, Umschlag 65 %, größter Rückgang −30 %. Global +12,8 %
  im Jahr, Median der Fenster +39 %, besser in 0 % der Fenster, Güte 0,65, im schwachen Viertel 0,26, Umschlag 50 %, größter
  Rückgang −31 %. Der Abdruck 1.4 weicht auch bei den Beispielaktien ab: Sie bekommen ihre Urteile nach der
  Nummer der Stufe, und die steht jetzt für andere Abzüge.
- **Grenzen:** Ob drei Urteile besser wählen als sechs, ist nicht gemessen und mit dem Rückblick nicht messbar. Die Änderung spart
  Aufwand und vermeidet Doppelzählung, sie verspricht keine höhere Rendite.
- **Entscheidung:** angenommen, auf Wunsch des Nutzers.

## 31.12.2026 · Version 1.3 (unverändert) · verworfen · Vier Zahlenfaktoren statt neun

- **Anlass:** Der Autor nennt in Interviews nur noch eine Handvoll Kriterien. Vermutung: Vier der neun Zahlenfaktoren (Gewinnentwicklung,
  Finanzierung, Größe, Land) genügen, hochgerechnet mit 1,483 auf denselben mittleren Risikowert.
- **Regel:** Strategie 6.1, 6.2.
- **Prüfung:** Simulation Oktober 2016 bis Dezember 2026, nach Kosten, mit eingestellten Titeln, Mittel aus drei Startmonaten. Die Kriterien
  standen vor dem Lauf fest; bestehen musste die Änderung in beiden Profilen.

| Kennzahl            | fokussiert, neun | fokussiert, vier | global, neun | global, vier |
| ------------------- | ---------------- | ---------------- | ------------ | ------------ |
| Rendite im Jahr     | 15,3 %           | 14,6 %           | 14,1 %       | 15,0 %       |
| Güte                | 0,669            | 0,697            | 0,706        | 0,780        |
| Güte, Fenstermedian | 0,706            | 0,699            | 0,696        | 0,722        |
| größter Rückgang    | −28,6 %          | −23,0 %          | −32,2 %      | −31,4 %      |
| Umschlag            | 65,4 %           | 62,6 %           | 50,9 %       | 49,9 %       |
| Startmonate besser  | –                | 1 von 3          | –            | 3 von 3      |

- **Ergebnis:** Global bestanden, fokussiert nicht. Mit der Existenzdauer als fünftem Faktor wären alle Kriterien erfüllt; das war aber nur
  ein Nebenlauf, und im Nachhinein die passende Auswahl zu nehmen, wäre keine Prüfung.
- **Entscheidung:** verworfen; die neun Zahlenfaktoren bleiben.

## 31.12.2026 · Version 1.3 (unverändert) · angenommen · Gemini vergleicht mit dem Geschäftsbericht

- **Anlass:** Wer nicht bei der SEC meldet, musste von Hand mit dem Geschäftsbericht verglichen werden. Der Nutzer möchte das nicht.
- **Regel:** Strategie 7.1 (zweite Quelle). Umsetzung und Grenzen: Spezifikation 4.3.
- **Vorher:** Den Geschäftsbericht verglich ein Mensch. **Nachher:** Gemini sucht die Zahlen heraus, ohne unsere zu kennen, die Anwendung
  vergleicht; von Hand geht es weiterhin.
- **Prüfung:** 16 Titel am 31.12.2026. Bestätigt: Adobe, KB Home, Westlake Partners, EVS, 3i, Betsson, Kumba, Briq, Navigator, JD.com,
  OPAP (heute Allwyn; der Widerspruch zur Notiz seit der Fusion bleibt) und Halyk mit 40 Aktien je Schein. Widersprüchlich, zu Recht:
  X Financial (Aktienzahl 6,9 statt 39,1 Mio.) und SLM (Dividende 3,38 statt 0,52 USD). Offen: Murapol, dessen Geschäftsjahr im Dezember endet,
  beim Anbieter im September. TBC lief ins Zeitlimit. Im ersten Durchgang hielt Gemini die JD-Aktie aus Hongkong für den
  amerikanischen Schein; seither entscheidet laut Anfrage die ISIN, und eine unklare Einheit bleibt offen.
- **Kennzahlen:** keine; der Rückblick kennt den Datenstand nicht, der Abdruck 1.3 gilt weiter.
- **Grenzen:** Gemini kann sich verlesen. Dass alle drei Zahlen dabei zufällig zu unseren passen, ist unwahrscheinlich; ein falscher
  Widerspruch sperrt nur den Kauf und lässt sich von Hand aufheben.
- **Entscheidung:** angenommen, auf Wunsch des Nutzers.

## 30.12.2026 · Version 1.3 (unverändert) · angenommen · Kein Kauf ohne bestätigte Daten

- **Anlass:** Bei Halyk, X Financial und Sandisk fielen Datenfehler erst beim Nachrechnen auf. Eine Durchsicht des Datenbestands
  (30.12.2026) fand: Bei 1.398 von 19.299 Titeln (7 %) passt die Aktienzahl im Abschluss nicht zur Notiz. Die meisten blendete der
  Datenvorrat schon aus, 62 nicht (Halyk in London, OPAP nach der Fusion mit Allwyn, Pinnacle nach der Übernahme von Synovus). Ein
  Rückflussniveau von Hand schaltete drei von fünf Gegenproben ab, und alle gehaltenen Titel tragen eins. Der Split von Sandisk
  (8:1 am 20.11.2026, Geschäftsjahr bis Juni) galt als bereinigt, weil er im Kalenderjahr des letzten Abschlusses liegt. Die
  Rechnung selbst stimmte: Eine unabhängig geschriebene Fassung der Renditeformel ergab bei 1.574 Titeln dieselben Werte.
- **Regel:** Strategie 7.1 (bestätigte Daten), 7.5 (Gewinn der letzten vier Quartale), 10.1 (`pruefung.quartalsgewinn`), 10.3
  (`plausibilitaet.stueckzahl`); Dividendenrendite 2.2. Umsetzung: Spezifikation 4.3.
- **Vorher:** Gekauft wurde jeder Kandidat ohne zweifelhafte Zahlen. **Nachher:** Gekauft und aufgestockt wird nur, was der Vergleich
  mit der SEC oder mit dem Geschäftsbericht bestätigt hat und wem keine Gegenprobe widerspricht. Ein Split nach dem Ende des letzten
  Geschäftsjahrs gilt erst als bereinigt, wenn ein Quartal danach es belegt. Der Datenvorrat blendet Titel aus, deren Aktienzahl
  nicht zur Notiz passt. Eine Bewertung ist zu prüfen, wenn der Gewinn der letzten vier Quartale um mehr als 20 % abweicht.
- **Kennzahlen:** keine; der Rückblick und das Vorwärtsprotokoll kennen weder die Bestätigung noch die neuen Gegenproben
  (`manual: false`, 11.20) und rechnen unverändert. Der Abdruck 1.3 gilt weiter, die Version bleibt deshalb.
- **Verworfen:** Die Aktienzahl der Notiz aus Umsatz und Umsatz je Aktie. Bei ausländischen Titeln in den USA mischt der Anbieter dort
  Währungen; ASML, SAP, TSMC und HSBC hätten als falsch gegolten. Börsenwert durch Kurs liegt bei ihnen zwischen 0,93 und 1,00.
- **Zur Schwelle von 20 %:** Am 30.12.2026 wichen 15 von 39 gehaltenen oder beobachteten Titeln nach beiden Rechenwegen ab, von
  X Financial (−60 %) bis Sandisk (+70 %); bei 12 weiteren widersprachen sich die Wege, meist Halbjahresmelder.
- **Grenzen:** Bei der SEC melden nur US-Unternehmen und einige ausländische; die übrigen muss jemand einmal vergleichen. Ein
  Fehler, den beide Quellen teilen, bleibt unentdeckt.
- **Entscheidung:** angenommen, auf Wunsch des Nutzers.

## 30.12.2026 · Version 1.3 · angenommen · Feste Stufen für die drei Urteile eines Finanzwerts

- **Anlass:** Der Lauf „Kandidaten vorbereiten“ (Spezifikation 6.7) überging Finanzwerte, weil Finanzierung, Kapitalrendite und
  Marge dort nur von Hand gesetzt werden konnten; unter den vordersten Titeln des Datenvorrats sind sie ein großer Teil. Die
  gesetzten Werte stammten ohnehin meist aus einer Einschätzung mit Opus (228 von 287 Werten am 25.11.2026), ohne festen
  Maßstab. Vermutung aus 11.15: ein bankspezifischer Vorschlag für die Faktoren 2, 8 und 9.
- **Regel:** Strategie 6.4 (drei Tabellen), 11.15.
- **Vorher:** Die drei Faktoren waren bei Finanzwerten ein Urteil ohne Stufen; der Einstufer schlug sie nicht vor. **Nachher:**
  Feste Stufen je Art des Finanzwerts (Bank: Kernkapital über der Anforderung, Eigenkapitalrendite, Aufwand-Ertrag-Quote;
  Versicherer: Solvenzquote, Schaden-Kosten-Quote; Wertpapierhaus wie Bank; übrige: Schulden zum Eigenkapital, Vorsteuermarge).
  Der Einstufer schlägt sie bei Finanzwerten mit vor, die Recherche sammelt die Kennzahlen dazu, der Kandidatenlauf speichert
  sie wie die anderen Urteile. Ersatzabzug, Rückflussdeckel und Rechnung bleiben, wie sie sind.
- **Kennzahlen:** schneller Rückblick vom 30.12.2026, 2016-10 bis 2026-11, ohne Zufallsgegenprobe und Index, gegen Version 1.2:
  unverändert, weil der Rückblick ohne Urteile rechnet. Fokussiert +22,2 % im Jahr, Median der Fenster +67 %, besser in 0 % der
  Fenster (Median der Differenz 0,0), Güte 0,87, im schwachen Viertel 0,63, Umschlag 66 %, größter Rückgang −34 %. Global
  +16,7 % im Jahr, Median der Fenster +58 %, besser in 0 % der Fenster, Güte 0,74, im schwachen Viertel 0,46, Umschlag 52 %,
  größter Rückgang −40 %. Der Abdruck 1.3 gleicht dem von 1.2 bis auf die Version.
- **Prüfung der Stufen:** Gemini (`gemini-3.8-flash`, mit Recherche) stufte auf einer Kopie der Datenbank 71 Finanzwerte ein,
  die Opus-Werte trugen (ein Titel blieb im Lauf hängen). Mittel Faktor 2: Opus 4,6 %, Gemini 3,5 %; Faktor 8: 0,1 % und −0,3 %;
  Faktor 9: −1,0 % und −1,2 %. Innerhalb von 2,5 Punkten lagen 61 %, 69 % und 56 % der Titel; die Summe der drei wich bei 7
  Titeln um mehr als 10 Punkte ab. Aus den Abweichungen kamen vier Schärfungen, danach an den betroffenen Titeln nachgeprüft:
  Wertpapierhäuser nach der aufsichtlichen Kapitalquote statt nach der Bilanzverschuldung (Korea Investment 13 % → 5,5 %),
  Marge auf den Umsatz nach Zinsaufwand, kein Bonus für eine Eigenkapitalrendite aus sehr kleinem Eigenkapital (Western Union
  −4,5 % → 0,5 %), Faktor 9 ohne Abzug bei Beteiligungsgesellschaften mit Bewertungsgewinnen (3i −5 % → 0,5 %). Stehen
  gelassen: Gemini misst das Kernkapital am Abstand zur Anforderung des Landes (Hua Xia 5 % statt 15 %), sieht
  Kreditgesellschaften mit dem 1,3- bis 1,5-Fachen an Schulden als ausreichend (PennantPark 5,5 % statt 15 %) und zählt
  einmalige Integrationskosten voll (UBS 13,5 % statt 2,5 %).
- **Grenzen (Strategie 8.3):** ein Kursverlauf, heutige Stammdaten, lokaler Datenstand ohne eingestellte Titel; die Stufen
  selbst prüft der Rückblick nicht. Ein Verbrauch von etwa 0,18 $ je Titel mit Recherche.
- **Entscheidung:** angenommen. Die Bestätigung von Hand entfällt auch für diese drei Faktoren, weil ein Mensch dieselben
  Kennzahlen abläse; das Vorwärtsprotokoll zeigt, ob Finanzwerte im Ziel schlechter laufen als die übrigen.

## 30.12.2026 · Version 1.2 · angenommen · Korrekturen aus dem Review der Umsetzung

- **Anlass:** Review der Strategien (30.12.2026), an den Funktionen der Anwendung nachgerechnet. (1) Ein Split 5:4 bei
  unveränderter Aktienzahl galt als „nicht bereinigt“, der Titel war bis zu zehn Jahre kein Kandidat. (2) Die Gewinnreihe
  10, 10, 10, 10, 10, 2, 2, 2, 2, 2,5 ergab ein Gewinnniveau von −2,06. (3) Bei einem Abschluss im März und einer Bewertung im
  Juni zählte die halbe Jahresdividende als ganzes Jahr und damit als Kürzung. (4) Bilanzsumme gleich Zahlungsmittel ergab bei
  Faktor 8 den vollen Bonus oder einen Abbruch der Rechnung. (5) Bekam ein gehaltener Titel nur noch den freien Rest, blieb er
  ganz stehen: Mit fünf Titeln zu 15 %, einem zu 15 % und einem zu 10 % schlug das Ziel einen Kauf über 15 % und einen Verkauf
  über 10 % vor, es fehlten 5 % des Depots.
- **Regel:** Strategie 3.3 (Untergrenze 0), 3.4 (laufendes Kalenderjahr, Kennzeichen, Währung), 6.2 (Faktor 8), 7.2 (Schritt 3),
  7.3 (Zeile „Feste Zahl der Titel“), 7.4 (Teilverkauf; Ausschluss bei unvollständiger Bewertung auch in Rangliste und
  Watchlist), 10.3 (`plausibilitaet.dividende` mit Sonderdividenden), 11.28.
- **Vorher:** siehe Anlass; dazu sah die Rangliste einen unvollständig bewerteten Titel ab 75 % aus den gesetzten Faktoren als
  ausgeschlossen an, das Portfolio erst nach Abzug der möglichen Boni der Urteile. **Nachher:** Ein Split gilt nur als
  unbereinigt, wenn der Sprung der Aktienzahl näher an seinem Verhältnis liegt als an „unverändert“; das Gewinnniveau ist
  mindestens 0; für das laufende Kalenderjahr zählen die Zahlungen der letzten zwölf Monate; ohne eingesetztes Kapital gibt es
  für Faktor 8 keinen Vorschlag; der Teil über dem Zielgewicht wird verkauft; Rangliste, Watchlist und Portfolio schließen
  gleich aus.
- **Kennzahlen:** schneller Rückblick vom 30.12.2026 auf dem lokalen Datenstand, 2016-10 bis 2026-11, nach Kosten, ohne
  Zufallsgegenprobe und Index, mit den ergänzten Wechselkursen (Eintrag darunter). Fokussiert, Version 1.1: +23,1 % im Jahr,
  Median der Fenster +67 %, Güte 0,89, im schwachen Viertel 0,56, Umschlag 67 %, größter Rückgang −34 %. Version 1.2: +22,2 %
  im Jahr, Median der Fenster +67 %, besser in 48 % der Fenster (Median der Differenz 0,0 Punkte), Güte 0,87, im schwachen
  Viertel 0,63, Umschlag 66 %, größter Rückgang −34 %. Global: +16,7 % im Jahr vorher und nachher, Median der Fenster +58 statt
  +60 %, besser in 52 % der Fenster, Güte 0,74, im schwachen Viertel 0,46 statt 0,50, Umschlag 52 %, größter Rückgang −40 %.
  Getrennt gerechnet verschiebt nur die Prüfung auf den Split etwas (5 536 statt 5 453 Titel sind mindestens einmal Kandidat);
  ohne sie sind im fokussierten Profil alle Fenster gleich. Der Teilverkauf ändert den Rückblick nicht, er setzt jede Position seit jeher auf ihr Ziel.
- **Grenzen:** wie Strategie 8.3. Die 83 zusätzlichen Titel waren zu Unrecht ausgeschlossen; ob sie das Ergebnis tragen oder
  drücken, zeigt ein Lauf nicht (0,9 Punkte im Jahr weniger, im schwachen Viertel besser).
- **Entscheidung:** angenommen als Korrektur, nicht wegen eines Vorsprungs. Die Anwendung handelt beim Teilverkauf damit so,
  wie der Rückblick rechnet.

## 30.12.2026 · verworfen · Geliehener Rückfluss

- **Anlass:** Vergleich mit dem wikifolio des Autors (Bericht vom 29.12.2026). Statt ihm ähnlicher zu werden, sollte eine Regel
  die Schwäche treffen, die der Rückblick mit eingestellten Titeln selbst zeigt: schuldenfinanzierte Ausschüttungen bei
  schrumpfendem Geschäft.
- **Regel:** Strategie 3.6 (Rückflussdeckel), 11.27.
- **Vorher:** `D = max(0, C − V − T)`. **Versuch:** Übersteigen Dividenden plus Rückkäufe abzüglich Ausgabe neuer Aktien der
  letzten fünf Jahre den freien Cashflow derselben Jahre, sind die Nettoschulden höher und der Umsatz niedriger als vor fünf
  Jahren, wird `D` halbiert (Variante A) oder auf 0 gesetzt (Variante B). Nicht bei Finanz- und Immobilienwerten.
- **Kennzahlen:** schneller Rückblick vom 30.12.2026 auf einer Kopie der Datenbank im LXC (23 904 Titel, 4 015 eingestellt),
  2016-10 bis 2026-12, nach Kosten, ohne Zufallsgegenprobe und Index, gegen den Stand mit den ergänzten Wechselkursen
  (Eintrag darunter). Fokussiert, Stand: +15,8 % im Jahr, Median der Fenster +55 %, Güte 0,70, im schwachen Viertel 0,53,
  Umschlag 66 %, größter Rückgang −30 %. Variante A: +13,4 % im Jahr, Median der Fenster +50 %, besser in 3 % der Fenster,
  Güte 0,59, im schwachen Viertel 0,45, Umschlag 64 %, größter Rückgang −32 %. Variante B: +13,4 % im Jahr, Median +50 %,
  besser in 7 %, Güte 0,59, im schwachen Viertel 0,45, Umschlag 64 %, größter Rückgang −32 %. Global, Variante B gegen den
  Stand: +13,2 statt +14,4 % im Jahr, besser in 21 % der Fenster, Güte im schwachen Viertel 0,28 statt 0,35, größter Rückgang
  −33 statt −31 %.
- **Entscheidung:** verworfen. Das Merkmal trifft die gemeinten Titel nicht: Bed Bath & Beyond bleibt in der Auswahl (Ausreißer
  2020-03 in beiden Läufen); heraus fallen CVR Partners, Betsson, Invesco, Colbun, Jupiter und Kitron, dafür rücken Buckle,
  GameStop und Jinke Property nach. Der Rückflussdeckel begrenzt Ausschüttungen über dem freien Cashflow schon; ein zweiter
  Abzug aus denselben Zahlen bringt keine neue Auskunft.

## 30.12.2026 · ohne Regeländerung · Wechselkurse im Rückblick für Währungen außerhalb der EZB-Reihe

- **Anlass:** Die Handelshistorie des wikifolios „FocusedYieldInvesting“: 12 % des Kaufgewichts seines Betreibers (Halyk, Kaspi,
  Lion Finance, TBC Bank) konnte der Rückblick nicht rechnen, weil die Wechselkursreihe der EZB weder Tenge noch Lari führt.
  Betroffen waren alle Titel mit Kurs oder Abschlüssen in einer solchen Währung, darunter 1 864 Notierungen in Taiwan-Dollar.
- **Regel:** keine; Strategie 8.1 (Auswahl), Spezifikation 8.1 (Punkte 2 und 4), `src/backtest/fx.ts`, `scripts/backtest.ts`.
- **Vorher:** Titel in Währungen ohne EZB-Kurs waren nie Kandidat. **Nachher:** Für diese Währungen lädt der Rückblick die
  Tagesreihe von Yahoo Finance (ein Tag, der um mehr als die Hälfte ausreißt und zurückspringt, fällt heraus); Reihen der EZB
  gehen vor. Die Anwendung und das Vorwärtsprotokoll rechnen wie bisher.
- **Kennzahlen:** schneller Rückblick vom 30.12.2026 auf einer Kopie der Datenbank im LXC (23 904 Titel, 4 015 eingestellt),
  fokussiert, 2016-10 bis 2026-12, nach Kosten, ohne Zufallsgegenprobe und Index. Vorher +12,7 % im Jahr, nachher +15,8 %;
  Median der Fenster +37 → +55 %, besser in 86 % der Fenster, Güte 0,53 → 0,70, im schwachen Viertel 0,27 → 0,53, Umschlag
  65 → 66 %, größter Rückgang unverändert −30 %; Kandidatentitel 8 082 → 8 719. Neu gekauft werden sieben Titel, darunter
  Halyk von Juli 2021 bis Januar 2025 mit bis zu 15,9 %, Grupo Cibest, International Games System, Colbun und A.F.P.
  Provida. Wie viel des Vorsprungs allein an Halyk hängt, ist nicht getrennt gerechnet.
- **Entscheidung:** übernommen als Korrektur der Datenbasis. Die Kennzahlen in Strategie 8.2 stammen aus Läufen ohne diese
  Währungen und sind nicht neu gerechnet.

## 29.12.2026 · Version 1.1 · angenommen · Zweifelhafte Zahlen und stehende Positionen im Zielportfolio

- **Anlass:** Review der ganzen Anwendung. Ein Titel, dessen Zahlen nicht zum Kurs passen, wurde markiert, aber mit seiner
  überhöhten Rendite zum Kauf vorgeschlagen. Und gehaltene Titel ohne vollständige Bewertung blieben stehen, ohne dass ihr
  Anteil vom Ziel abging: Mit 60 000 € bar und zwei solchen Titeln schlug das Ziel Käufe über 100 000 € vor.
- **Regel:** Strategie 7.1 (neue Bedingung), 7.2 (Schritt 4), 7.4 („Stehen bleiben“), 11.26; Spezifikation 2, 4.1 und 6.
- **Vorher:** Zweifelhafte Zahlen waren nur ein Hinweis; der freie Rest zog nur sonstige Anlagen ab. **Nachher:** Ein
  zweifelhafter Titel ist kein Kandidat; ein gehaltener bleibt stehen („Zahlen prüfen“), außer sein Risikowert erreicht den
  Ausschluss. Stehende Titel belegen ihren Anteil vorab. Ein Rückflussniveau von Hand hebt die meisten Zweifel wie bisher auf.
- **Kennzahlen:** schneller Rückblick vom 29.12.2026 auf dem lokalen Datenstand, fokussiert, 2016-10 bis 2026-11, nach Kosten,
  ohne Zufallsgegenprobe und Index. Vorher und nachher gleich: +20,7 % im Jahr, Median der Fenster +67 %, besser in 0 % der
  Fenster (alle gleich), Güte 0,77, im schwachen Viertel 0,35, Umschlag 68 %, größter Rückgang −34 %. Das zeigt nur, dass sich
  sonst nichts verschoben hat: Rückblick und Vorwärtsprotokoll überspringen zweifelhafte Titel seit jeher und kennen keine
  unvollständigen Bewertungen.
- **Entscheidung:** angenommen als Schutz vor Datenfehlern, nicht wegen eines Vorsprungs. Die Anwendung handelt damit so, wie der
  Rückblick rechnet.

## 21.12.2026 · ohne Wirkung · Anlagen außerhalb der Strategie im Zielportfolio

- **Anlass:** Review der Portfolios: Beim Depot aus der comdirect mit 15 % Fonds und ETF schlug das Ziel Käufe über 55 916 €
  und Verkäufe über 35 346 € vor, bei 0 € Bargeld. Das Verfahren verteilte 100 % auf Aktien und zog sonstige Anlagen erst
  danach vom Bargeld im Ziel ab.
- **Regel:** Strategie 7.2 (Schritt 4); Dividendenrendite 2.2; Spezifikation 6, Portfolio.
- **Vorher:** Der freie Rest begann bei 100 %. **Nachher:** Er beginnt bei dem Anteil, den Anlagen außerhalb der Strategie
  nicht belegen. Ein gehaltener Titel ohne Kurs gilt als gehalten (Tauschaufschlag, Höchstzahl) und bekommt keinen
  Vorschlag.
- **Kennzahlen:** kein Rückblick: Rückblick, Vorwärtsprotokoll und Abdruck kennen keine sonstigen Anlagen, ihre Rechnung
  bleibt gleich (Abdruck unverändert). Szenario „Fonds und Anleihen belegen 40 % des Portfolios“.
- **Entscheidung:** angenommen, ohne neue Version.

## 20.12.2026 · ohne Wirkung · Titel, die nur einen Bruchteil der Aktie verbriefen

- **Anlass:** Hinweis eines Lesers zu Lindt & Sprüngli: Der Partizipationsschein (LISP) stand im Datenvorrat mit 30 %
  innerer Rendite, die Namenaktie (LISN) mit 5 %. Der Anbieter liefert für beide denselben Abschluss; dessen Aktienzahl zählt
  den Partizipationsschein als Zehntel der Namenaktie, der Kurs des Scheins ist ein Zehntel. Rückfluss (27 % des Kurses) und
  Kurs-Gewinn-Verhältnis (2,8) lagen knapp in den Grenzen von 10.3.
- **Regel:** Strategie 10.3, neuer Wert `plausibilitaet.dividende` (3-fach); Spezifikation 4.1.
- **Vorher:** Eine Dividendenhistorie in anderer Stückelung als die Abschlüsse ergab nur einen Hinweis. **Nachher:** Weist der
  letzte Abschluss mindestens das Dreifache der gezahlten Dividende aus (Jahr des Abschlusses oder davor, das höhere), gelten
  die Zahlen als zweifelhaft; ein Rückflussniveau von Hand hebt das auf.
- **Kennzahlen:** kein Rückblick: Die Prüfung gilt wie die zum Sprung der Aktienzahl nur in der Anwendung und ändert weder
  Rückblick noch Zielportfolio. Auf einer Kopie der Datenbank im LXC (19 889 Titel) trifft sie 290 Titel, 33 davon mit
  mindestens 8 % Rendite: LISP, die Partizipationsscheine und Zertifikate von Thurgauer und Basellandschaftlicher
  Kantonalbank, kanadische und US-Vorzugspapiere und Anleihen mit den Zahlen der Stammaktie, Ninebot (Hinterlegungsschein
  1:10), Kazakhtelecom; dagegen Halyk mit fehlerhafter Historie. Das Verhältnis über zehn Jahre, das die Rechnung schon
  bildet, taugt nicht: Es weicht bei über 1 000 Titeln ab, auch bei LISN (Faktor 2).
- **Entscheidung:** angenommen als Warnung der Anwendung (Datenvorrat blendet aus, Watchlist und Aktienseite nennen den
  Grund); als Ausschluss im Rückblick ungeprüft.

## 20.12.2026 · verworfen · Konvexe oder flachere Ausfallwahrscheinlichkeit

- **Anlass:** offene Frage 11.1: Quelle R zeigt einen zu hohen Sockel und eine zu enge Spanne gegenüber Ausfallraten nach
  Bonitätsklasse; eine konvexe Zuordnung könnte besser ordnen.
- **Regel:** Strategie 6.5, offene Frage 11.1.
- **Vorher:** `p = 0,5 % + 5 % · Risikowert`. **Geprüft,** alles andere gleich: quadratisch `0,5 % + 19,2 % · Risikowert²`
  und exponentiell `0,5 % · e^(4,93 · Risikowert)`, beide durch Imperial Brands (26 % → 1,8 %); linear mit niedrigerem Sockel
  und steilerem Anstieg, ebenfalls durch Imperial Brands (0,1 % + 6,54 %, 0,2 % + 6,15 %, 0,3 % + 5,77 %); linear doppelt so
  steil (0,5 % + 10 %).
- **Kennzahlen:** Rückblick vom 20.12.2026 auf einer Kopie der Datenbank im LXC mit allen eingestellten Titeln (8.3),
  2016-10 bis 2026-12, nach Kosten, schnelle Fassung ohne Zufallsauswahl und Index. Fokussiert, Stand: +12,7 % im Jahr,
  Fenstermedian +37 %, Güte 0,53 (Fenster 0,59, schwaches Viertel 0,27), Umschlag 65 %, größter Rückgang −30 %, 9,4 Titel.
  Quadratisch: +14,1 %, Fenstermedian +36 %, besser in 55 % der Fenster, Güte 0,59 (Fenster 0,47, schwaches Viertel 0,28),
  Umschlag 61 %, Rückgang −28 %, 8,5 Titel. Exponentiell: +13,6 %, +35 %, besser in 55 %, Güte 0,56 (0,54, 0,18), 59 %, −28 %,
  8,4 Titel. Linear 0,2 % + 6,15 %: +13,9 %, +41 %, besser in 52 % (Median der Differenz +0,2 Punkte), Güte 0,60 (0,59, 0,30),
  63 %, −28 %, 9,3 Titel; die Nachbarn 0,1 % und 0,3 % besser in nur 45 % der Fenster, im schwachen Viertel 0,23 und 0,25.
  Doppelt steil: +13,1 %, +39 %, besser in 45 %, Güte 0,54 (0,59, 0,22). Global, Stand: +12,4 %, Fenstermedian +43 %, Güte 0,62
  (0,73, 0,22), Umschlag 49 %, Rückgang −30 %, 21,5 Titel. Quadratisch: +12,2 %, +33 %, besser in 34 % (−5,9 Punkte), Güte 0,60
  (0,63, 0,12), Rückgang −32 %. Linear 0,2 % + 6,15 %: +12,1 %, +42 %, besser in 41 %, Güte 0,60 (0,68, 0,22), Rückgang −31 %.
- **Entscheidung:** verworfen, die lineare Zuordnung bleibt. Alle Varianten gewinnen fast nur 2016 bis 2020 (fokussiert +8 bis
  +17 % statt +1 %) und verlieren 2020 bis 2023; das ist ein Zeitraum, kein Vorsprung (8.3). Die konvexen Zuordnungen sind im
  globalen Profil in zwei Dritteln der Fenster schlechter und halbieren dort die Güte im schwachen Viertel. Die flachere
  lineare liegt nur auf einem Wert knapp vorn, ihre Nachbarn und das globale Profil nicht. Der Rückblick rechnet den
  Risikowert nur aus Zahlenfaktoren (8.3); mit Urteilen kann die Form anders wirken.

## 20.12.2026 · Textänderung · Rechenbeispiele in die Szenarien

- **Anlass:** Zahlen in Beispielen des Dokuments prüfte kein Test; die Szenarien prüfen ihre.
- **Regel:** Strategie 4.6, 5.1, 6.5 und 7.2 verweisen auf Szenarien statt eigene Zahlen zu nennen; neu ist das Szenario
  „Mit 69 % reicht es im globalen Profil noch für 2 %“ (7.2). Die Rechnung bleibt, deshalb keine neue Version.

## 25.11.2026 · verworfen · Rückfluss vom heutigen Stand

- **Anlass:** Im Webinar setzt der Autor bei Imperial Brands die letzte Dividende und das laufende Rückkaufprogramm an
  (3,09 GBP je Aktie); der Vorschlag der Strategie lag bei 2,17 GBP.
- **Regel:** Strategie 3.4 und 3.5, offene Frage 11.25.
- **Vorher:** Netto-Rückkäufe als Mittel der letzten fünf Jahre; nach einer Kürzung höchstens die Hochrechnung aus dem
  Durchschnitt der Dividende. **Geprüft:** A) Netto-Rückkäufe des letzten Jahres; B) zusätzlich die letzte Dividende auch nach
  einer Kürzung. Der Rückflussdeckel blieb.
- **Kennzahlen:** Rückblick vom 25.11.2026 auf dem lokalen Datenstand ohne eingestellte Titel, Profil fokussiert, 2016-10 bis
  2026-11, nach Kosten, ohne Zufallsauswahl. Stand: +20,7 % im Jahr, Fenstermedian +67 %, Güte 0,77, im schwachen Viertel
  0,35, Umschlag 68 %, größter Rückgang −34 %. A: +15,6 % im Jahr, Fenstermedian +57 %, besser in 28 % der Fenster (Median der
  Differenz −21,3 Punkte), Güte 0,66, im schwachen Viertel 0,34, Umschlag 69 %, größter Rückgang −36 %. B: +14,4 % im Jahr,
  Fenstermedian +67 %, besser in 38 % der Fenster (Median der Differenz −23,7 Punkte), Güte 0,59, im schwachen Viertel 0,46,
  Umschlag 68 %, größter Rückgang −36 %. Beide in den ersten zwei von drei Zeiträumen deutlich schlechter.
- **Entscheidung:** verworfen. Schon ohne die eingestellten Titel, unter denen die schuldenfinanzierten Rückkäufer liegen
  (8.3), kostet das letzte Jahr als Maß rund 5 Punkte im Jahr: Ein einzelnes großes Programm hebt Titel nach oben, die es
  nicht wiederholen. Die Abweichung vom Autor bleibt; er kennt das laufende Programm, die Regel nur die Zahl des letzten
  Jahres. Für einzelne Titel bleibt das Rückflussniveau von Hand.

## 25.11.2026 · verworfen · Basislimits von 20 % und 10 %

- **Anlass:** Im Webinar nennt der Autor Höchstgewichte von etwa 10 %, 5 % und 2 bis 3 % im globalen Depot und das Doppelte
  im fokussierten; das entspricht Basislimits von 10 % und 20 %.
- **Regel:** Strategie 7.3, offene Frage 11.4.
- **Vorher:** Basislimit 15 % (fokussiert) und 6,5 % (global). **Geprüft:** 20 % und 10 %, alles andere gleich.
- **Kennzahlen:** Rückblick vom 25.11.2026 auf dem lokalen Datenstand ohne eingestellte Titel, 2016-10 bis 2026-11, nach
  Kosten, ohne Zufallsauswahl. Fokussiert, Stand: +20,7 % im Jahr, Fenstermedian +67 %, Güte 0,77, im schwachen Viertel 0,35,
  Umschlag 68 %, größter Rückgang −34 %, 9,8 Titel. Geprüft: +20,9 % im Jahr, Fenstermedian +64 %, besser in 34 % der Fenster
  (Median der Differenz −3,6 Punkte), Güte 0,76, im schwachen Viertel 0,19, Umschlag 74 %, größter Rückgang −32 %, 7,6 Titel.
  Global, Stand: +14,8 % im Jahr, Fenstermedian +46 %, Güte 0,65, im schwachen Viertel 0,23, Umschlag 50 %, größter Rückgang
  −38 %, 22,1 Titel. Geprüft: +15,7 % im Jahr, Fenstermedian +63 %, besser in 52 % der Fenster (Median der Differenz 0,0
  Punkte), Güte 0,68, im schwachen Viertel 0,12, Umschlag 57 %, größter Rückgang −32 %, 15,0 Titel.
  Global mit allen eingestellten Titeln (8.3), Stand: +12,7 % im Jahr, Fenstermedian +46 %, Güte 0,57, im schwachen Viertel
  0,13, Umschlag 50 %, größter Rückgang −37 %, 21,9 Titel. Geprüft: +11,2 % im Jahr, Fenstermedian +41 %, besser in 24 % der
  Fenster (Median der Differenz −4,7 Punkte), Güte 0,48, im schwachen Viertel 0,12, Umschlag 56 %, größter Rückgang −36 %,
  14,8 Titel.
- **Entscheidung:** verworfen, in beiden Profilen. Fokussiert: weniger Titel, schwaches Viertel deutlich schlechter, kein
  Vorsprung im Median. Global: Der Vorsprung des Laufs ohne eingestellte Titel kam aus den fehlenden gescheiterten Unternehmen;
  mit ihnen ist die Änderung in drei Vierteln der Fenster schlechter. Größere Positionen brauchen das Urteil, das der Autor hat
  und der Rückblick nicht. Offen bleibt nur ein Verfahren, das wie der Autor die oberen Positionen auffüllt.

## 25.11.2026 · verworfen · Keine Tilgung bei stetigem Gewinn und nicht schrumpfendem Umsatz

- **Anlass:** Der Autor führt hohe Schulden nur über das Risiko (Webinar, Charter); die Tilgungsregel senkt bei Charter den
  Rückfluss von 38,04 auf 4,01 je Aktie. Gesucht war ein Merkmal, das stabile Schuldner von schuldenfinanzierten Rückkäufern
  bei schrumpfendem Geschäft trennt.
- **Regel:** Strategie 3.6, offene Frage 11.8.
- **Vorher:** Tilgung des Überhangs über dem Dreifachen des EBITDA über zehn Jahre, für alle Nicht-Finanzwerte. **Geprüft:**
  keine Tilgung, wenn Faktor 1 keinen Abzug zeigt (kein Verlustjahr, kein Einbruch) und der Gesamtumsatz über die Reihe in
  Euro-Kaufkraft nicht schrumpft.
- **Kennzahlen:** Rückblick vom 25.11.2026 mit allen eingestellten Titeln (8.3), 2016-10 bis 2026-11, nach Kosten, ohne
  Zufallsauswahl. Fokussiert, Stand: +15,4 % im Jahr, Fenstermedian +62 %, Güte 0,55, im schwachen Viertel 0,12, Umschlag
  69 %, größter Rückgang −37 %. Geprüft: +13,3 % im Jahr, Fenstermedian +50 %, besser in 45 % der Fenster (Median der
  Differenz −4,0 Punkte), Güte 0,47, im schwachen Viertel 0,12, Umschlag 71 %, größter Rückgang −37 %. Global, Stand: +12,7 %
  im Jahr, Fenstermedian +46 %, Güte 0,57, im schwachen Viertel 0,13, Umschlag 50 %, größter Rückgang −37 %. Geprüft: +11,7 %
  im Jahr, Fenstermedian +36 %, besser in 31 % der Fenster (Median der Differenz −2,5 Punkte), Güte 0,52, im schwachen Viertel
  0,10, Umschlag 51 %, größter Rückgang −38 %.
- **Entscheidung:** verworfen. Das Merkmal trennt nicht: Auch Titel mit bis dahin stetigem Gewinn und stabilem Umsatz kommen
  mit hohen Schulden und Rückkäufen nach oben und enttäuschen. Die Regel bleibt; für einzelne stabile Schuldner gilt das
  Rückflussniveau von Hand.

## 25.11.2026 · verworfen · Gehaltene Titel vorab zur Branchen- und Regionsgrenze zählen

- **Anlass:** Im Wikifolio Test lag Consumer Cyclical im Zielportfolio bei 24,5 % statt höchstens 20 %. Gehaltene Titel
  behalten ihr Gewicht, zählen aber erst, wenn sie in der Rangfolge an der Reihe sind; vorher stehende Titel derselben Branche
  füllten den Raum (KB Home, Toll Brothers als Zukauf). Daneben fehlte Allwyn die Branche (vom Anbieter ohne Sektor; von Hand
  auf Consumer Cyclical gesetzt, BOCHGR auf Financial Services).
- **Regel:** Strategie 7.2, offene Frage 11.23.
- **Vorher:** Freier Raum je Branche und Region = Grenze minus bereits vergebene Gewichte. **Geprüft:** zusätzlich minus die
  aktuellen Gewichte aller gehaltenen Kandidaten, die in der Rangfolge später kommen.
- **Kennzahlen:** Rückblick vom 25.11.2026 mit allen eingestellten Titeln (8.3), Profil global, 2016-10 bis 2026-11, nach
  Kosten. Stand: +12,7 % im Jahr, Fenstermedian +46 %, Güte 0,57, im schwachen Viertel 0,13, Umschlag 50 %, größter Rückgang
  −37 %. Geprüft: +9,2 % im Jahr, Fenstermedian +34 %, besser in 28 % der Fenster (Median der Differenz −9,2 Punkte), Güte
  0,43, im schwachen Viertel 0,11, Umschlag 38 %, größter Rückgang −37 %. In allen drei Zeiträumen schlechter.
- **Entscheidung:** verworfen. Gehaltene Titel blockieren mit harter Grenze Branchen und Regionen, bessere neue Titel kommen
  nicht hinein (Umschlag sinkt). Die Grenze bleibt weich; 11.23 hält die Lücke fest.

## 23.11.2026 · verworfen · Schlussdividende dem Vorjahr zuordnen, Sonderdividenden nach Höhe

- **Anlass:** Die Opus-Bewertung von 150 Titeln fand als häufigste Datenfehler Dividenden nach Zahlungsjahr (29 Titel) und
  unmarkierte Sonder- und Zusatzdividenden (27 Titel).
- **Regel:** Strategie 3.4 (Dividendenniveau), offene Fragen 11.21 und 11.22.
- **Geprüft:** (a) Eine Zahlung der Art „Final“ aus dem ersten Halbjahr zählt zum Vorjahr; (b) eine Zahlung über dem
  2,5-Fachen des Medians aller Zahlungen des Titels zählt als Sonderdividende und fällt aus dem Dividendenniveau.
- **Kennzahlen:** Rückblick vom 23.11.2026, Profil fokussiert, 2016-10 bis 2026-11, nach Kosten, gegen den Stand
  (Fenstermedian +67 %, Güte 0,77, im schwachen Viertel 0,35, Umschlag 68 %, größter Rückgang −34 %).
  - (a): Fenstermedian +73 %, besser in 45 % der Fenster (Median der Differenz −1,1 Punkte), Güte 0,72, im schwachen Viertel
    0,29, Umschlag 69 %, größter Rückgang −37 %.
  - (b): Fenstermedian +52 %, besser in 14 % der Fenster (Median der Differenz −24,5 Punkte), Güte 0,54, im schwachen Viertel
    −0,02, Umschlag 63 %, größter Rückgang −33 %.
- **Entscheidung:** beide verworfen. (a) bringt einen Vorsprung nur im Median, nicht in der Mehrheit der Fenster und nicht im
  schwachen Viertel (Strategie 8.3); (b) ist durchweg schlechter. Beide Muster bleiben Hinweise der Anwendung ohne Wirkung auf
  die Rechnung (Spezifikation 4.1).

## 23.11.2026 · verworfen · Mengenprobe bei Rückkäufen, Sprung der Aktienzahl im Rückblick

- **Anlass:** Die Opus-Bewertung der oberen 50 des Datenvorrats fand bei vielen Titeln Rückkäufe, die keine sind (Tilgungen bei
  Stabilus, Rücknahmen von Vorzugsaktien bei Hua Xia, PGAS) und Sprünge der Aktienzahl ohne Split (XYF, NLB, Yancoal).
- **Regel:** Strategie 3.5 und Plausibilitätsprüfung im Rückblick (Strategie 11.20).
- **Vorher:** Netto-Rückkäufe zählen unabhängig von der Aktienzahl; ein Sprung der Aktienzahl ist kein Ausschluss.
  **Geprüft:** (a) Rückkäufe zählen nur, wenn die Aktienzahl vom Jahr vor dem Fünfjahresfenster bis zu seinem Ende um
  mindestens 0,5 % sinkt; (b) zusätzlich gilt ein Sprung der Aktienzahl um das 1,8-Fache ohne passenden Split als unplausibel.
- **Kennzahlen:** Rückblick vom 23.11.2026, Profil fokussiert, 2016-10 bis 2026-11, nach Kosten, gegen den geltenden Stand
  (Fenstermedian +67 %, Güte 0,77, im schwachen Viertel 0,35, Umschlag 68 %, größter Rückgang −34 %).
  - (a) allein: Fenstermedian +67 %, besser in 14 % der Fenster (Median der Differenz −10,6 Punkte), Güte 0,65, im schwachen
    Viertel 0,18, Umschlag 67 %, größter Rückgang −41 %.
  - (a) und (b): Fenstermedian +52 %, besser in 14 % der Fenster (Median der Differenz −16,9 Punkte), Güte 0,60, im schwachen
    Viertel 0,12, Umschlag 65 %, größter Rückgang −41 %.
- **Entscheidung:** beide verworfen; schlechter in der großen Mehrheit der Fenster und im schwachen Viertel (Grenzen aus
  Strategie 8.3). Vermutlich führt der Anbieter die Aktienzahl oft über Jahre unverändert, sodass die Probe echte Rückkäufe
  streicht. Als Warnung der Anwendung (Spezifikation 4.1), ohne Wirkung auf Rückblick und Zielportfolio, bleiben: eine
  Aktienzahl, die zeitweise die Stückelung wechselt (Sprung um mindestens das Dreifache und später zurück; die Fassung mit
  dem 1,8-Fachen traf fast die Hälfte des Datenvorrats, meist echte Kapitalmaßnahmen), ein Split nach dem letzten Abschluss
  und ein Kurs älter als 30 Tage.

## 22.11.2026 · Version 1.0 · Ausgangsfassung

- **Regel:** alle. Erste Fassung von `STRATEGIE.md`, zusammengeführt aus der bisherigen Spezifikation, der Seite „Strategie“
  der Anwendung und dem Rechenmodul. Keine Regel und kein Wert wurde dabei geändert; wo die Quellen sich widersprachen,
  beschreibt das Dokument, was die Rechnung tut.
- **Kennzahlen:** Rückblick vom 22.11.2026, Profil fokussiert, Oktober 2016 bis November 2026, nach Kosten: +562 % (MSCI World
  +215 %, Zufallsauswahl im Median +156 %), 20,7 % pro Jahr, Schwankung 25 %, größter Rückgang −34 %, Umschlag 68 % je
  Umschichtung; Median der Dreijahresfenster +67 %, schlägt den Index in 69 % der Fenster; Güte gesamt 0,68 (Index 0,65), im
  Fenstermedian 0,72, im schwachen Viertel 0,30. Einzelheiten und Grenzen in Strategie 8.
- **Redaktionelle Berichtigungen ohne Wirkung:** Die Spezifikation nannte für den Vergleich der Tauschschwellen „etwa sieben“
  unabhängige Dreijahreszeiträume; bei rund zehn Jahren Daten sind es etwa drei, wie der Stufenplan sagt. Das Dokument nennt
  „etwa drei“ (Strategie 7.4, 8.3).
- **Entscheidung:** angenommen als Ausgangsfassung.
- **Vorbehalt Vorwärtsprotokoll:** Das Vorwärtsprotokoll führt die Strategieversion ab dieser Fassung. Einträge, die vor dem
  22.11.2026 entstanden sind, tragen nachträglich die Version 1.0. Sie können unter leicht anderen Regeln entstanden sein; die
  technische Rechenversion, die bei jedem Eintrag mitgespeichert ist, zeigt den tatsächlichen Stand.

## 20.11.2026 · rückwirkend, vor der Versionierung · Tauschschwelle im fokussierten Profil

- **Regel:** Strategie 7.3 und 7.4.
- **Vorher:** 1 Prozentpunkt. **Nachher:** 3 Prozentpunkte. Das globale Profil bleibt bei 2 Punkten.
- **Kennzahlen:** Rückblick 2016 bis 2026 mit 0, 1, 2, 3 und 5 Punkten, 29 rollende Dreijahresfenster. 3 Punkte lagen in 76 %
  der Fenster über 1 Punkt (Median der Differenz +5,9 Punkte) und waren bei 7 von 8 Startjahren die beste Schwelle; die mediane
  Dreijahresrendite ist fast gleich (+67 % gegen +66 %), der Vorsprung kommt aus dem Mittel (+90 % gegen +67 %). Der Umschlag
  sank von 95 auf 74 % je Quartal. Nachträglich mit dem Gütemaß des Werkzeugs (Läufe ohne Zufall und Index, 2016-10 bis
  2026-11):

  | Tauschschwelle | Gesamtrendite | Güte gesamt | Güte Fenstermedian | Güte schwaches Viertel | Rendite je Rückgang (Fenstermedian) | Umschlag |
  | -------------- | ------------- | ----------- | ------------------ | ---------------------- | ----------------------------------- | -------- |
  | 0 Punkte       | +313 %        | 0,47        | 0,61               | 0,13                   | 0,66                                | 90 %     |
  | 1 Punkt        | +356 %        | 0,51        | 0,62               | 0,21                   | 0,73                                | 84 %     |
  | 2 Punkte       | +422 %        | 0,57        | 0,68               | 0,24                   | 0,85                                | 76 %     |
  | 3 Punkte       | +562 %        | 0,68        | 0,72               | 0,30                   | 1,05                                | 68 %     |
  | 5 Punkte       | +472 %        | 0,61        | 0,58               | 0,15                   | 0,91                                | 58 %     |

  Die Umschlagszahlen der ersten Läufe (95 und 74 % je Quartal) und des Werkzeugs (84 und 68 % je Umschichtung) stammen aus
  verschiedenen Rechnungen und sind nicht direkt vergleichbar.
- **Grenzen:** fehlende gescheiterte Unternehmen, nur Zahlenfaktoren, überlappende Fenster, heutige Hürde und
  Inflationsprognose; die Schwelle wurde nach einem ersten Dreijahrestest ausgewählt. Gestützt ist allenfalls „höher als 0 bis
  1 Punkt“.
- **Entscheidung:** angenommen. **Verworfen** im selben Vergleich: 0, 2 und 5 Punkte (Kennzahlen oben).

## 20.11.2026 · rückwirkend, vor der Versionierung · Weitere Varianten der Auswahl

- **Regel:** Strategie 7.
- **Geprüft:** eine Grenze bei 20 % innerer Rendite, eine Auswahl ohne Asien, jährliches statt vierteljährliches Umschichten,
  ein Lauf mit dem globalen Profil.
- **Kennzahlen:** nicht festgehalten. (Die damalige Spezifikation nannte das globale Profil „nicht getestet“; der Stufenplan
  zählt einen Lauf mit ihm zu den probierten Varianten.)
- **Entscheidung:** nicht übernommen. Die Läufe zählen als bereits gesehene Varianten für spätere Parametersuchen.

## 20.11.2026 · rückwirkend, vor der Versionierung · Ersatzabzug für Finanzwerte

- **Regel:** Strategie 6.4.
- **Vorher:** Bei Finanzwerten zählten die offenen Faktoren 2, 8 und 9 in der vorläufigen Rechnung als 0. **Nachher:**
  Ersatzabzug 10 %, 5 % und 2,5 %, bis ein Urteil gesetzt ist; der Ausschluss ab 75 % prüft ohne ihn.
- **Kennzahlen:** an einer Kopie des Datenbestands: Finanzwerte unter den 200 höchsten Renditen 82 → 64; Mittel der
  Finanzdienstleister 5,3 % → 4,4 %, Risikowert 27,5 % → 45 %. Kein Rückblick.
- **Entscheidung:** angenommen.

## 20.11.2026 · rückwirkend, vor der Versionierung · Wachstumsgrenzen in Euro-Kaufkraft, Zyklusregel, Vergütung im Deckel

- **Regel:** Strategie 3.5, 3.6, 3.7, 4.6.
- **Vorher:** Wachstumsgrenzen nominal in jeder Währung; Rückflussdeckel immer aus dem Fünfjahresdurchschnitt; Vergütung in
  Aktien nicht abgezogen; Einbehaltung mit dem gedeckelten Rückfluss. **Nachher:** Grenzen in Euro-Kaufkraft, je Währung
  verschoben; bei einem Abzug in Faktor 1 der niedrigere Wert aus Fünfjahresdurchschnitt und Median der ganzen Reihe;
  Vergütung vom Deckel und in den Netto-Rückkäufen abgezogen; Einbehaltung mit dem Ausschüttungsniveau.
- **Kennzahlen:** mittlere Rendite je Berichtswährung vorher → nachher: Euro 2,96 % → 2,96 %, Franken 3,61 % → 2,83 %, Tenge
  7,51 % → 9,65 %, argentinischer Peso −4,29 % → 5,63 %. Zyklusregel: Energie unter den 200 höchsten Renditen 20 → 17, Rohstoffe
  14 → 13; einzelne Titel sinken stark (Olin 26,6 % → 7,6 %, Evergreen Marine 20,2 % → 10,0 %). Einbehaltung mit dem
  Ausschüttungsniveau: 394 Titel, im Mittel −1,1 Punkte. Insgesamt sinkt die mittlere Rendite der Nicht-Finanzwerte im
  Datenbestand von 3,7 % auf 3,2 %; das Zielportfolio der Watchlist bleibt unverändert, 12 von 22 Titeln wechseln den Rang.
  Kein Rückblick.
- **Entscheidung:** angenommen. **Verworfen:** der zuerst gebaute Zehnjahresdurchschnitt statt des Medians, weil einzelne Jahre
  mit Buchungseffekten ihn zerstören.

## 20.11.2026 · rückwirkend, vor der Versionierung · Wachstum aus dem Umsatz

- **Regel:** Strategie 4.3.
- **Vorher:** Bei nicht bestimmbarem Gewinnwachstum kein Vorschlag. **Nachher:** Vorschlag aus dem Umsatzwachstum, begrenzt auf
  −5 % bis 3 %, bei Verlusten am Ende höchstens 0 %.
- **Kennzahlen:** Vorher blieb gut ein Drittel der Titel ohne Wachstum, Rendite und Rang. Kein Rückblick.
- **Entscheidung:** angenommen.

## 20.11.2026 · rückwirkend, vor der Versionierung · Immobilienwerte, schrumpfender Gewinn

- **Regel:** Strategie 3.6, 4.2, 5.2.
- **Vorher:** Rückflussdeckel bei Immobilienwerten aus dem freien Cashflow. **Nachher:** aus dem operativen Cashflow. Bei
  schrumpfendem Gewinn ist der Vorschlag das gemessene Wachstum bis −5 %; im vorsichtigen Fall der Bandbreite keine
  Untergrenze bei 0.
- **Kennzahlen:** nicht festgehalten.
- **Entscheidung:** angenommen.

## 19.11.2026 · rückwirkend, vor der Versionierung · Kurze Historie, Prüfung der Bewertungen

- **Regel:** Strategie 3.1, 7.5.
- **Vorher:** Vorschläge nur bei zehn Geschäftsjahren. **Nachher:** ab fünf Jahren aus der kürzeren Reihe, ohne Bonus und
  Nachlass für stetige Gewinne. Neu: Prüfung der Bewertung nach zwölf Monaten oder bei Verschiebungen über die Bandbreite.
- **Kennzahlen:** nicht festgehalten. Anlass: Der Autor hält jüngere Börsenwerte (Höegh Autoliners, Kaspi).
- **Entscheidung:** angenommen.

## 19.11.2026 · rückwirkend, vor der Versionierung · Zahlenfaktoren am Buch geeicht

- **Regel:** Strategie 6.2 (Faktoren 1, 2 und 12).
- **Vorher:** Faktor 1 aus dem Gewinn allein; Faktor 2 aus Nettoschulden zum EBITDA ab dem Einfachen, Schulden und
  Zinsdeckung addiert; Faktor 12 bei Banken und Versicherern aus dem freien Cashflow. **Nachher:** Verlust und Einbruch nur
  mit Bestätigung durch das EBIT, Vergleich mit dem Median der drei Vorjahre; Nettoschulden zum operativen Cashflow (3- bis
  6-fach), höherer statt addierter Abzug, Nachlass bei stetigen Gewinnen; Gewinnjahre bei Finanzwerten.
- **Kennzahlen:** nicht festgehalten. Anlass: Die US-Steuerreform 2017 machte Coca-Cola und Charter zu Titeln mit halbiertem
  Gewinn; Buch: Wal-Mart 5 % statt 14 % in der Finanzierung.
- **Entscheidung:** angenommen.

## 19.11.2026 · rückwirkend, vor der Versionierung · Urteilsstufen, steigende Ausschüttungsquote, Auswahl nach Rang

- **Regel:** Strategie 4.5, 6.3, 7.1.
- **Vorher:** Hürde Anleiherendite plus 5 Punkte, mindestens 7 %, schon im vorsichtigen Fall; feste Ausschüttungsquote;
  Urteilsstufen ohne Eichung am Buch. **Nachher:** Auswahl nach Rang mit der Anleiherendite als Hürde ohne Aufschlag im
  Basisfall; steigende Ausschüttungsquote, soweit einbehaltene Gewinne Wachstum gebracht haben; Urteilsstufen nach dem Buch
  (erfüllte Anforderung 0 %, ein Abzug braucht einen benannten Befund; Prognosen meinen Planbarkeit).
- **Kennzahlen:** Anlass: Im Depot des Autors standen 17 von 18 Titeln auf „verkaufen“; die alte Hürde ließ nur einen von
  18 Titeln zu und hielt drei Viertel bar. Kein Rückblick.
- **Entscheidung:** angenommen.

## 19.11.2026 · rückwirkend, vor der Versionierung · Rückkäufe, Währung, Schulden

- **Regel:** Strategie 3.6, 4.1, 5.3, 6.2, 7.1.
- **Nachher:** Wachstum auch am Gesamtunternehmen gemessen, damit Rückkäufe nicht doppelt zählen; Renditen in Fremdwährung um
  den Inflationsabstand gekürzt; Tilgung überhöhter Schulden vom Rückfluss abgezogen; Finanzierung an der Ertragskraft
  gemessen; Hürde folgt der Anleiherendite (mit Aufschlag, im vorsichtigen Fall; später geändert, siehe oben).
- **Kennzahlen:** nicht festgehalten.
- **Entscheidung:** angenommen.

## 19.11.2026 · rückwirkend, vor der Versionierung · Grenzen für Wachstum und Gewinnniveau

- **Regel:** Strategie 3.3, 4.1.
- **Nachher:** Wachstum höchstens das Umsatzwachstum; Gewinnniveau höchstens der höchste Gewinn der letzten drei Jahre.
- **Kennzahlen:** nicht festgehalten.
- **Entscheidung:** angenommen.

## 19.11.2026 · rückwirkend, vor der Versionierung · Erste Fassung

- **Regel:** alle. Erste Spezifikation und Rechnung nach Folien und Buch: innere Rendite, Eingabevorschläge, Risikoraster,
  Zielportfolio.
- **Kennzahlen:** keine; geprüft an den Abnahmefällen der Spezifikation (Imperial Brands, BASF, Wal-Mart).
- **Entscheidung:** angenommen.
