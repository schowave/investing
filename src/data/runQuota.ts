// Kontingent an Läufen (Spezifikation 6.2): Wer nicht Verwalter ist, stößt im Kalendermonat höchstens so viele Einstufungen an,
// wie sein Kontingent erlaubt; ein Lauf ist ein eingestufter Titel. Das Grundkontingent stellt der Verwalter auf der Seite
// „Abgleich“ ein, je Nutzer dauerhaft anders oder für einen Monat mehr über eine Anfrage. Gezählt wird beim Anstoßen.

import type { Database } from "./db.ts";

/** Grundkontingent je Monat, solange der Verwalter keines eingestellt hat. */
export const DEFAULT_RUN_LIMIT = 20;
/** Einstellung mit dem Grundkontingent; mit `:<Nutzer>` dahinter das dauerhafte eines Nutzers. */
export const RUN_LIMIT_SETTING = "laeufe-limit";
/** Obergrenze für eingestellte Kontingente, damit ein Tippfehler kein Budget öffnet. */
export const MAX_RUN_LIMIT = 1000;

export interface RunQuota {
  /** Kalendermonat JJJJ-MM (UTC). */
  month: string;
  /** Kontingent ohne Freigaben dieses Monats: das eigene, sonst das Grundkontingent. */
  base: number;
  /** Ob `base` ein eigenes, dauerhaft eingestelltes Kontingent ist. */
  personal: boolean;
  /** In diesem Monat zusätzlich freigegeben. */
  granted: number;
  used: number;
  remaining: number;
}

export const monthOf = (now: Date) => now.toISOString().slice(0, 7);

const parseLimit = (value: string | null) => {
  const number = value === null ? Number.NaN : Number(value);
  return Number.isInteger(number) && number >= 0 ? number : null;
};

/** Grundkontingent aller Nutzer. */
export const defaultRunLimit = (db: Database) => parseLimit(db.setting(RUN_LIMIT_SETTING)) ?? DEFAULT_RUN_LIMIT;

export function runQuota(db: Database, userId: number, now: Date = new Date()): RunQuota {
  const month = monthOf(now);
  const own = parseLimit(db.setting(`${RUN_LIMIT_SETTING}:${userId}`));
  const base = own ?? defaultRunLimit(db);
  const granted = db.grantedRuns(userId, month);
  const used = db.runsSince(userId, `${month}-01T00:00:00.000Z`);
  return { month, base, personal: own !== null, granted, used, remaining: Math.max(0, base + granted - used) };
}

/**
 * Bucht Läufe für `stockIds`, wenn das Kontingent reicht; sonst bucht es nichts und nennt den Grund. Für den Verwalter
 * bucht es nie und gelingt immer.
 */
export function chargeRuns(
  db: Database,
  who: { userId: number; admin: boolean },
  stockIds: readonly string[],
  now: Date = new Date(),
): { ok: true } | { ok: false; message: string } {
  if (who.admin) return { ok: true };
  const quota = runQuota(db, who.userId, now);
  if (stockIds.length > quota.remaining) {
    const left = quota.remaining === 0 ? "keine Läufe mehr" : `nur noch ${quota.remaining} ${quota.remaining === 1 ? "Lauf" : "Läufe"}`;
    return {
      ok: false,
      message: `Kontingent erschöpft: Du hast diesen Monat ${left}${stockIds.length > 1 ? ` für ${stockIds.length} Titel` : ""}. Mehr Läufe erfragst du auf der Seite „Konto“.`,
    };
  }
  db.recordRuns(who.userId, stockIds, now.toISOString());
  return { ok: true };
}
