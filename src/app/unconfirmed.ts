// Titel, die nur mangels bestätigter Daten nicht gekauft werden (Spezifikation 4.3), in der Liste, aus der man kommt: Wer einen
// bestätigt, kommt gleich zum nächsten.

import { dataStatus } from "../data/dataStatus.ts";
import type { Database } from "../data/db.ts";
import { loadPortfolio } from "../portfolio/portfolioRun.ts";
import type { ScoreCache } from "../strategies/index.ts";
import { PORTFOLIOS } from "./origin.ts";

/** Gesperrte Titel eines Portfolios oder, aus der Übersicht, aller eigenen; `null`, wenn `von` keine Seite eines Portfolios ist. */
export function blockedFrom(db: Database, von: string, user: number, date: string): string[] | null {
  if (von !== PORTFOLIOS && !von.startsWith(`${PORTFOLIOS}/`)) return null;
  const cache: ScoreCache = new Map();
  const portfolios = db
    .portfolios(user)
    .filter((portfolio) => portfolio.source !== "muster" && (von === PORTFOLIOS || von === `${PORTFOLIOS}/${portfolio.id}`));
  return [...new Set(portfolios.flatMap((portfolio) => loadPortfolio(db, portfolio, date, cache).view.unconfirmed))];
}

/** Nächster Titel nach `stockId` (am Ende wieder von vorn), den jemand bestätigen kann: noch offen und ohne ungeklärten Split. */
export function nextToConfirm(db: Database, ids: readonly string[], stockId: string, date: string): string | null {
  const position = ids.indexOf(stockId);
  const order = [...ids.slice(position + 1), ...ids.slice(0, Math.max(0, position))];
  return (
    order.find((id) => {
      const stock = db.stock(id);
      if (!stock) return false;
      const { state, findings } = dataStatus(db, stock, date);
      return state !== "bestätigt" && !findings.some((finding) => finding.key === "split");
    }) ?? null
  );
}
