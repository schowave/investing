// Was ist neu (Seite /neu, Menü oben rechts): Neuerungen, wie ein Nutzer sie merkt, die neueste zuerst. Von Hand gepflegt,
// kurz und ohne Technik; Commit-Nachrichten taugen dafür nicht. Einträge nur für den Verwalter tragen `admin`.

export interface NewsEntry {
  /** Tag der Auslieferung (YYYY-MM-DD). */
  date: string;
  title: string;
  text: string;
  /** Nur für den Verwalter sichtbar. */
  admin?: boolean;
}

export const NEWS: readonly NewsEntry[] = [
  {
    date: "2026-12-31",
    title: "Drei Urteile statt sechs",
    text: "Beim Bewerten nach Rückflussrendite beurteilst du nur noch Branche, Management und wie sicher die künftigen Gewinne sind. Bisherige Bewertungen sind umgerechnet; die früheren Einzelwerte bleiben gespeichert. Wettbewerbsvorteile und gutes Management geben keinen Bonus mehr.",
  },
  {
    date: "2026-12-31",
    title: "Sprachmodelle selbst wählen",
    text: "Unter „Einstellungen“ (Menü oben rechts) wählst du je Aufgabe das Modell, für Recherche und Einstufen auch Claude, und hinterlegst die Schlüssel von Anthropic und Google. Die Änderung gilt sofort.",
    admin: true,
  },
  {
    date: "2026-12-30",
    title: "Menü am Rechner, alles Wichtige auf einen Blick",
    text: "Am Rechner gibt es oben ein richtiges Menü mit deinen Portfolios, ihren offenen Vorschlägen und der Wahl der Strategie. „Portfolios“ zeigt die Vorschläge aller Portfolios mit ihren Knöpfen. Ein Portfolio hat jetzt Reiter, und beim Bewerten einer Aktie stehen die Zahlen gleich daneben, am Telefon hinter „Zahlen“.",
  },
  {
    date: "2026-12-30",
    title: "Jahresabschlüsse aktualisieren sich von selbst",
    text: "Neue Jahresabschlüsse kommen jetzt nachts von selbst: für Titel in deinen Portfolios und auf den Watchlists etwa einmal je Woche, für den Datenvorrat etwa einmal im Monat. Zahlen aus einem Geschäftsbericht oder per CSV bleiben dabei stehen.",
  },
  {
    date: "2026-12-29",
    title: "Wikifolio abgleichen mit Fortschritt",
    text: "Nach „Jetzt abgleichen“ siehst du im Portfolio, wie weit der Abgleich ist; Bestand und Vorschläge aktualisieren sich danach von selbst. Positionen werden auch dann erkannt, wenn beim Titel noch keine ISIN gespeichert war, und „Titel aufnehmen“ legt solche Titel nicht mehr doppelt an.",
  },
  {
    date: "2026-12-29",
    title: "Portfolios in der Übersicht löschen",
    text: "In der Liste „Portfolios“ löschst du ein Portfolio direkt in seiner Zeile, nach einer Bestätigung. Bei der Bank und bei wikifolio ändert das nichts.",
  },
  {
    date: "2026-12-29",
    title: "Vom Vorschlag zur Order",
    text: "Tippst du unter „Zu tun“ auf eine Zeile, siehst du ISIN und Stückzahl zum Kopieren, Kurs, Gebühr und Gewinn. „Ausgeführt“ trägt die Order in deinen Bestand ein, „Übergehen“ blendet den Vorschlag aus; beides nimmst du mit einem Klick zurück. Vorschläge unter 1.000 € stehen eingeklappt, bei Wikifolios nicht. An „Portfolios“ steht, wie viele Vorschläge offen sind.",
  },
  {
    date: "2026-12-29",
    title: "Dividenden im Blick",
    text: "Jedes Portfolio zeigt, welche Dividenden in den nächsten zwölf Monaten zu erwarten sind. Wird eine gekürzt oder bleibt sie aus, steht es auf der Aktienseite und im Portfolio. „Neu seit …“ nennt, was sich am Ziel in der letzten Woche geändert hat.",
  },
  {
    date: "2026-12-29",
    title: "Nachricht aufs Telefon, Titel wünschen",
    text: "Unter „Konto“ schaltest du eine Nachricht ein, die nach dem nächtlichen Abgleich kommt, wenn etwas Neues zu tun ist. Fehlt ein Titel im Datenvorrat, wünschst du ihn dir direkt aus der Suche.",
  },
  {
    date: "2026-12-29",
    title: "Warnung, wenn der Abgleich ausfällt",
    text: "Bricht der nächtliche Abgleich ab, fehlen viele Kurse oder läuft er gar nicht, bekommst du eine Nachricht über ntfy. Gewünschte Titel der Nutzer stehen auf der Seite „Abgleich“.",
    admin: true,
  },
  {
    date: "2026-12-29",
    title: "Dividenden bleiben aktuell, Vorschläge vorsichtiger",
    text: "Dividenden und Splits deiner Titel lädt der nächtliche Abgleich jetzt etwa einmal in der Woche nach. Passen Zahlen und Kurs nicht zusammen, wird ein Titel nicht mehr zum Kauf vorgeschlagen; hältst du ihn, bleibt er stehen und unter „Zu tun“ steht „Zahlen prüfen“. Solche Positionen belegen ihren Anteil, damit die Käufe nie mehr kosten, als Geld da ist.",
  },
  {
    date: "2026-12-29",
    title: "Aus dem Datenvorrat bewerten",
    text: "Die Aktienseite springt beim Wechsel der Reiter nicht mehr in die andere Strategie. Titel aus dem Datenvorrat bewertest du mit einem Klick, auch aus der Ansicht der Dividendenrendite, und „Speichern, weiter“ führt zum nächsten der Liste. Vorheriger und Nächster laufen über das Seitenende hinaus und bleiben stehen, wo du warst, wenn du einen Titel aufnimmst.",
  },
  {
    date: "2026-12-21",
    title: "Portfolios rechnen genauer",
    text: "Mit Fonds, ETF oder Anleihen im Depot schlägt das Zielportfolio nur noch so viele Käufe vor, wie Geld da ist. Ein Split verfälscht den Verlauf nicht mehr, ein offensichtlich falscher Kurs zählt nicht als Gewinn, und der Verlauf beginnt auch dann mit der Rückrechnung, wenn das Portfolio zuerst leer gespeichert wurde. Die Übernahme aus der comdirect meldet Aktien, deren Wert stark vom Kurswert der Bank abweicht.",
  },
  {
    date: "2026-12-21",
    title: "Am iPhone besser zu bedienen",
    text: "Eingabefelder vergrößern die Seite beim Antippen nicht mehr, Knöpfe und Kästchen sind leichter zu treffen, Minuszeichen und Zahlen stehen überall gleich. Springt ein Kurs ohne Split auf ein Vielfaches, warnen Aktienseite und Abgleich.",
  },
  {
    date: "2026-12-21",
    title: "Weniger Text",
    text: "Alle Seiten sind aufgeräumt: kürzere Hinweise und Knöpfe, Erklärungen hinter dem Fragezeichen der jeweiligen Karte.",
  },
  {
    date: "2026-12-21",
    title: "Verlauf der Portfolios",
    text: "Jedes Portfolio zeigt jetzt seinen Verlauf wie eine Aktie: Wert oder Performance über einen Monat bis fünf Jahre, mit Gewinn und Verlust, Dividenden, größtem Rückgang, einem Weltindex zum Vergleich und dem Beitrag jeder Aktie. Vor dem ersten gespeicherten Tag ist die Linie gestrichelt zurückgerechnet. Mit dem Einstand (aus der comdirect oder in „Bestand pflegen“ eingetragen) siehst du auch den Gewinn seit Kauf.",
  },
  {
    date: "2026-12-21",
    title: "Seiten aktualisieren sich selbst",
    text: "Nach „Daten aktualisieren“, „Vorschläge holen“ oder dem Einstufen bleibt die Seite, wo du warst, statt nach oben zu springen. Solange der Lauf geht, zeigt sie es; sind die neuen Daten da, tauscht sie die Werte von selbst aus und meldet es unten.",
  },
  {
    date: "2026-12-21",
    title: "Tabellen am iPhone",
    text: "Portfolios, Abgleich, Nutzer, Aktienseite und die übrigen Tabellen zeigen am Telefon flache Zeilen: Der Name bleibt links stehen, die Werte daneben brechen nicht mehr um und lassen sich seitlich schieben.",
  },
  {
    date: "2026-12-21",
    title: "Vom Home-Bildschirm ohne Safari-Leisten",
    text: "Auf dem iPhone blieb die App nicht immer bei sich: Manche Seiten öffneten mit Adresszeile, X und Leiste unten. Einmal neu zum Home-Bildschirm hinzufügen (in Safari öffnen, Teilen, „Zum Home-Bildschirm“), dann gehört die ganze Anwendung dazu.",
  },
  {
    date: "2026-12-21",
    title: "Menü oben rechts und „Was ist neu“",
    text: "Strategiewahl, Abgleich, Konto und diese Seite liegen jetzt hinter dem Personensymbol oben rechts; welche Strategie gilt, steht unter dem Namen der Anwendung. Am Telefon öffnet die Lupe nur noch die Suche. Ein Punkt am Symbol zeigt Neues oder laufende Läufe.",
  },
  {
    date: "2026-12-21",
    title: "Abschlüsse aus dem Geschäftsbericht",
    text: "Für Titel ohne Abschlüsse liest Gemini einen Geschäftsbericht (Adresse oder PDF) und schlägt die Jahreszeilen mit Fundstelle vor. Gespeichert wird erst, was du geprüft hast. Auf der Aktienseite im Reiter „Zahlen“.",
    admin: true,
  },
  {
    date: "2026-12-21",
    title: "Selbst einstufen, 20 Läufe im Monat",
    text: "Vorschläge für die Urteilsfaktoren holst du jetzt selbst, auf der Aktienseite und auf der Watchlist. Jeder Titel kostet einen Lauf; mehr fragst du auf der Seite „Konto“ an.",
  },
  {
    date: "2026-12-21",
    title: "Eigene Werte",
    text: "Annahmen und Urteilsfaktoren einer Bewertung kannst du für dich übersteuern. Sie gelten in deiner Watchlist, auf deiner Aktienseite und in deinen Portfolios, stehen markiert neben dem gemeinsamen Wert und lassen sich zurücksetzen.",
  },
  {
    date: "2026-12-21",
    title: "Zugangsdaten auf der Seite „Konto“",
    text: "Die Schlüssel für comdirect und wikifolio hinterlegt jeder selbst, verschlüsselt gespeichert. Abgerufen wird mit den Daten dessen, dem das Portfolio gehört.",
  },
  {
    date: "2026-12-21",
    title: "Eigene Watchlists und Portfolios",
    text: "Jeder Nutzer hat seine eigene Watchlist je Strategie und seine eigenen Portfolios. Die Bewertungen der Titel sind gemeinsam.",
  },
  {
    date: "2026-12-21",
    title: "Kurse von Yahoo Finance",
    text: "Titel, die der bisherige Anbieter nicht führt, etwa aus Japan, Hongkong oder Indien, bekommen ihre Kurse von Yahoo Finance.",
  },
];

/** Einträge, die ein Nutzer sieht. */
export function visibleNews(admin: boolean, entries: readonly NewsEntry[] = NEWS): NewsEntry[] {
  return entries.filter((entry) => admin || !entry.admin);
}

/**
 * Wie viele Einträge neu sind: jünger als der zuletzt gesehene Tag; wer die Seite nie geöffnet hat, zählt ab dem Tag, an dem er
 * angelegt wurde, damit ein neuer Nutzer nicht die ganze Liste als neu sieht.
 */
export function unreadNews(entries: readonly NewsEntry[], seen: string | null, createdAt: string): number {
  const since = seen ?? createdAt.slice(0, 10);
  return entries.filter((entry) => (seen === null ? entry.date >= since : entry.date > since)).length;
}

/** Einstellung mit dem zuletzt gesehenen Tag je Nutzer. */
export const newsSeenSetting = (userId: number) => `neu-gesehen:${userId}`;
