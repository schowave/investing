# Änderungsprotokoll der Strategie „Höchste Dividendenrendite“

Hier steht jede geprüfte Änderung an der Strategie (`STRATEGIE.md` in diesem Ordner), angenommen oder verworfen, die jüngste
zuerst; Aufbau wie im Protokoll der Rückflussrendite (`docs/strategien/rueckflussrendite/AENDERUNGEN.md`). Kennzahlen stammen aus dem Rückblick
(Spezifikation 8.1, `pnpm run backtest --strategie dividendenrendite`).

## 29.12.2026 · Version 1.2 · angenommen · Fehlende Dividenden und fehlende Währung

- **Anlass:** Review der ganzen Anwendung: Ein gehaltener Titel, dessen Dividenden nie geladen wurden, stand mit „verkaufen“ im
  Portfolio. Zahlungen ohne Währungsangabe (im lokalen Datenstand bei 27 Titeln) galten als fremde Währung und zählten nicht.
- **Regel:** Abschnitte 2.1 und 2.2; 2.3 sagt jetzt ausdrücklich, dass ein gehaltener Titel über der Obergrenze verkauft wird
  (unverändert).
- **Vorher:** unbekannte Dividenden wirkten wie keine; leere Währung zählte nicht. **Nachher:** Ein gehaltener Titel ohne
  geladene Dividenden bleibt stehen und belegt seinen Anteil vorab; ohne Währungsangabe gilt die Kurswährung.
- **Kennzahlen:** schneller Rückblick vom 29.12.2026 auf dem lokalen Datenstand, 2016-10 bis 2026-11, nach Kosten, ohne
  Zufallsgegenprobe und Index. Vorher und nachher gleich: +9,4 % im Jahr, Median der Fenster +29 %, besser in 0 % der Fenster
  (alle gleich), Güte 0,32, im schwachen Viertel −0,02, Umschlag 155 %, größter Rückgang −60 %. Ein Titel mehr ist mindestens
  einmal Kandidat (5312 statt 5311), gekauft wird er nie. Nie geladene Dividenden kommen im Rückblick nicht ins Portfolio.
- **Entscheidung:** angenommen als Korrektur, nicht wegen eines Vorsprungs.

## 21.12.2026 · ohne Wirkung · Anlagen außerhalb der Strategie

Strategie 2.2: Fonds, ETF und Anleihen im Bestand belegen ihren Anteil vor den zehn Titeln; vorher verlangte das Ziel bei
solchen Anlagen mehr Käufe, als Geld da war. Rückblick und Abdruck kennen keine sonstigen Anlagen und bleiben gleich (Rückflussrendite,
Änderungsprotokoll vom selben Tag).

## 19.12.2026 · Textänderung · Ex-Tag statt Zahltag

- **Anlass:** Code-Review: 2.1 sprach vom Zahltag, gerechnet wird seit Version 1.0 mit dem Datum der Datenquelle, dem Ex-Tag.
- **Regel:** Abschnitt 2.1 und die Szenarien nennen jetzt den Ex-Tag. Die Rechnung bleibt, deshalb keine neue Version.

## 19.12.2026 · verworfen · Jährlich statt vierteljährlich umschichten

- **Anlass:** offene Frage aus Version 1.0; ohne Tauschschwelle schlägt jede Verschiebung um Platz zehn durch.
- **Regel:** Abschnitt 2.2. **Vorher:** Umschichtung an jedem Quartalsstichtag. **Geprüft:** nur an jedem vierten (`--jaehrlich`).
- **Kennzahlen:** schneller Rückblick vom 19.12.2026 auf dem lokalen Datenstand, 2016-10 bis 2026-11, nach Kosten, ohne
  Zufallsgegenprobe und Index, Version 1.1. Vierteljährlich: +9,4 % im Jahr, Fenstermedian +29 %, Güte 0,32, im schwachen
  Viertel −0,02, Umschlag 155 % je Umschichtung, größter Rückgang −60 %. Jährlich: +10,0 % im Jahr, Fenstermedian +29 %, besser in
  45 % der Fenster (Median der Differenz −4,0 Punkte), Güte 0,34, im schwachen Viertel 0,06, Umschlag 193 % je Umschichtung (bei
  einem Viertel der Umschichtungen), größter Rückgang −41 %.
- **Entscheidung:** verworfen. Kein Vorsprung im Median der Fenster und in weniger als der Hälfte besser; der kleinere größte
  Rückgang hängt an einem einzigen Zeitpunkt (Frühjahr 2020). Bleibt als offene Frage stehen, falls ein Musterportfolio im
  Lauf etwas anderes zeigt.

