"use server";

// Server Actions der Seiten „Konto“ und „Nutzer“ (ADR 0003, Spezifikation 6).

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { rotateBackup } from "../data/backup.ts";
import { BROKERS, CredentialsError } from "../data/credentials.ts";
import { FIRST_USER_ID } from "../data/db.ts";
import { MAX_RUN_LIMIT, monthOf, RUN_LIMIT_SETTING } from "../data/runQuota.ts";
import { notify } from "../notify/ntfy.ts";
import { credentials, database, today } from "./server.ts";
import { administrator, session, VIEW_COOKIE, writer } from "./session.ts";

const UserId = z.coerce.number().int().positive();
const Broker = z.enum(BROKERS);
const Name = z.string().trim().min(1, "Bitte einen Namen angeben.").max(60, "Der Name ist zu lang, höchstens 60 Zeichen.");

/** Ändert den eigenen Namen (steht an den Rückmeldungen zu Szenarien). */
export async function renameSelf(form: FormData): Promise<void> {
  const { user } = await writer();
  const name = Name.safeParse(form.get("name"));
  if (!name.success) redirect(`/konto?fehler=${encodeURIComponent(name.error.issues[0]!.message)}`);
  database().renameUser(user.id, name.data);
  revalidatePath("/", "layout");
  redirect("/konto?gespeichert=1");
}

/** Der Verwalter sieht einen Nutzer an: nur lesen, protokolliert (Seite „Konto“ des Nutzers). */
export async function viewAs(id: number): Promise<void> {
  const { viewer } = await administrator();
  const target = UserId.safeParse(id);
  const user = target.success ? database().user(target.data) : null;
  if (!user || user.id === viewer.id) redirect("/nutzer");
  database().logUserView(user.id, viewer.id);
  // Sitzungs-Cookie: Das Ansehen endet spätestens mit dem Browser.
  (await cookies()).set(VIEW_COOKIE, String(user.id), { path: "/", sameSite: "lax", httpOnly: true, secure: true });
  revalidatePath("/", "layout");
  redirect("/");
}

/** Beendet das Ansehen; geht auch ohne Verwalterrechte, damit niemand im Ansehen hängen bleibt. */
export async function stopViewing(): Promise<void> {
  await session();
  (await cookies()).delete(VIEW_COOKIE);
  revalidatePath("/", "layout");
  redirect("/nutzer");
}

/**
 * Löscht einen Nutzer mit seinen Portfolios, Watchlists und Depots, nach einer Sicherung neben der Datenbank. Den ersten Nutzer
 * (Daten aus der Zeit vor den Nutzern) und sich selbst löscht der Verwalter nicht.
 */
export async function deleteUser(id: number, form: FormData): Promise<void> {
  const { viewer } = await administrator();
  const target = UserId.safeParse(id);
  const db = database();
  const user = target.success ? db.user(target.data) : null;
  if (!user) redirect("/nutzer");
  if (user.id === viewer.id || user.id === FIRST_USER_ID)
    redirect(`/nutzer?fehler=${encodeURIComponent("Den ersten Nutzer und dich selbst löschst du hier nicht.")}`);
  if (form.get("bestaetigt") !== "on") redirect(`/nutzer?fehler=${encodeURIComponent("Bitte das Löschen bestätigen.")}`);
  // Dieselbe Sicherung wie vor dem Abgleich (`data/backups`, im LXC `INVESTING_BACKUPS`).
  rotateBackup(db, process.env.INVESTING_BACKUPS ?? "data/backups", today());
  db.deleteUser(user.id);
  revalidatePath("/nutzer");
  redirect(`/nutzer?geloescht=${encodeURIComponent(user.name)}`);
}

/**
 * Speichert die eigenen Zugangsdaten bei einem Broker, verschlüsselt (Spezifikation 6.1). Werte erscheinen nie in einer
 * Meldung oder Adresse; ein Fehler nennt nur das Feld.
 */
export async function saveCredentials(broker: string, form: FormData): Promise<void> {
  const { user } = await writer();
  const which = Broker.safeParse(broker);
  if (!which.success) redirect("/konto");
  const input = Object.fromEntries([...form.entries()].filter(([key]) => !key.startsWith("$")));
  try {
    credentials().save(user.id, which.data, input);
  } catch (error) {
    const reason = error instanceof CredentialsError ? error.message : "Die Zugangsdaten ließen sich nicht speichern.";
    redirect(`/konto?fehler=${encodeURIComponent(reason)}#zugaenge`);
  }
  revalidatePath("/", "layout");
  redirect(`/konto?gespeichert=${which.data}#zugaenge`);
}

/** Entfernt die eigenen Zugangsdaten bei einem Broker. */
export async function removeCredentials(broker: string): Promise<void> {
  const { user } = await writer();
  const which = Broker.safeParse(broker);
  if (!which.success) redirect("/konto");
  credentials().remove(user.id, which.data);
  revalidatePath("/", "layout");
  redirect(`/konto?entfernt=${which.data}#zugaenge`);
}

