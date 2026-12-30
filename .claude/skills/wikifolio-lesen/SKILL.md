---

name: wikifolio-lesen
description: Portfolio, Handelshistorie und Kommentare eines fremden wikifolios über ein angemeldetes, sichtbares Chrome nach data/wikifolio/ holen, um es mit unseren Strategien zu vergleichen. Use when ein wikifolio ausgelesen, nachgerechnet oder mit unserem Zielportfolio verglichen werden soll („hol die Trades von wffoyieldi“, „was hat Stefan gekauft“, „wikifolio abholen“, „Vergleich mit dem Yield Investor“). Nicht für das eigene wikifolio: Dessen Bestand kommt über die Trading-API (`src/data/wikifolio.ts`).
---

# Fremdes wikifolio lesen

`abholen.mjs` neben dieser Datei liest über `chrome-devtools-axi` dieselben Adressen, die die Seite des wikifolios selbst
abruft, und schreibt nach `data/wikifolio/<symbol>/` (von Git ignoriert). Es liest nur.

Zwei Wege gehen nicht, und das ist geprüft (30.12.2026): Die Trading-API antwortet auf ein fremdes Symbol mit 404 „The
wikifolio is not known“, und den eingebauten Browser von Orca weist wikifolio mit „Request Rejected“ ab. Ohne Anmeldung
antworten Portfolio und Handelshistorie mit 401.

## Schritte

1. **Starten.** Im Wurzelverzeichnis des Repos:

   ```sh
   node .claude/skills/wikifolio-lesen/abholen.mjs <symbol> [--seit JJJJ-MM-TT] [--nur portfolio,trades,kommentare]
   ```

   Das Symbol steht in der Adresse der Seite (`…/w/wffoyieldi`). Ohne `--seit` kommt die ganze Historie: bei 110 Seiten rund
   zehn Minuten, als Hintergrundlauf starten. Fertig, wenn der Befehl den Ausgabeordner nennt.
2. **Anmelden lassen**, wenn der Befehl mit „Nicht angemeldet“ endet: Das Chrome-Fenster steht dann offen. Der Nutzer meldet
   sich dort selbst an; Zugangsdaten tippt der Agent nicht ein und liest sie nicht aus `.env.local`. Danach Schritt 1
   wiederholen. Die Anmeldung bleibt im Profil `~/.cache/wikifolio-chrome-profile` (anderer Ort: `WIKIFOLIO_CHROME_PROFILE`).
3. **Prüfen**, bevor gerechnet wird: `trades.csv` reicht bis zum Erstellungsdatum des wikifolios oder bis `--seit`, und
   `portfolio.json` nennt so viele Positionen wie die Seite. Fertig, wenn beides stimmt; sonst den Lauf wiederholen, nicht mit
   einem Ausschnitt rechnen.

## Was ankommt

| Datei            | Inhalt                                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------------------------ |
| `portfolio.json` | Gesamtwert, je Position ISIN, Stückzahl, mittlerer Kaufkurs, Geld- und Briefkurs, Gewicht                    |
| `trades.json`    | Jede Ausführung, wie wikifolio sie liefert                                                                   |
| `trades.csv`     | Dasselbe als Tabelle: Zeitpunkt, ISIN, Name, Art, Kurs in EUR, Performance, Gewicht, Kapitalmaßnahme, Betrag |
| `feed.json`      | Kommentare des Traders mit Datum und Text                                                                    |

Zum Lesen der Zahlen:

- Eine Order erscheint als mehrere Teilausführungen. Zeilen desselben Titels und derselben Art innerhalb weniger Minuten
  gehören zusammen; ihr Gewicht wird addiert.
- `gewicht` ist der Anteil der Ausführung am Wert des wikifolios (0,0116 = 1,16 %), `performance` der Ertrag eines Verkaufs
  gegen den mittleren Kaufkurs.
- Dividenden und Kapitalmaßnahmen haben keine Art, sondern `kapitalmassnahme` (`Dividend`, `Split`, `SpinOff` …); bei
  Dividenden steht in `betrag` der Betrag je Stück in EUR.
- Die Kommentare reichen nur wenige Monate zurück (Ende Dezember 2026 bis Ende September 2026), die Handelshistorie bis zur
  Erstellung.

## Grenzen

- **Tempo.** Das Skript wartet vier Sekunden zwischen zwei Abrufen. Mit 0,7 Sekunden antwortete wikifolio nach 37 Seiten
  mit 429; danach wartet es drei Minuten, höchstens dreimal. Die Abstände nicht verkürzen und keine Läufe nebeneinander
  starten.
- **Ablehnung.** Bei 403, „Request Rejected“ oder einer Sicherheitsabfrage bricht das Skript ab. Dann aufhören und dem
  Nutzer berichten, nicht mit anderem Browser, Kennung oder Adresse weiterprobieren.
- **Zweck.** Die Daten gehören einem Dritten und dienen dem eigenen Vergleich: nicht committen, nicht in Berichte außerhalb
  des Repos kopieren, nicht in die Datenbank im LXC laden. Ob wikifolio automatisiertes Lesen erlaubt, ist nicht geklärt;
  der Nutzer hat es für seinen Zugang entschieden.
- **Änderungen der Seite.** Die Adressen sind keine zugesagte Schnittstelle. Liefert das Skript „kam nicht an“ oder leere
  Dateien, die Seite im Chrome öffnen, durchscrollen und die Abrufe unter `/api/` mit denen im Skript vergleichen.
