// Zugang zu Gemini, den der Einstufer (Rückflussrendite) und der Vergleich mit dem Geschäftsbericht (`reportCheck.ts`) teilen.

/**
 * Standardmodell; `GEMINI_MODEL` wählt zum Vergleich ein anderes. 3.8 Flash fand bei IMXI am 20.12.2026 mehr
 * belastbare Befunde (Abhängigkeit von einem Auszahlungspartner) als 3.6 Flash und Flash-Lite.
 */
const GEMINI_DEFAULT_MODEL = "gemini-3.8-flash";

/** Gewähltes Gemini-Modell. */
export const geminiModel = () => process.env.GEMINI_MODEL || GEMINI_DEFAULT_MODEL;
