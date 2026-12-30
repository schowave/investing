// Woran man die Abschnitte der Recherche erkennt. Die Nummer zählt, nicht der Name: Bis zum 30.12.2026 schrieben die Modelle
// englisch („1. Industry“), seither deutsch („1. Branche“).

/** Nach „7. “ folgt ein Monat: ein deutsches Datum am Zeilenanfang, kein Abschnitt. */
export const NOT_A_DATE = "(?!(?:Jan|Feb|M[äa]r|Apr|Mai|Jun|Jul|Aug|Sep|Okt|Nov|Dez)[a-zä]*\\b)";

/** Zeile, mit der ein Abschnitt beginnt, in jeder Schreibweise der Modelle; `number` für einen bestimmten, sonst irgendeiner. */
export const sectionStart = (number?: number): RegExp => new RegExp(`^\\s*(?:#+\\s*)?\\**${number ?? "[1-9]"}\\.\\s+${NOT_A_DATE}`, "m");