## 19.12.2026 · Version 1.1 · angenommen · Sonderdividenden und Obergrenze

- **Anlass:** Schwäche aus 2.1 der Version 1.0: Eine einmalige Ausschüttung hebt einen Titel ein Jahr lang an die Spitze. Der
  erste Rückblick der Strategie zeigte zudem, dass Version 1.0 vor allem Datenfehler kaufte.
- **Regel:** neuer Abschnitt 2.3, dazu 2.1 (Pence und Cent) und 2.2 (zweifelhafte Werte sind keine Kandidaten).
- **Vorher:** jede Zahlung in Kurswährung zählte, auch als „Special“ gekennzeichnete; Zahlungen in Pence oder Cent (ZAC, ILA)
  fielen als fremde Währung heraus; keine Obergrenze. **Nachher:** Sonderzahlungen laut Datenquelle und Zahlungen über dem
  Dreifachen des Medians der drei Jahre davor zählen nicht; Pence und Cent werden umgerechnet; eine Rendite über 15 % gilt als
  zweifelhaft.
- **Kennzahlen:** schneller Rückblick vom 19.12.2026 auf dem lokalen Datenstand, 2016-10 bis 2026-11, nach Kosten, ohne
  Zufallsgegenprobe und Index. Version 1.0 (nachgestellt, Lauf vor der Korrektur, dass Titel ohne Zahlung keine
  Kandidaten sind): +18,0 % im Jahr, Fenstermedian +58 %, Güte 0,51, im schwachen Viertel 0,20, Umschlag
  48 %, größter Rückgang −52 %, im Mittel nur 7,2 Titel. Version 1.1: +9,4 % im Jahr, Fenstermedian +29 %, Güte 0,32, im schwachen
  Viertel −0,02, Umschlag 155 %, größter Rückgang −60 %, 10 Titel. Nach Zeitraum: Version 1.0 +48 %, +286 %, −7 %; Version 1.1
  +35 %, +37 %, +34 %. Zum Vergleich die Rückflussrendite
  (fokussiert, Version 1.0) im selben Lauf: +20,7 % im Jahr, Fenstermedian +67 %, Güte 0,77, im schwachen Viertel 0,35, größter Rückgang −34 %;
  Version 1.1 ist dagegen in 28 % der Fenster besser (Median der Differenz −56,3 Punkte).
- **Entscheidung:** angenommen, obwohl der Rückblick schlechter aussieht, denn der Vorsprung der Version 1.0 stammt aus einem
  einzigen Zeitraum (+286 % von 2020 bis 2023) und dort aus Datenfehlern und Sonderdividenden: Die Notiz 0NOF.IL von Procter &
  Gamble mit vier Monatssprüngen über +100 %, dazu Titel mit einer einmaligen Zahlung in den Daten, die Version 1.0 als
  Hochzinstitel kaufte: Gen Digital (12 USD im Februar 2020 neben 0,125 USD je Quartal), Melrose (2,53 GBP im April 2020 neben
  wenigen Pence), Volution (1,28 GBP im März 2020 neben 0,03 GBP) und Bonava (25 SEK im Oktober 2019 neben 1,50 SEK). Die Grenzen aus Strategie 8.3 der Rückflussrendite gelten sinngemäß: Ein Vorsprung
  nur in einem Zeitraum trägt keine Regel, und hier trägt er die alte nicht. Version 1.1 verteilt sich gleichmäßig über die drei
  Zeiträume. Die Werte in 2.3 sind gesetzt, nicht optimiert (offene Frage 4).
- **Nachtrag zum Ablauf:** Der Commit der Version 1.1 (`a07e131`) trug den Vermerk „Strategie: ohne Wirkung“ und kein
  geändertes Szenario, obwohl die Regeln Wirkung haben; die Szenarien zu 2.1 bis 2.3 kamen erst mit `96dcebc`. Eine neue
  Version kommt künftig ohne diesen Vermerk und mit ihrem Szenario im selben Commit.

## 07.12.2026 · Version 1.0 · Einführung

- **Regel:** Abschnitte 1 und 2: zehn Titel mit der höchsten Dividendenrendite der letzten zwölf Monate, je 10 %.
- **Kennzahlen:** keine; die Strategie lief noch nicht durch den Rückblick.
- **Entscheidung:** als Messlatte neben der Rückflussrendite eingeführt.
