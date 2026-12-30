// Der Arbeitsalltag in Zahlen: jeder Handgriff eines Handelstags mit seiner Grenze an Klicks (von der Watchlist an) und an
// Bildschirmen zum Scrollen. Gemessen von `scripts/ui-workday.ts` (`mise run ui:alltag`), beschrieben in SZENARIEN.md daneben.

/** Namen der Portfolios, die die Prüfung in ihrer Kopie der Datenbank anlegt. */
export const PORTFOLIOS = { depot: "Alltag Depot", wikifolio: "Alltag Wikifolio" } as const;

export interface Handle {
  id: string;
  title: string;
  /** Woran die Prüfung ihn erkennt: CSS und Text. */
  selector: string;
  text: string;
  /** Nur in diesem Portfolio. */
  portfolio?: string;
  /** Der Handgriff ist ein Klick auf das Element, nicht nur sein Anblick. */
  press: boolean;
  /** Höchstens so viele Klicks von der Watchlist, der letzte eingeschlossen, am Rechner und am Telefon. */
  clicks: number;
  clicksPhone: number;
  /** Höchstens so viele Bildschirme scrollen, am Rechner und am Telefon. */
  screens: number;
  screensPhone: number;
}

const see = (
  id: string,
  title: string,
  selector: string,
  text: string,
  clicks: number,
  screens: number,
  screensPhone: number,
  portfolio?: string,
  clicksPhone = clicks,
): Handle => ({
  id,
  title,
  selector,
  text,
  press: false,
  clicks,
  clicksPhone,
  screens,
  screensPhone,
  ...(portfolio ? { portfolio } : {}),
});
const act = (
  id: string,
  title: string,
  selector: string,
  text: string,
  clicks: number,
  screens: number,
  screensPhone: number,
  portfolio?: string,
): Handle => ({ ...see(id, title, selector, text, clicks, screens, screensPhone, portfolio), press: true });

/** Alles, was an einem Handelstag anfällt, in der Reihenfolge des Tages; gezählt wird von der Watchlist an. */
export const DAILY: readonly Handle[] = [
  see("nacht", "Von wann sind die Kurse?", "p,div.figure", "Kurse vom.*\\d{4}", 0, 0, 0),
  act("abgleich", "Kurse sofort abgleichen", "button", "^Kurse abgleichen$", 2, 0, 0),
  act("bewerten", "Den nächsten offenen Titel bewerten", "a", "bewerten$", 1, 1, 2),
  act("einstufen", "Alle offenen Titel einstufen lassen", "button", "offenen? .*einstufen$", 1, 0, 1),
  see("zahlen", "Zahlen neben der Bewertung sehen", "#zahlen-daneben td", "^Gewinn je Aktie$", 1, 0, 0, undefined, 2),
  act("speichern", "Speichern und weiter zum nächsten", "button", "^Speichern, weiter", 2, 0, 0),
  see("orders-wikifolio", "Vorschläge im Wikifolio lesen", "details.order > summary", "Kaufen|Verkaufen", 1, 0, 1, PORTFOLIOS.wikifolio),
  act("aufgeben", "Alle Orders bei wikifolio aufgeben", "button", "Orders? bei wikifolio aufgeben$", 2, 1, 2, PORTFOLIOS.wikifolio),
  act("wikifolio", "Wikifolio abgleichen", "button", "^Bestand abgleichen$", 2, 0, 1, PORTFOLIOS.wikifolio),
  see("orders-depot", "Vorschläge im Depot lesen", "details.order > summary", "Kaufen|Verkaufen", 1, 0, 1, PORTFOLIOS.depot),
  act("ausgefuehrt", "Order im Depot als ausgeführt buchen", "button", "^Ausgeführt$", 3, 0, 1, PORTFOLIOS.depot),
  act("uebergehen", "Vorschlag übergehen", "button", "^Übergehen$", 3, 0, 1, PORTFOLIOS.depot),
  act("comdirect", "Bestand aus der comdirect holen", "a", "^Aus comdirect übernehmen$", 2, 0, 1, PORTFOLIOS.depot),
  see("kandidaten-stand", "Was brachte die Kandidatensuche?", "form.desk-foot .meta", "auf die Watchlist genommen", 1, 1, 2),
  act("kandidaten", "Neue Kandidaten suchen lassen", "button", "^Kandidaten suchen$", 2, 1, 2, PORTFOLIOS.wikifolio),
];

/** Alle Handgriffe zusammen, jeder von der Watchlist aus gezählt. */
export const MAX_DAILY_CLICKS = 25;
/** Auf so vielen Seiten findet der Alltag statt: Watchlist, Bewertung, Portfolios (am Telefon steht der Abgleich im Menü darüber). */
export const MAX_DAILY_PAGES = 3;

/** Kürzester Weg zu einem Handgriff. */
export interface Way {
  clicks: number;
  screens: number;
  path: readonly string[];
}

/** Was an einem Weg zu lang ist; `null`, wenn er passt. */
export function overBudget(handle: Handle, way: Way | undefined, phone: boolean): string | null {
  if (!way) return "nicht gefunden";
  const clicks = phone ? handle.clicksPhone : handle.clicks;
  if (way.clicks > clicks) return `${way.clicks} Klicks statt höchstens ${clicks}`;
  const screens = phone ? handle.screensPhone : handle.screens;
  return way.screens > screens ? `${way.screens} Bildschirme scrollen statt höchstens ${screens}` : null;
}