/** Der Verwalter entfernt die Zugangsdaten eines Nutzers (etwa wenn sie nicht mehr stimmen); lesen kann er sie nicht. */
export async function removeUserCredentials(id: number, broker: string): Promise<void> {
  await administrator();
  const target = UserId.safeParse(id);
  const which = Broker.safeParse(broker);
  const user = target.success ? database().user(target.data) : null;
  if (!user || !which.success) redirect("/nutzer");
  credentials().remove(user.id, which.data);
  revalidatePath("/nutzer");
  redirect(`/nutzer?entfernt=${encodeURIComponent(`${which.data} von ${user.name}`)}`);
}

// --- Kontingent an Läufen (Spezifikation 6.2) ---------------------------------------------------------------------

const Reason = z.string().trim().max(500, "Die Begründung ist zu lang, höchstens 500 Zeichen.");
const Limit = z.coerce
  .number()
  .int("Bitte eine ganze Zahl angeben.")
  .min(0, "Das Kontingent kann nicht negativ sein.")
  .max(MAX_RUN_LIMIT, `Höchstens ${MAX_RUN_LIMIT} Läufe im Monat.`);
const Decision = z.enum(["plus10", "plus20", "dauerhaft", "ablehnen"]);

/** Adresse der Anwendung, wie der Browser sie aufgerufen hat (hinter Cloudflare die öffentliche); für den Link in ntfy. */
async function appOrigin(): Promise<string | undefined> {
  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host");
  if (!host || !/^[a-z0-9.-]+(?::\d+)?$/i.test(host)) return undefined;
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(host);
  return `${local ? "http" : "https"}://${host}`;
}

/** Ein Nutzer bittet um mehr Läufe; der Verwalter bekommt eine Aufgabe auf der Seite „Abgleich“ und, falls eingerichtet, ntfy. */
export async function requestMoreRuns(form: FormData): Promise<void> {
  const { user, admin } = await writer();
  if (admin) redirect("/konto#laeufe");
  const reason = Reason.safeParse(form.get("begruendung") ?? "");
  if (!reason.success) redirect(`/konto?fehler=${encodeURIComponent(reason.error.issues[0]!.message)}#laeufe`);
  const db = database();
  const open = db.runRequests({ userId: user.id, open: true, limit: 1 })[0];
  if (open) redirect(`/konto?fehler=${encodeURIComponent("Deine letzte Anfrage ist noch offen.")}#laeufe`);
  db.addRunRequest(user.id, reason.data);
  const origin = await appOrigin();
  const waiting = db.runRequests({ open: true }).length;
  await notify({
    title: "investing: Anfrage nach mehr Läufen",
    message: waiting === 1 ? "Eine Anfrage wartet auf dich." : `${waiting} Anfragen warten auf dich.`,
    ...(origin ? { click: `${origin}/abgleich#laeufe` } : {}),
  });
  revalidatePath("/", "layout");
  redirect("/konto?angefragt=1#laeufe");
}

/** Der Verwalter entscheidet eine Anfrage: +10 oder +20 diesen Monat, dauerhaft anderes Kontingent oder ablehnen. */
export async function decideRunRequest(id: number, form: FormData): Promise<void> {
  await administrator();
  const db = database();
  const request = UserId.safeParse(id).success ? db.runRequest(id) : null;
  const decision = Decision.safeParse(form.get("entscheidung"));
  if (!request || request.status !== "offen" || !decision.success) redirect("/abgleich#laeufe");
  const month = monthOf(new Date());
  if (decision.data === "dauerhaft") {
    const limit = Limit.safeParse(form.get("limit"));
    if (!limit.success) redirect(`/abgleich?fehler=${encodeURIComponent(limit.error.issues[0]!.message)}#laeufe`);
    db.setSetting(`${RUN_LIMIT_SETTING}:${request.userId}`, String(limit.data));
    db.decideRunRequest(request.id, { status: "freigegeben", newLimit: limit.data, month });
  } else if (decision.data === "ablehnen") {
    db.decideRunRequest(request.id, { status: "abgelehnt", month });
  } else {
    db.decideRunRequest(request.id, { status: "freigegeben", granted: decision.data === "plus10" ? 10 : 20, month });
  }
  revalidatePath("/", "layout");
  redirect("/abgleich?entschieden=1#laeufe");
}

/** Grundkontingent aller Nutzer, die kein eigenes haben. */
export async function setDefaultRunLimit(form: FormData): Promise<void> {
  await administrator();
  const limit = Limit.safeParse(form.get("limit"));
  if (!limit.success) redirect(`/abgleich?fehler=${encodeURIComponent(limit.error.issues[0]!.message)}#laeufe`);
  database().setSetting(RUN_LIMIT_SETTING, String(limit.data));
  revalidatePath("/abgleich");
  redirect("/abgleich?gespeichert=1#laeufe");
}
