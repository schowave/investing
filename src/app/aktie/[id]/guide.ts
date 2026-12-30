// Hilfe "Wo nachsehen?" auf der Aktienseite: wo man die Angabe für eine Eingabe findet und welcher Wert welche
// Lage bedeutet. Die Stufen der Urteilsfaktoren kommen mit ihren Werten aus `FACTOR_QUESTIONS`, damit Hilfe und
// Jev denselben Maßstab haben; hier stehen nur die deutschen Kurzfassungen.

import type { RiskFactorId } from "../../../strategies/rueckflussrendite/calc/index.ts";
import { FACTOR_QUESTIONS, type JudgedFactor } from "../../../strategies/rueckflussrendite/judgement/factors.ts";
import type { InputKey } from "../../../strategies/rueckflussrendite/valuation/valuation.ts";

export interface Guide {
  /** Wo die Angabe steht, kurz und in der Reihenfolge, in der man nachsieht. */
  sources: string[];
  /** Was ein Wert bedeutet, vom besten zum schlechtesten Fall; Wert als Anteil (0.1 = 10 %). */
  levels?: { value: number; text: string }[];
}

/** Deutsche Kurzfassung je Stufe, in der Reihenfolge von `FACTOR_QUESTIONS`. */
const LEVEL_TEXT: Record<JudgedFactor, string[]> = {
  sector: [
    "gewöhnliche Branche, Produkte ändern sich langsam, keine Subventionen",
    "schnelllebiger, aber mehrere Produkte und frühere Umbrüche überstanden",
    "schnelllebig, Marktführer werden regelmäßig verdrängt (Halbleiter, Hardware, Mode) oder auf Subventionen angewiesen",
    "im Kern ein Produkt in schnelllebiger Branche oder ohne Subventionen nicht lebensfähig",
  ],
  moat: [
    "außergewöhnlicher Vorsprung und Preissetzungsmacht über viele Jahre",
    "dauerhafter Vorteil, klar stärker als die Konkurrenz",
    "durchschnittlich, wie typische Wettbewerber",
    "schwächer als die Konkurrenz: dauerhaft niedrigere Margen oder verliert Marktanteile",
    "kein Vorteil, Preisnehmer, leicht ersetzbar",
  ],
  management: [
    "belegt hervorragend: lange gute Kapitalverwendung, Gründer oder Vorstand hoch beteiligt",
    "keine Hinweise auf schlechtes oder unredliches Management",
    "wiederholt wertvernichtende Zukäufe oder Strategiefehler",
    "Geschäfte zum Vorteil von Insidern, Sanktionen, irreführende Aussagen",
    "Verdacht auf Betrug, Bilanzmanipulation, Anklagen gegen die Führung",
  ],
  forecast: [
    "stetige Zahlen, kein bekanntes Ereignis stellt die Gewinne infrage",
    "zyklisch oder sprunghaft, aber das Niveau über einen Zyklus ist klar",
    "absehbarer Umbruch bewegt die Gewinne, aber in Grenzen",
    "Umbau mit offenem Ausgang, kurze oder gebrochene Historie",
    "künftiges Gewinnniveau nicht abschätzbar",
  ],
  dependencies: [
    "kein einzelner Kunde, Lieferant oder Rohstoff fällt ins Gewicht",
    "ein Kunde, Lieferant oder Rohstoff steht für einen großen Teil von Umsatz oder Kosten",
    "das Geschäft hängt an einem Rohstoffpreis, Kunden, Lieferanten, einer Lizenz oder Konzession",
  ],
  situation: [
    "keine Krise, gewöhnlicher Gegenwind zählt nicht",
    "Ergebnisse stark eingebrochen oder ernste Bedrohung ungeklärt",
    "Verluste, erzwungene Restrukturierung, Probleme mit Kreditauflagen oder Refinanzierung",
    "Überleben oder Kerngeschäft steht auf dem Spiel",
  ],
  financing: [
    "stark: Kernkapital mindestens 3 Punkte über der Anforderung (ohne Angabe ab 14 %), Solvenzquote ab 200 %, sonst Schulden unter dem Eigenkapital",
    "ausreichend: 1,5 bis 3 Punkte darüber (12 bis 14 %), Solvenzquote 150 bis 200 %, sonst Schulden vom Ein- bis Dreifachen des Eigenkapitals, langfristig finanziert",
    "dünn: weniger als 1,5 Punkte darüber (10 bis 12 %), Solvenzquote 120 bis 150 %, Kreditgeber mit Schulden vom Drei- bis Sechsfachen oder am Kapitalmarkt kurzfristig finanziert",
    "schwach: Kapital am Minimum, Rating unter Investment Grade, Schulden über dem Sechsfachen (außer Einlagenbank) oder Finanzierung über wenige Kreditlinien",
    "Lücke: Kapital unter der Anforderung, erzwungene Kapitalerhöhung oder Dividendenverbot, Abfluss von Einlagen",
    "auf Hilfe von außen angewiesen: Staatshilfe, Notliquidität, Rettung durch einen Eigentümer",
  ],
  returnOnCapital: [
    "Eigenkapitalrendite im Schnitt von fünf Jahren ab 15 %, kein Verlustjahr",
    "im Schnitt 10 bis 15 %",
    "im Schnitt 7 bis 10 %",
    "im Schnitt 4 bis 7 %, oder höher mit einem Verlustjahr",
    "im Schnitt unter 4 % oder negativ",
  ],
  ebitMargin: [
    "Bank: Aufwand-Ertrag-Quote unter 45 %; Versicherer: Schaden-Kosten-Quote unter 90 %; sonst Vorsteuermarge über 35 %",
    "Bank 45 bis 60 %; Versicherer 90 bis 97 %; sonst Vorsteuermarge 20 bis 35 %; Beteiligungsgesellschaften mit Bewertungsgewinnen immer hier",
    "Bank 60 bis 70 %; Versicherer 97 bis 101 %; sonst Vorsteuermarge 10 bis 20 %",
    "Bank 70 bis 80 %; Versicherer 101 bis 105 %; sonst Vorsteuermarge 5 bis 10 %",
    "Bank über 80 %; Versicherer über 105 %; sonst Vorsteuermarge unter 5 % oder negativ",
  ],
};

