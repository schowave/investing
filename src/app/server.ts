// Datenbankzugriff der Oberfläche. Nur auf dem Server verwenden.

import { join } from "node:path";
import { cookies } from "next/headers";
import { cache } from "react";
import { Credentials } from "../data/credentials.ts";
import { Database } from "../data/db.ts";
import { recordGeminiCalls } from "../data/gemini.ts";
import { STRATEGIES, type Strategy, strategyById } from "../strategies/index.ts";
import { type Ranking, rankWatchlist } from "../strategies/rueckflussrendite/valuation/ranking.ts";
import { userId } from "./session.ts";
import { STRATEGY_COOKIE } from "./strategyChoice.ts";

const holder = globalThis as { investingDb?: Database };

/**
 * Eine Verbindung je Serverprozess. Im Entwicklungsmodus lädt Next.js geänderten Code neu; eine Verbindung aus
 * dem alten Code kennt neue Methoden und Tabellen nicht und wird dann ersetzt.
 */
export function database(): Database {
  if (!(holder.investingDb instanceof Database)) {
    try {
      (holder.investingDb as { close?: () => void } | undefined)?.close?.();
    } catch {
      // Die alte Verbindung war schon geschlossen.
    }
    // turbopackIgnore: Ohne den Hinweis verfolgt Turbopack die Datei als Abhängigkeit. Jeder Lesezugriff ändert die
    // WAL-Dateien daneben, und der Entwicklungsserver lädt die Seite dann endlos neu.
    holder.investingDb = new Database(
      process.env.INVESTING_DB ?? join(/*turbopackIgnore: true*/ process.cwd(), "data", "investing.sqlite"),
    );
    recordGeminiCalls(holder.investingDb);
  }
  return holder.investingDb;
}

/** Die gewählte Strategie: aus der Adresse, wenn es sie gibt, sonst die gemerkte (strategyChoice.ts), sonst die erste. */
export async function chosenStrategy(param?: string): Promise<Strategy> {
  return STRATEGIES.find((s) => s.id === param) ?? strategyById((await cookies()).get(STRATEGY_COOKIE)?.value);
}

/** Zugangsdaten der Nutzer bei comdirect und wikifolio (verschlüsselt, ADR 0003). */
export const credentials = () => new Credentials(database());

export const today = () => new Date().toISOString().slice(0, 10);

/** Rangliste der Watchlist des Nutzers, einmal je Anfrage gerechnet: Layout (Zähler) und Seite teilen sie sich. */
export const watchlistRanking: () => Promise<Ranking> = cache(async () => {
  return rankWatchlist(database(), today(), await userId());
});
