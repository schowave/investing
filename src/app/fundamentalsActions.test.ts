import { beforeEach, describe, expect, it, vi } from "vitest";
import { PROPOSAL_KIND, parseStoredProposal, parseStoredRun, type ReportProposal, RUN_KIND } from "../data/annualReport.ts";
import { Database } from "../data/db.ts";
import { CSV_HEADER } from "../data/fundamentalsCsv.ts";
import { stock } from "../test/fixtures.ts";
import { ADMIN, signInAs } from "../test/session.ts";

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
  forbidden: () => {
    throw new Error("forbidden");
  },
}));
const refresh = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: () => {}, refresh: () => refresh() }));
// after() läuft hier sofort an; der Test wartet mit `settled()` darauf.
let pending: Promise<unknown>[] = [];
vi.mock("next/server", () => ({ after: (task: () => Promise<unknown>) => pending.push(task()) }));
const settled = async () => {
  await Promise.all(pending);
  pending = [];
};
vi.mock("next/headers", async () => {
  const { cookieStore } = await import("../test/session.ts");
  return { cookies: async () => cookieStore(new Map()), headers: async () => new Headers() };
});
let db: Database;
vi.mock("./server.ts", () => ({ database: () => db, today: () => "2026-12-21" }));
// Gemini läuft nicht wirklich (kostet Geld); der Test entscheidet, was der Vorschlag ergibt.
const proposeFromReport = vi.fn();
vi.mock("../data/annualReport.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../data/annualReport.ts")>()),
  proposeFromReport: (...args: unknown[]) => proposeFromReport(...args),
}));

const { discardProposal, proposeFundamentals, saveProposedFundamentals } = await import("./fundamentalsActions.ts");

const PAGE = `/aktie/${stock.id}/abschluesse`;
const csv = `${CSV_HEADER}\n2024,1.5,,,,,,1000,,,,,,,,,,,,`;
const proposal: ReportProposal = {
  source: "https://example.org/ar.pdf",
  createdAt: "2026-12-21T10:00:00.000Z",
  model: "gemini-3.8-flash",
  csv,
  notes: { "2024": "S. 80" },
  remarks: "",
  usage: { inputTokens: 1000, outputTokens: 100 },
};
const form = (fields: Record<string, string | File>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};
const stored = () => parseStoredProposal(db.rawDocument(stock.id, PROPOSAL_KIND)?.body);
const run = () => parseStoredRun(db.rawDocument(stock.id, RUN_KIND)?.body);

beforeEach(() => {
  vi.unstubAllEnvs();
  signInAs(ADMIN, true);
  db = new Database(":memory:");
  db.addStockIfMissing(stock);
  proposeFromReport.mockReset();
  vi.spyOn(console, "info").mockImplementation(() => {});
});