const SOURCES: Record<JudgedFactor, string[]> = {
  sector: [
    "Beschreibung des Geschäfts: Geschäftsbericht, beim 10-K „Item 1. Business“",
    "Frage dich: Gibt es die Produkte in zehn Jahren noch ähnlich? Lebt das Geschäft von Förderung?",
    "Ob du das Geschäft verstehst, kannst nur du beurteilen; im Zweifel Abzug",
  ],
  moat: [
    "Tabelle „Zehn Geschäftsjahre“ unten: EBIT-Marge und Kapitalrendite über Jahre hoch und stabil spricht für einen Vorteil",
    "Geschäftsbericht, Abschnitt Wettbewerb (10-K „Item 1. Business“, „Competition“)",
    "Morningstar „Economic Moat“ (none / narrow / wide) als zweite Meinung",
  ],
  management: [
    "Recherche von Jev rechts unter „Recherche lesen“",
    "Nachrichtensuche nach Firmenname plus „fraud“, „restatement“, „SEC investigation“, „Skandal“",
    "Einladung zur Hauptversammlung (in den USA „Proxy Statement“, DEF 14A): Beteiligung und Vergütung des Vorstands",
  ],
  forecast: [
    "Tabelle „Zehn Geschäftsjahre“ unten: Wie gleichmäßig laufen Gewinn und Umsatz?",
    "Geschäftsbericht, Risiken (10-K „Item 1A. Risk Factors“): Patentablauf, auslaufende Lizenz, Umbau",
    "Ausblick im Lagebericht (10-K „Item 7. MD&A“) mit früheren Ausblicken vergleichen",
  ],
  dependencies: [
    "Geschäftsbericht, Risiken (10-K „Item 1A. Risk Factors“): Großkunden, Lieferanten, Rohstoffe",
    "Segment- und Kundenangaben im Anhang: Ein Kunde über 10 % des Umsatzes muss in den USA genannt werden",
  ],
  situation: [
    "Hinweis „Lage selbst prüfen“ oben, falls angezeigt",
    "Jüngste Quartalsmeldung und Nachrichten der letzten Wochen (Investor-Relations-Seite, Nachrichtensuche)",
    "Ein gefallener Kurs allein ist keine Krise",
  ],
  // Nur bei Finanzwerten ein Urteil (Strategie 6.4).
  financing: [
    "Bank: harte Kernkapitalquote (CET1) und ihre Anforderung im Geschäfts- oder Säule-3-Bericht",
    "Versicherer: Solvenzquote (Solvency II, in den USA RBC) im Geschäftsbericht oder SFCR",
    "Übrige Finanzdienstleister: Schulden zum Eigenkapital in der Bilanz und wie sie finanziert sind; Rating",
  ],
  returnOnCapital: [
    "Tabelle „Zehn Geschäftsjahre“ unten: Gewinn zu Eigenkapital, Schnitt der letzten fünf Jahre",
    "Eigenkapitalrendite (RoE, RoTE) im Geschäftsbericht als Gegenprobe",
  ],
  ebitMargin: [
    "Bank: Aufwand-Ertrag-Quote (Cost-Income-Ratio) im Geschäftsbericht, Schnitt mehrerer Jahre",
    "Versicherer: Schaden-Kosten-Quote (Combined Ratio); Lebensversicherer und übrige: Gewinn vor Steuern zum Umsatz",
  ],
};

