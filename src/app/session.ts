// Wer die Anwendung gerade benutzt und wessen Daten sie zeigt (ADR 0003, Spezifikation 6). Nur auf dem Server verwenden.

import { cookies, headers } from "next/headers";
import { forbidden } from "next/navigation";
import { cache } from "react";
import { ACCESS_HEADER, identify, isAdmin } from "../auth/identity.ts";
import type { Database, Portfolio, User } from "../data/db.ts";
import { database } from "./server.ts";

/** Cookie mit der Kennung des Nutzers, den ein Verwalter ansieht. */
export const VIEW_COOKIE = "ansehen";

export interface Session {
  /** Wer angemeldet ist. */
  viewer: User;
  /** Wessen Daten die Seiten zeigen: der Angemeldete selbst oder der Nutzer, den ein Verwalter ansieht. */
  user: User;
  /** Der Angemeldete ist Verwalter (`ADMIN_EMAILS`). */
  admin: boolean;
  /** Ein Verwalter sieht einen anderen Nutzer an: nur lesen. */
  viewing: boolean;
}

/** Die Sitzung der Anfrage, einmal je Anfrage geprüft; ohne gültige Anmeldung „Kein Zugang“ (403). */
export const session: () => Promise<Session> = cache(async () => {
  const identity = await identify((await headers()).get(ACCESS_HEADER));
  if ("denied" in identity) {
    console.warn(`Kein Zugang: ${identity.denied}`);
    forbidden();
  }
  const db = database();
  const admin = isAdmin(identity.email);
  const viewer = db.signIn(identity.email, admin);
  const viewed = admin ? Number((await cookies()).get(VIEW_COOKIE)?.value) : Number.NaN;
  const other = Number.isInteger(viewed) && viewed !== viewer.id ? db.user(viewed) : null;
  return { viewer, user: other ?? viewer, admin, viewing: other !== null };
});

/** Kennung des Nutzers, dessen Daten die Seite zeigt. */
export async function userId(): Promise<number> {
  return (await session()).user.id;
}

/** Für Server Actions, die Daten des Nutzers ändern: beim Ansehen „Kein Zugang“. */
export async function writer(): Promise<Session> {
  const current = await session();
  if (current.viewing) forbidden();
  return current;
}

/** Für Server Actions des Verwalters (Datenvorrat, Abgleich, Bewertungen): sonst und beim Ansehen „Kein Zugang“. */
export async function administrator(): Promise<Session> {
  const current = await writer();
  if (!current.admin) forbidden();
  return current;
}

/** Ein Portfolio des Nutzers; ein fremdes oder unbekanntes ergibt `null` (die Seite zeigt dann „nicht gefunden“). */
export async function ownPortfolio(id: number): Promise<Portfolio | null> {
  const portfolio = database().portfolio(id);
  return portfolio && portfolio.userId === (await userId()) ? portfolio : null;
}

/** Name eines Portfolios des Nutzers für Rücksprünge („Zurück zu …“); ein fremdes bleibt ohne Namen. */
export function ownPortfolioName(db: Database, id: number, user: number): string | undefined {
  const portfolio = db.portfolio(id);
  return portfolio?.userId === user ? portfolio.name : undefined;
}