describe("Abschlüsse aus dem Geschäftsbericht (Spezifikation 4)", () => {
  it("nur für den Verwalter", async () => {
    signInAs("stefan@example.org");
    await expect(proposeFundamentals(stock.id, form({ url: "https://example.org/ar.pdf" }))).rejects.toThrow("forbidden");
    await expect(saveProposedFundamentals(stock.id, form({ csv }))).rejects.toThrow("forbidden");
    await expect(discardProposal(stock.id)).rejects.toThrow("forbidden");
  });

  it("legt einen Vorschlag aus einer Adresse zur Prüfung ab, ohne Abschlüsse zu speichern", async () => {
    proposeFromReport.mockResolvedValue(proposal);
    await proposeFundamentals(stock.id, form({ url: " https://example.org/ar.pdf " }));
    // Kein Umleiten: Die Seite bleibt, wo sie ist (kein Sprung nach oben), und zeigt den Lauf.
    expect(refresh).toHaveBeenCalledOnce();
    expect(proposeFromReport.mock.calls[0]![2]).toEqual({ kind: "url", url: "https://example.org/ar.pdf" });
    await settled();
    expect(stored()).toEqual(proposal);
    expect(run()).toBeNull();
    expect(db.fundamentals(stock.id)).toEqual([]);
  });

  it("nimmt ein hochgeladenes PDF", async () => {
    proposeFromReport.mockResolvedValue(proposal);
    const file = new File(["%PDF-1.7"], "bericht.pdf", { type: "application/pdf" });
    await proposeFundamentals(stock.id, form({ url: "", datei: file }));
    expect(proposeFromReport.mock.calls[0]![2]).toMatchObject({ kind: "pdf", name: "bericht.pdf" });
  });

  it("verlangt genau eine Quelle, nur PDF und http(s), und meldet Fehler des Vorschlags", async () => {
    const fehler = (text: string) => `redirect:${PAGE}?fehler=${encodeURIComponent(text).replace(/%20/g, "+")}`;
    await expect(proposeFundamentals(stock.id, form({ url: "" }))).rejects.toThrow(
      fehler("Entweder eine Adresse oder eine PDF-Datei angeben, nicht beides."),
    );
    await expect(proposeFundamentals(stock.id, form({ url: "ftp://example.org/a.pdf" }))).rejects.toThrow("fehler=");
    const text = new File(["x"], "notiz.txt", { type: "text/plain" });
    await expect(proposeFundamentals(stock.id, form({ url: "", datei: text }))).rejects.toThrow(fehler("Nur PDF-Dateien."));
    proposeFromReport.mockReturnValue(new Promise(() => {}));
    await proposeFundamentals(stock.id, form({ url: "https://example.org/a.pdf" }));
    await expect(proposeFundamentals(stock.id, form({ url: "https://example.org/b.pdf" }))).rejects.toThrow(
      fehler("Es läuft schon ein Vorschlag; bitte warten, bis er da ist."),
    );
    pending = [];
    db.deleteRawDocument(stock.id, RUN_KIND);
    proposeFromReport.mockRejectedValue(new Error("Gemini hat abgelehnt."));
    await proposeFundamentals(stock.id, form({ url: "https://example.org/a.pdf" }));
    await settled();
    expect(run()).toMatchObject({ source: "https://example.org/a.pdf", error: "Gemini hat abgelehnt." });
    expect(proposeFromReport).toHaveBeenCalledTimes(2);
  });

  it("speichert die geprüften Zeilen mit der Quelle „bericht“ und vermerkt den Tag", async () => {
    await expect(saveProposedFundamentals(stock.id, form({ csv }))).rejects.toThrow("fehler=Kein+Vorschlag");
    db.saveRawDocument(stock.id, PROPOSAL_KIND, JSON.stringify(proposal));
    const edited = csv.replace("1000", "1200");
    await expect(saveProposedFundamentals(stock.id, form({ csv: edited }))).rejects.toThrow(`redirect:${PAGE}?gespeichert=1`);
    expect(db.fundamentals(stock.id)).toEqual([expect.objectContaining({ fiscalYear: 2024, epsDiluted: 1.5, revenue: 1200 })]);
    expect(stored()).toMatchObject({ csv: edited, savedAt: expect.any(String) });
  });

  it("speichert nichts, was der Import nicht liest", async () => {
    db.saveRawDocument(stock.id, PROPOSAL_KIND, JSON.stringify(proposal));
    await expect(saveProposedFundamentals(stock.id, form({ csv: `${CSV_HEADER}\n2024,abc` }))).rejects.toThrow("fehler=");
    await expect(saveProposedFundamentals(stock.id, form({ csv: CSV_HEADER }))).rejects.toThrow("fehler=Keine+Zeilen");
    expect(db.fundamentals(stock.id)).toEqual([]);
  });

  it("verwirft den Vorschlag", async () => {
    db.saveRawDocument(stock.id, PROPOSAL_KIND, JSON.stringify(proposal));
    await expect(discardProposal(stock.id)).rejects.toThrow(`redirect:${PAGE}`);
    expect(stored()).toBeNull();
  });
});
