// Zahlen für Menschen (Oberfläche, Hinweise der Bewertung, Protokolle der Läufe): deutsch, mit echtem Minuszeichen. Maschinen
// (SVG-Pfade, Dateien zum Wiedereinlesen) nehmen `toFixed`; `src/repo/numbers.test.ts` erlaubt es nur dort.

/**
 * Deutsche Zahl mit echtem Minuszeichen (−); was auf null gerundet wird, steht ohne Vorzeichen. `digits` Nachkommastellen,
 * mit `minDigits` darunter nur so viele wie nötig.
 */
export function germanNumber(value: number, digits: number, minDigits = digits): string {
  const text = value.toLocaleString("de-DE", { minimumFractionDigits: minDigits, maximumFractionDigits: digits });
  return /^-0(,0*)?$/.test(text) ? text.slice(1) : text.replace(/^-/, "−");
}

/** Anteil als Prozent, `0.123` → „12,3 %“. */
export function germanPercent(value: number, digits = 1): string {
  return `${germanNumber(value * 100, digits)} %`;
}

/** ISO-Datum als 20.11.2026. */
export const isoToGerman = (date: string): string => date.slice(0, 10).split("-").reverse().join(".");
