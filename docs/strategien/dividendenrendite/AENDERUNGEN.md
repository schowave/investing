# Änderungsprotokoll der Strategie „Höchste Dividendenrendite“

Hier steht jede geprüfte Änderung an der Strategie (`STRATEGIE.md` in diesem Ordner), angenommen oder verworfen, die jüngste
zuerst; Aufbau wie im Protokoll der Rückflussrendite (`docs/strategien/rueckflussrendite/AENDERUNGEN.md`). Kennzahlen stammen aus dem Rückblick
(Spezifikation 8.1, `pnpm run backtest --strategie dividendenrendite`).

## 30.12.2026 · Version 1.3 · angenommen · Zeitraum nach der letzten Zahlung, zehn Titel statt zehnmal 10 %

- **Anlass:** Review der Strategien (30.12.2026), an den Funktionen der Anwendung nachgerechnet. (1) Ein Jahreszahler mit
  Ex-Tagen am 08.05.2025 und 14.05.2026 hatte am 13.05.2026 die Rendite 0 und wurde verkauft; mit den Ex-Tagen 14.05.2025 und
  08.05.2026 zählte er am 10.05.2026 doppelt. (2) Die Zahl zehn stand nirgends in der Rechnung, sie folgte aus zehnmal 10 %:
  War eine von zehn gehaltenen Positionen auf 20 % gewachsen, stockte das Ziel acht auf 10 % auf und verkaufte die zehnte.
  (3) Eine einzige frühere Zahlung in der Kurswährung machte aus „nicht berechenbar“ die Rendite 0, auch wenn heute nur in
  anderer Währung gezahlt wird. (4) Drei Zahlungen zu 0,05 bei Kurs 1,00 ergaben in Gleitkomma eine Spur über 15 % und damit
  „zweifelhaft“.
- **Regel:** Abschnitte 2.1 (Zeitraum, Währung), 2.2 (Auswahl und Gewicht, Handelbarkeit, Rückblick), 2.3 (neuer Wert
  `zeitraum.toleranz`, 21 Tage). Gemeinsames Verfahren: Rückflussrendite 7.2 und 7.4 (Teilverkauf, dort Version 1.2).
- **Vorher:** Zahlungen mit Ex-Tag in den zwölf Monaten bis heute; jeder Titel 10 %, solange der Rest reicht; die Prüfung auf
  fremde Währung sah alle Zahlungen an. **Nachher:** Das Jahr endet mit der letzten regelmäßigen Zahlung und ist um die
  Toleranz verkürzt; die zehn mit der höchsten Rendite sind die Auswahl, gehaltene behalten ihr Gewicht, gekauft wird nur aus
  freiem Geld; fremde Währung zählt nur im Zeitraum; Vergleiche an einer Grenze haben einen Spielraum für Gleitkomma.
- **Kennzahlen:** schneller Rückblick vom 30.12.2026 auf dem lokalen Datenstand, 2016-10 bis 2026-11, nach Kosten, ohne
  Zufallsgegenprobe und Index, mit den Wechselkursen von Yahoo für Währungen ohne EZB-Kurs (deshalb andere Zahlen als im
  Eintrag zu Version 1.2). Version 1.2: +13,1 % im Jahr, Median der Fenster +42 %, Güte 0,48, im schwachen Viertel 0,03,
  Umschlag 161 %, größter Rückgang −59 %. Version 1.3: +14,0 % im Jahr, Median der Fenster +65 %, besser in 66 % der Fenster
  (Median der Differenz +15,7 Punkte), Güte 0,54, im schwachen Viertel 0,11, Umschlag 164 %, größter Rückgang −50 %. Nach
  Zeitraum: Version 1.2 +24 %, +88 %, +47 %; Version 1.3 +30 %, +72 %, +67 %. Getrennt gerechnet trägt der Zeitraum den
  Unterschied; die feste Zahl der Titel verschiebt im Rückblick fast nichts (+11,8 statt +11,9 % im Jahr in einem Lauf mit
  der verworfenen Regel unten), weil er jede Position zum Stichtag auf ihr Ziel setzt.
- **Grenzen:** wie Rückflussrendite 8.3 (fast nur heute geführte Titel, überlappende Fenster, heutige Fassung der Daten). Der
  Vorsprung liegt in zwei von drei Zeiträumen und im Median, nicht nur im Mittel; im mittleren Zeitraum ist Version 1.2 vorn.
- **Entscheidung:** angenommen als Korrektur; der Rückblick spricht nicht dagegen.

## 30.12.2026 · verworfen · Regelmäßige Schlussdividende trotz Dreifachem des Medians

- **Anlass:** Review der Strategien: Bei 0,10 Zwischen- und 0,70 Schlussdividende fällt die Schlussdividende als
  Sonderdividende heraus (0,5 % statt 4 % Rendite), bei dreimal 0,10 und einmal 0,50 im Jahr dauerhaft.
- **Regel:** Abschnitt 2.3. **Vorher:** über dem Dreifachen des Medians der drei Jahre davor. **Geprüft:** zusätzlich nur, wenn
  in den drei Jahren davor keine Zahlung mindestens halb so hoch war.
- **Kennzahlen:** schneller Rückblick wie oben, zusammen mit den angenommenen Änderungen der Version 1.3. Mit der Ausnahme:
  +11,9 % im Jahr, Median der Fenster +42 %, Güte 0,48, im schwachen Viertel 0,12, Umschlag 167 %, größter Rückgang −46 %.
  Ohne sie (Version 1.3): +14,0 % im Jahr, Median +65 %, Güte 0,54, im schwachen Viertel 0,11, Umschlag 164 %, größter
  Rückgang −50 %. Ausnahme und feste Zahl der Titel ohne den neuen Zeitraum, gegen Version 1.2: +9,3 % im Jahr, Median +35 %, besser in 3 %
  der Fenster, Güte 0,34, im schwachen Viertel −0,07, größter Rückgang −60 %.
- **Entscheidung:** verworfen. Die Ausnahme lässt auch hohe Zahlungen zu, die sich nicht wiederholen, sobald einmal eine
  ähnlich hohe floss; wie bei der Rückflussrendite (dort 11.22) trennt die Höhe allein regelmäßige nicht von einmaligen
  Zahlungen. Die Schwäche steht in 2.3, die Frage bleibt offen (4).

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
