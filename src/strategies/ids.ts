// Kennungen der Strategien in der Reihenfolge von `STRATEGIES` (index.ts), ohne deren Code: Der Proxy (src/proxy.ts) prüft
// damit eine Kennung aus der Adresse, ohne die Rechnung aller Strategien zu laden. Ein Test hält beide Listen gleich.

export const STRATEGY_IDS: readonly string[] = ["rueckflussrendite", "dividendenrendite"];