/** Hilfe für eine Eingabe, sofern es eine gibt. Faktoren aus Zahlen brauchen sie nur, wenn sie von Hand gesetzt werden. */
export function guideFor(key: InputKey, isJudgement: boolean): Guide | null {
  if (key === "payoutLevel")
    return {
      sources: [
        "Ausgangspunkt ist der Vorschlag; die Herleitung steht rechts unter „Herleitung der Vorschläge“",
        "Angekündigte Dividende fürs kommende Jahr: Investor-Relations-Seite oder Dividendenkalender",
        "Netto-Rückkäufe: Programm aus der letzten Ergebnismeldung, je Aktie gerechnet, abzüglich neu ausgegebener Aktien",
        "Obergrenze: Cashflow je Aktie aus der Kapitalflussrechnung, abzüglich Aktienvergütung; bei schwankendem Gewinn der Median über bis zu zehn Jahre",
      ],
    };
  if (key === "growth")
    return {
      sources: [
        "Rechts unter „Herleitung der Vorschläge“: Wachstum von Gewinn und Umsatz, die Grenze aus Einbehaltung",
        "Tabelle „Zehn Geschäftsjahre“: Wie hat sich Gewinn je Aktie entwickelt?",
        "Ausblick des Unternehmens (Ergebnismeldung, 10-K „Item 7. MD&A“) und Analystenschätzungen als Gegenprobe",
        "Vorsichtig ansetzen: Der Wert gilt nur zu Beginn und schmilzt dann ab",
      ],
    };
  if (!key.startsWith("risk.") || !isJudgement) return null;
  const factorId = key.slice("risk.".length) as RiskFactorId;
  if (factorId in FACTOR_QUESTIONS) {
    const judged = factorId as JudgedFactor;
    return {
      sources: SOURCES[judged],
      levels: FACTOR_QUESTIONS[judged].levels.map((level, index) => ({ value: level.value, text: LEVEL_TEXT[judged][index]! })),
    };
  }
  return null;
}
