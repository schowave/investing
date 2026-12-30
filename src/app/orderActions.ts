"use server";

// Server Actions für „Zu tun“ auf der Portfolio-Seite (Spezifikation 6.4): Auftrag ausgeführt, übergangen, zurückgenommen.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Portfolio } from "../data/db.ts";
import { syncsFromWikifolio, WikifolioSession } from "../data/wikifolio.ts";
import { type OrderWish, orderProblem, settleOrder, validUntil, waitingOrders } from "../portfolio/brokerOrders.ts";
import { BookingError, bookExecution, recordPlacedOrder, skipOrder, undoOrder } from "../portfolio/orderBooking.ts";
import { todoRows } from "../portfolio/orders.ts";
import { loadPortfolio } from "../portfolio/portfolioRun.ts";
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

const reasonOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Das Wikifolio hinter einem Portfolio mit den Schlüsseln seines Nutzers; ohne beides gibt es dort nichts aufzugeben. */
async function wikifolioOf(id: number) {
  const portfolio = await orderPortfolio(id);
  const keys = credentials().wikifolio(portfolio.userId);
  if (!syncsFromWikifolio(portfolio, keys !== null) || keys === null || portfolio.wikifolio === null)
    return failed(id, "Orders aufgeben geht nur bei einem Wikifolio mit hinterlegten Schlüsseln.");
  return { portfolio, keys, symbol: portfolio.wikifolio };
}

/**
 * „Orders bei wikifolio aufgeben“: schickt die angehakten Vorschläge als Limit-Orders, Verkäufe zuerst. Vorher wird jede gegen
 * den Vorschlag von jetzt geprüft (`orderProblem`); passt eine nicht, geht keine hinaus. Lehnt wikifolio einzelne ab, stehen die
 * übrigen trotzdem dort, und die Seite nennt beides.
 */
export async function placeWikifolioOrders(id: number, form: FormData): Promise<void> {
  const { portfolio, keys, symbol } = await wikifolioOf(id);
  const db = database();
  const now = new Date();
  const date = now.toISOString().slice(0, 10);
  const chosen = new Set(form.getAll("titel").map(String));
  if (chosen.size === 0) return failed(id, "Keine Order angehakt.");
  const { view, stocks } = loadPortfolio(db, portfolio, date);
  const rows = new Map(view.rows.map((row) => [row.id, row]));
  const isins = new Map(stocks.map((stock) => [stock.id, stock.isin ?? null]));
  const open = new Set(waitingOrders(db.orders(id)).map((entry) => entry.stockId));
  const tradable = db.tradable(id)?.stockIds ?? null;
  const name = (stockId: string) => db.stock(stockId)?.name ?? stockId;

  const wishes: (OrderWish & { action: "kaufen" | "verkaufen"; isin: string })[] = [];
  for (const stockId of chosen) {
    const input = z
      .object({ shares: decimal("Stück"), limitEur: decimal("Limit") })
      .safeParse({ shares: text(form, `stueck.${stockId}`), limitEur: text(form, `limit.${stockId}`) });
    if (!input.success) return failed(id, `${name(stockId)}: ${input.error.issues[0]!.message}`);
    const row = rows.get(stockId);
    const wish = { stockId, ...input.data };
    const isin = isins.get(stockId) ?? db.stock(stockId)?.isin ?? null;
    const problem = orderProblem(wish, row, {
      isin,
      tradable,
      open: open.has(stockId),
      priceDate: db.latestPrice(stockId)?.date ?? null,
      today: date,
    });
    if (problem !== null) return failed(id, `${name(stockId)}: ${problem} Es wurde keine Order aufgegeben.`);
    wishes.push({ ...wish, action: row!.action as "kaufen" | "verkaufen", isin: isin! });
  }
  // Verkäufe zuerst: Sie machen bei wikifolio das Geld für die Käufe frei.
  const order = new Map(todoRows(view.rows).map((row, index) => [row.id, index]));
  wishes.sort((a, b) => (order.get(a.stockId) ?? 0) - (order.get(b.stockId) ?? 0));

  const until = validUntil(date);
  const problems: string[] = [];
  let placed = 0;
  let session: WikifolioSession;
  try {
    session = await WikifolioSession.open(keys);
  } catch (error) {
    return failed(id, `Anmeldung bei wikifolio nicht gelungen: ${reasonOf(error)}`);
  }
  try {
    for (const wish of wishes) {
      try {
        const brokerOrderId = await session.placeLimitOrder({
          symbol,
          isin: wish.isin,
          side: wish.action === "kaufen" ? "buy" : "sell",
          shares: wish.shares,
          limit: wish.limitEur,
          validUntil: until,
        });
        recordPlacedOrder(db, id, { ...wish, validUntil: until, brokerOrderId }, now);
        placed++;
      } catch (error) {
        problems.push(`${name(wish.stockId)}: ${reasonOf(error)}`);
      }
    }
  } finally {
    await session.close();
  }
  revalidatePath("/", "layout");
  const query = new URLSearchParams({ orders: String(placed) });
  if (problems.length > 0)
    query.set(
      "fehler",
      `wikifolio hat ${problems.length === 1 ? "eine Order" : `${problems.length} Orders`} nicht angenommen: ${problems.join("; ")}`,
    );
  redirect(`${page(id)}?${query}`);
}

/**
 * „Order löschen“: nimmt eine wartende Order bei wikifolio zurück. Wurde sie im selben Moment noch ausgeführt, steht sie danach
 * als ausgeführt im Protokoll.
 */
export async function cancelWikifolioOrder(id: number, entryId: number): Promise<void> {
  const { keys } = await wikifolioOf(id);
  const db = database();
  const entry = waitingOrders(db.orders(id)).find((e) => e.id === entryId);
  if (!entry?.brokerOrderId) redirect(page(id));
  let problem: string | null = null;
  try {
    const session = await WikifolioSession.open(keys);
    try {
      await session.deleteLimitOrder(entry.brokerOrderId);
      settleOrder(db, id, entry, await session.limitOrder(entry.brokerOrderId));
    } finally {
      await session.close();
    }
  } catch (error) {
    problem = `Order bei wikifolio nicht gelöscht: ${reasonOf(error)}`;
  }
  if (problem !== null) failed(id, problem);
  revalidatePath("/", "layout");
  redirect(`${page(id)}?zurueck=1`);
}
