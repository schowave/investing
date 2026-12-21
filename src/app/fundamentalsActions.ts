"use server";

// Abschlüsse aus dem Geschäftsbericht (Seite /aktie/[id]/abschluesse, Spezifikation 4): Gemini schlägt Jahreszeilen vor, der
// Verwalter prüft sie als CSV und speichert. Nur der Verwalter, weil jeder Vorschlag Geld kostet und Abschlüsse gemeinsam sind.

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import {
  MAX_REPORT_BYTES,
  PROPOSAL_KIND,
  parseStoredProposal,
  parseStoredRun,
  proposeFromReport,
  type ReportInput,
  RUN_KIND,
  runStatus,
} from "../data/annualReport.ts";
import { parseFundamentalsCsv } from "../data/fundamentalsCsv.ts";
import { valueStock } from "../strategies/rueckflussrendite/valuation/run.ts";
import { database, today } from "./server.ts";
import { administrator } from "./session.ts";

const pageOf = (stockId: string, params: Record<string, string> = {}) => {
  const query = new URLSearchParams(params).toString();
  return `/aktie/${encodeURIComponent(stockId)}/abschluesse${query ? `?${query}` : ""}`;
};

const ReportForm = z
  .object({
    url: z.union([
      z.literal(""),
      z.url({ protocol: /^https?$/, error: "Die Adresse muss mit http:// oder https:// beginnen." }).max(2000, "Die Adresse ist zu lang."),
    ]),
    datei: z.union([
      z.null(),
      z
        .instanceof(File)
        .refine((file) => file.size <= MAX_REPORT_BYTES, "Die Datei ist größer als 20 MB.")
        .refine(
          (file) => file.size === 0 || file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"),
          "Nur PDF-Dateien.",
        ),
    ]),
  })
  .transform(({ url, datei }) => ({ url, file: datei && datei.size > 0 ? datei : null }))
  .refine(({ url, file }) => (url === "") !== (file === null), "Entweder eine Adresse oder eine PDF-Datei angeben, nicht beides.");

/** Holt einen Vorschlag aus dem Bericht und legt ihn zur Prüfung ab; gespeichert wird noch nichts. */
export async function proposeFundamentals(stockId: string, form: FormData): Promise<void> {
  await administrator();
  const db = database();
  const stock = db.stock(stockId);
  if (!stock) redirect("/");
  const parsed = ReportForm.safeParse({ url: String(form.get("url") ?? "").trim(), datei: form.get("datei") || null });
  if (!parsed.success) redirect(pageOf(stockId, { fehler: parsed.error.issues[0]?.message ?? "Ungültige Angaben." }));
  const { url, file } = parsed.data;
  if (runStatus(parseStoredRun(db.rawDocument(stock.id, RUN_KIND)?.body), new Date())?.status === "läuft") {
    redirect(pageOf(stockId, { fehler: "Es läuft schon ein Vorschlag; bitte warten, bis er da ist." }));
  }
  const input: ReportInput = file ? { kind: "pdf", name: file.name, data: new Uint8Array(await file.arrayBuffer()) } : { kind: "url", url };
  const run = { source: file ? file.name : url, startedAt: new Date().toISOString() };
  db.saveRawDocument(stock.id, RUN_KIND, JSON.stringify(run));
  const existing = db.fundamentals(stock.id);
  // Gemini braucht oft länger als die 100 Sekunden, nach denen Cloudflare eine Anfrage abbricht: Der Vorschlag läuft nach der
  // Antwort weiter, die Seite zeigt den Stand und holt sich den Vorschlag selbst, sobald er da ist.
  after(async () => {
    try {
      const proposal = await proposeFromReport(stock, existing, input);
      db.saveRawDocument(stock.id, PROPOSAL_KIND, JSON.stringify(proposal));
      db.deleteRawDocument(stock.id, RUN_KIND);
      // Verbrauch ins Protokoll, ohne Inhalt des Berichts.
      console.info(
        `Abschlüsse aus dem Bericht für ${stock.id}: ${proposal.usage.inputTokens} Tokens hinein, ${proposal.usage.outputTokens} heraus (${proposal.model}).`,
      );
    } catch (error) {
      db.saveRawDocument(stock.id, RUN_KIND, JSON.stringify({ ...run, error: error instanceof Error ? error.message : String(error) }));
    }
  });
  // Kein Umleiten: Die Seite bleibt, wo sie ist, und zeigt den Lauf (LiveUpdate).
  refresh();
}

const SaveForm = z.object({ csv: z.string().trim().min(1, "Keine Zeilen zum Speichern.").max(200_000, "Zu viele Zeilen.") });

/** Speichert die geprüften Zeilen mit der Quelle „bericht“ und rechnet die Bewertung neu. */
export async function saveProposedFundamentals(stockId: string, form: FormData): Promise<void> {
  await administrator();
  const db = database();
  const stock = db.stock(stockId);
  if (!stock) redirect("/");
  const proposal = parseStoredProposal(db.rawDocument(stock.id, PROPOSAL_KIND)?.body);
  if (!proposal) redirect(pageOf(stockId, { fehler: "Kein Vorschlag zum Speichern." }));
  const parsed = SaveForm.safeParse({ csv: form.get("csv") ?? "" });
  if (!parsed.success) redirect(pageOf(stockId, { fehler: parsed.error.issues[0]?.message ?? "Ungültige Angaben." }));
  let years: ReturnType<typeof parseFundamentalsCsv>;
  try {
    years = parseFundamentalsCsv(parsed.data.csv);
  } catch (error) {
    redirect(pageOf(stockId, { fehler: error instanceof Error ? error.message : String(error) }));
  }
  if (years.length === 0) redirect(pageOf(stockId, { fehler: "Keine Zeilen zum Speichern." }));
  db.saveFundamentals(stock.id, years, "bericht");
  // Der Vorschlag bleibt mit dem Tag des Speicherns liegen: Er nennt Bericht und Fundstellen der gespeicherten Jahre.
  db.saveRawDocument(stock.id, PROPOSAL_KIND, JSON.stringify({ ...proposal, csv: parsed.data.csv, savedAt: new Date().toISOString() }));
  try {
    valueStock(db, stock, today());
  } catch (error) {
    // Die Zeilen stehen; die Bewertung rechnet spätestens der nächste Abgleich.
    console.warn(`Bewertung von ${stock.id} nach dem Speichern der Abschlüsse: ${error instanceof Error ? error.message : error}`);
  }
  revalidatePath(`/aktie/${encodeURIComponent(stock.id)}`);
  redirect(pageOf(stockId, { gespeichert: String(years.length) }));
}

/** Verwirft den Vorschlag, ohne etwas zu speichern. */
export async function discardProposal(stockId: string): Promise<void> {
  await administrator();
  const db = database();
  if (db.stock(stockId)) {
    db.deleteRawDocument(stockId, PROPOSAL_KIND);
    db.deleteRawDocument(stockId, RUN_KIND);
  }
  redirect(pageOf(stockId));
}
