"use server";

// Server Actions für „Zu tun“ auf der Portfolio-Seite (Spezifikation 6.4): Auftrag ausgeführt, übergangen, zurückgenommen.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Portfolio } from "../data/db.ts";
import { syncsFromWikifolio } from "../data/wikifolio.ts";
import { BookingError, bookExecution, skipOrder, undoOrder } from "../portfolio/orderBooking.ts";
import { credentials, database } from "./server.ts";
import { ownPortfolio, writer } from "./session.ts";

const Action = z.enum(["kaufen", "verkaufen"]);
const decimal = (label: string) =>
  z
    .string()
    .trim()
    .transform((text) => (text === "" ? Number.NaN : Number(text.replace(",", "."))))
    .refine((value) => Number.isFinite(value), `${label}: bitte eine Zahl eintragen.`);
const Execution = z.object({
  shares: decimal("Stück").refine((v) => v > 0 && v < 1e9, "Stück: bitte mehr als 0 eintragen."),
  price: decimal("Kurs").refine((v) => v > 0 && v < 1e9, "Kurs: bitte mehr als 0 eintragen."),
  fee: z
    .string()
    .trim()
    .transform((text) => (text === "" ? "0" : text))
    .pipe(decimal("Gebühr").refine((v) => v >= 0 && v < 1e6, "Gebühr: bitte eine Zahl ab 0 eintragen.")),
  before: decimal("Bestand").refine((v) => v >= 0),
});
const Note = z.string().trim().max(200, "Der Grund ist zu lang, höchstens 200 Zeichen.");

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};
const page = (id: number) => `/portfolio/${id}`;
const failed = (id: number, message: string): never => redirect(`${page(id)}?fehler=${encodeURIComponent(message)}`);

async function orderPortfolio(id: number): Promise<Portfolio> {
  await writer();
  const portfolio = await ownPortfolio(id);
  if (!portfolio) redirect("/portfolio");
  if (portfolio.source === "muster") failed(id, "Ein Musterportfolio setzt die Vorschläge selbst um.");
  return portfolio;
}

/** Führt eine Buchung aus; ein Grund, aus dem sie nicht geht, steht danach auf der Seite. */
function attempt(id: number, work: () => void): void {
  let problem: string | null = null;
  try {
    work();
  } catch (error) {
    if (!(error instanceof BookingError)) throw error;
    problem = error.message;
  }
  if (problem !== null) failed(id, problem);
  // Der Zähler an „Portfolios“ steht im Layout.
  revalidatePath("/", "layout");
}

/** „Ausgeführt“: bucht Stückzahl, Barbestand und Einstand. */
export async function executeOrder(id: number, stockId: string, action: string, form: FormData): Promise<void> {
  const portfolio = await orderPortfolio(id);
  if (syncsFromWikifolio(portfolio, credentials().status(portfolio.userId).wikifolio !== null))
    failed(id, "Der Bestand kommt aus wikifolio; nach der Order dort „Jetzt abgleichen“.");
  const db = database();
  const which = Action.safeParse(action);
  if (!which.success || !db.stock(stockId)) return failed(id, "Diesen Vorschlag gibt es nicht.");
  const input = Execution.safeParse({
    shares: text(form, "stueck"),
    price: text(form, "kurs"),
    fee: text(form, "gebuehr"),
    before: text(form, "bestand"),
  });
  if (!input.success) return failed(id, input.error.issues[0]!.message);
  const { shares, price, fee, before } = input.data;
  attempt(id, () =>
    bookExecution(db, id, { stockId, action: which.data, shares, priceEur: price, feeEur: fee, sharesBefore: before }, new Date()),
  );
  redirect(`${page(id)}?auftrag=${db.orders(id, 1)[0]!.id}`);
}

/** „Übergehen“: blendet den Vorschlag aus, bis er sich deutlich ändert. */
export async function passOrder(id: number, stockId: string, action: string, form: FormData): Promise<void> {
  await orderPortfolio(id);
  const db = database();
  const which = Action.safeParse(action);
  if (!which.success || !db.stock(stockId)) return failed(id, "Diesen Vorschlag gibt es nicht.");
  const note = Note.safeParse(text(form, "grund"));
  if (!note.success) return failed(id, note.error.issues[0]!.message);
  attempt(id, () => skipOrder(db, id, { stockId, action: which.data, note: note.data }, new Date()));
  redirect(`${page(id)}?auftrag=${db.orders(id, 1)[0]!.id}`);
}

/** „Rückgängig“: nimmt einen Eintrag des Orderprotokolls mit seiner Buchung zurück. */
export async function revertOrder(id: number, entryId: number): Promise<void> {
  await orderPortfolio(id);
  const entry = z.number().int().positive().safeParse(entryId);
  if (!entry.success) redirect(page(id));
  attempt(id, () => undoOrder(database(), id, entry.data));
  redirect(`${page(id)}?zurueck=1`);
}
