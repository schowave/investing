import { existsSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Database, FIRST_USER_ID } from "../data/db.ts";
import { ADMIN, cookieStore, signInAs } from "../test/session.ts";

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
  forbidden: () => {
    throw new Error("forbidden");
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
const cookieJar = new Map<string, string>();
vi.mock("next/headers", async () => {
  const { cookieStore: store } = await import("../test/session.ts");
  return { cookies: async () => store(cookieJar), headers: async () => new Headers({ host: "investing.example.org" }) };
});
let db: Database;
vi.mock("./server.ts", async () => {
  const { Credentials } = await import("../data/credentials.ts");
  return { database: () => db, today: () => "2026-12-21", credentials: () => new Credentials(db) };
});

const {
  decideRunRequest,
  decideStockRequest,
  deleteUser,
  removeCredentials,
  removeUserCredentials,
  renameSelf,
  requestMoreRuns,
  requestStock,
  saveCredentials,
  saveNotifications,
  setDefaultRunLimit,
  stopViewing,
  viewAs,
} = await import("./userActions.ts");
const { runQuota } = await import("../data/runQuota.ts");
const { Credentials } = await import("../data/credentials.ts");
const { session } = await import("./session.ts");

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};

let stefan: number;
beforeEach(() => {
  vi.unstubAllEnvs();
  cookieJar.clear();
  db = new Database(":memory:");
  stefan = db.signIn("stefan@example.org", false).id;
  signInAs(ADMIN, true);
  expect(cookieStore(cookieJar).get("ansehen")).toBeUndefined();
});

describe("Ansehen und Konto (ADR 0003)", () => {
  it("zeigt dem Verwalter einen Nutzer, protokolliert es und beendet es wieder", async () => {
    await expect(viewAs(stefan)).rejects.toThrow("redirect:/");
    expect(await session()).toMatchObject({ viewer: { id: FIRST_USER_ID }, user: { id: stefan }, admin: true, viewing: true });
    expect(db.userViews(stefan)).toEqual([{ at: expect.any(String), viewer: "verwalter" }]);
    await expect(viewAs(FIRST_USER_ID)).rejects.toThrow("forbidden");
    await expect(stopViewing()).rejects.toThrow("redirect:/nutzer");
    expect(await session()).toMatchObject({ user: { id: FIRST_USER_ID }, viewing: false });
  });

  it("lässt nur Verwalter ansehen; das Cookie eines Nutzers zählt nicht", async () => {
    signInAs("stefan@example.org");
    await expect(viewAs(FIRST_USER_ID)).rejects.toThrow("forbidden");
    cookieJar.set("ansehen", String(FIRST_USER_ID));
    expect(await session()).toMatchObject({ user: { id: stefan }, viewing: false, admin: false });
    expect(db.userViews(FIRST_USER_ID)).toEqual([]);
  });

  it("ändert den eigenen Namen, nicht beim Ansehen", async () => {
    signInAs("stefan@example.org");
    await expect(renameSelf(form({ name: "  Stefan M. " }))).rejects.toThrow("redirect:/konto?gespeichert=1");
    expect(db.user(stefan)?.name).toBe("Stefan M.");
    await expect(renameSelf(form({ name: " " }))).rejects.toThrow(/fehler=Bitte%20einen%20Namen/);
    signInAs(ADMIN, true);
    cookieJar.set("ansehen", String(stefan));
    await expect(renameSelf(form({ name: "Anders" }))).rejects.toThrow("forbidden");
    expect(db.user(stefan)?.name).toBe("Stefan M.");
  });

  it("löscht einen Nutzer erst nach Bestätigung und Sicherung, nie sich selbst oder den ersten", async () => {
    const backups = mkdtempSync(join(tmpdir(), "nutzer-"));
    vi.stubEnv("INVESTING_BACKUPS", backups);
    db.createPortfolio("Seins", "fokussiert", "hand", {}, undefined, 0, null, stefan);
    await expect(deleteUser(stefan, form({}))).rejects.toThrow(/fehler=Bitte%20das%20L%C3%B6schen/);
    await expect(deleteUser(FIRST_USER_ID, form({ bestaetigt: "on" }))).rejects.toThrow(/fehler=Den%20ersten%20Nutzer/);
    expect(existsSync(join(backups, "investing-2026-12-21.sqlite"))).toBe(false);
    await expect(deleteUser(stefan, form({ bestaetigt: "on" }))).rejects.toThrow("redirect:/nutzer?geloescht=stefan");
    expect(readdirSync(backups)).toEqual(["investing-2026-12-21.sqlite"]);
    expect(db.user(stefan)).toBeNull();
    expect(db.portfolios()).toEqual([]);
    signInAs("stefan@example.org");
    await expect(deleteUser(FIRST_USER_ID, form({ bestaetigt: "on" }))).rejects.toThrow("forbidden");
  });

  it("speichert und entfernt die eigenen Zugangsdaten, nie die eines anderen, und nie beim Ansehen", async () => {
    vi.stubEnv("CREDENTIALS_KEY", Buffer.alloc(32, 7).toString("base64"));
    signInAs("stefan@example.org");
    const fields = { clientId: "id", clientSecret: "geheim", username: "123" };
    await expect(saveCredentials("comdirect", form({ ...fields, clientSecret: "" }))).rejects.toThrow(
      "redirect:/konto?fehler=Client-Secret%20fehlt.#zugaenge",
    );
    await expect(saveCredentials("comdirect", form(fields))).rejects.toThrow("redirect:/konto?gespeichert=comdirect#zugaenge");
    await expect(saveCredentials("anderer", form(fields))).rejects.toThrow("redirect:/konto");
    expect(new Credentials(db).comdirect(stefan)).toEqual(fields);
    expect(new Credentials(db).comdirect(FIRST_USER_ID)).toBeNull();

    // Der Verwalter sieht beim Ansehen nur den Stand und ändert nichts; entfernen kann er auf der Seite „Nutzer“.
    signInAs(ADMIN, true);
    cookieJar.set("ansehen", String(stefan));
    await expect(saveCredentials("comdirect", form({ ...fields, clientId: "fremd" }))).rejects.toThrow("forbidden");
    await expect(removeCredentials("comdirect")).rejects.toThrow("forbidden");
    cookieJar.clear();
    await expect(removeUserCredentials(stefan, "comdirect")).rejects.toThrow(
      `redirect:/nutzer?entfernt=${encodeURIComponent("comdirect von stefan")}`,
    );
    expect(new Credentials(db).status(stefan).comdirect).toBeNull();

    signInAs("stefan@example.org");
    await expect(removeUserCredentials(stefan, "comdirect")).rejects.toThrow("forbidden");
    await expect(saveCredentials("wikifolio", form({ clientApiKey: "c", userApiKey: "u" }))).rejects.toThrow(/gespeichert=wikifolio/);
    await expect(removeCredentials("wikifolio")).rejects.toThrow("redirect:/konto?entfernt=wikifolio#zugaenge");
    expect(new Credentials(db).status(stefan).wikifolio).toBeNull();
  });
});

describe("Kontingent an Läufen (Spezifikation 6.2)", () => {
  it("nimmt Anfragen an, benachrichtigt ohne Namen und lässt den Verwalter entscheiden", async () => {
    const fetcher = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    vi.stubEnv("NTFY_TOPIC", "geheimes-thema");
    signInAs("stefan@example.org");
    await expect(requestMoreRuns(form({ begruendung: "x".repeat(501) }))).rejects.toThrow(/fehler=.*zu%20lang/);
    await expect(requestMoreRuns(form({ begruendung: "für mein neues Depot" }))).rejects.toThrow("redirect:/konto?angefragt=1#laeufe");
    await expect(requestMoreRuns(form({ begruendung: "noch eine" }))).rejects.toThrow(/fehler=.*noch%20offen/);
    expect(db.runRequests({ open: true }).map((r) => [r.name, r.reason])).toEqual([["stefan", "für mein neues Depot"]]);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://ntfy.sh");
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({ topic: "geheimes-thema", click: "https://investing.example.org/abgleich#laeufe" });
    expect(JSON.stringify(body)).not.toMatch(/stefan|Depot/);
    // Entscheiden darf nur der Verwalter, und nicht beim Ansehen.
    const [request] = db.runRequests({ open: true });
    await expect(decideRunRequest(request!.id, form({ entscheidung: "plus10" }))).rejects.toThrow("forbidden");
    await expect(setDefaultRunLimit(form({ limit: "50" }))).rejects.toThrow("forbidden");
    signInAs(ADMIN, true);
    await expect(requestMoreRuns(form({}))).rejects.toThrow("redirect:/konto#laeufe");
    await expect(decideRunRequest(request!.id, form({ entscheidung: "plus10" }))).rejects.toThrow(
      "redirect:/abgleich?entschieden=1#laeufe",
    );
    expect(runQuota(db, stefan)).toMatchObject({ base: 20, granted: 10, used: 0, remaining: 30 });
    // Eine entschiedene Anfrage bleibt, wie sie ist.
    await expect(decideRunRequest(request!.id, form({ entscheidung: "ablehnen" }))).rejects.toThrow("redirect:/abgleich#laeufe");
    expect(db.runRequest(request!.id)).toMatchObject({ status: "freigegeben", granted: 10 });
    vi.unstubAllGlobals();
  });

  it("ändert das Kontingent dauerhaft, lehnt ab und stellt das Grundkontingent ein", async () => {
    const first = db.addRunRequest(stefan, "");
    await expect(decideRunRequest(first, form({ entscheidung: "dauerhaft", limit: "-1" }))).rejects.toThrow(/fehler=/);
    await expect(decideRunRequest(first, form({ entscheidung: "dauerhaft", limit: "35" }))).rejects.toThrow(/entschieden=1/);
    expect(runQuota(db, stefan)).toMatchObject({ base: 35, personal: true, granted: 0 });
    const second = db.addRunRequest(stefan, "mehr");
    await expect(decideRunRequest(second, form({ entscheidung: "ablehnen" }))).rejects.toThrow(/entschieden=1/);
    expect(db.runRequests({ userId: stefan }).map((r) => r.status)).toEqual(["abgelehnt", "freigegeben"]);
    await expect(decideRunRequest(second, form({ entscheidung: "unsinn" }))).rejects.toThrow("redirect:/abgleich#laeufe");
    await expect(setDefaultRunLimit(form({ limit: "2000" }))).rejects.toThrow(/fehler=/);
    await expect(setDefaultRunLimit(form({ limit: "5" }))).rejects.toThrow(/gespeichert=1/);
    const other = db.signIn("anna@example.org", false).id;
    expect(runQuota(db, other).base).toBe(5);
    expect(runQuota(db, stefan).base).toBe(35);
    // Mit dem Nutzer verschwinden Läufe, Anfragen und sein Kontingent.
    db.recordRuns(stefan, ["A.US"]);
    db.deleteUser(stefan);
    expect(db.runRequests({ userId: stefan })).toEqual([]);
    expect(db.setting(`laeufe-limit:${stefan}`)).toBeNull();
  });
});

describe("Titelwünsche (Spezifikation 6.3)", () => {
  it("nimmt einen Wunsch einmal an; der Verwalter nimmt auf oder lehnt ab", async () => {
    const fetcher = vi.fn(async () => new Response("{}", { status: 200 }));
    vi.stubGlobal("fetch", fetcher);
    vi.stubEnv("NTFY_TOPIC", "geheimes-thema");
    signInAs("stefan@example.org");
    await expect(requestStock(form({ titel: "x" }))).rejects.toThrow(/fehler=/);
    await expect(requestStock(form({ titel: " Nestlé " }))).rejects.toThrow("redirect:/vorrat?q=Nestl%C3%A9");
    await expect(requestStock(form({ titel: "nestlé" }))).rejects.toThrow("redirect:/vorrat?q=nestl%C3%A9");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(fetcher.mock.calls)).not.toMatch(/stefan|Nestl/);
    for (let i = 0; i < 9; i++) await expect(requestStock(form({ titel: `Wunsch ${i}` }))).rejects.toThrow("redirect:/vorrat");
    await expect(requestStock(form({ titel: "einer zu viel" }))).rejects.toThrow(/fehler=/);
    const [first, second] = db.stockRequests({ userId: stefan }).toReversed();
    expect(first).toMatchObject({ query: "Nestlé", name: "stefan", status: "offen" });
    await expect(decideStockRequest(first!.id, form({ titel: "NESN.SW" }))).rejects.toThrow("forbidden");

    signInAs(ADMIN, true);
    await expect(decideStockRequest(first!.id, form({ titel: "Nestlé" }))).rejects.toThrow(/fehler=/);
    expect(db.activeJobs()).toEqual([]);
    await expect(decideStockRequest(first!.id, form({ titel: "nesn.sw" }))).rejects.toThrow("entschieden=1");
    expect(db.activeJobs()[0]).toMatchObject({ kind: "add-stocks", args: { symbols: ["NESN.SW"], watch: false, user: stefan } });
    await expect(decideStockRequest(second!.id, form({ entscheidung: "ablehnen" }))).rejects.toThrow("entschieden=1");
    // Entschieden bleibt entschieden.
    await expect(decideStockRequest(second!.id, form({ titel: "KO.US" }))).rejects.toThrow("redirect:/abgleich#wuensche");
    expect(
      db
        .stockRequests({ userId: stefan })
        .toReversed()
        .slice(0, 2)
        .map((r) => r.status),
    ).toEqual(["aufgenommen", "abgelehnt"]);
    vi.unstubAllGlobals();
  });
});

describe("Nachricht bei neuen Aufgaben (Spezifikation 6.6)", () => {
  it("schaltet nur ein, wenn die Probe ankommt, und mit dem Nutzer verschwindet das Thema", async () => {
    const status = { value: 500 };
    const fetcher = vi.fn(async () => new Response("{}", { status: status.value }));
    vi.stubGlobal("fetch", fetcher);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    signInAs("stefan@example.org");
    await expect(saveNotifications(form({ thema: "kurz" }))).rejects.toThrow(/fehler=Das%20Thema/);
    await expect(saveNotifications(form({ thema: "investing-abc123" }))).rejects.toThrow(/fehler=Die%20Probe/);
    expect(db.setting(`ntfy:${stefan}`)).toBeNull();
    status.value = 200;
    await expect(saveNotifications(form({ thema: "investing-abc123" }))).rejects.toThrow("nachricht=an");
    expect(db.setting(`ntfy:${stefan}`)).toBe("investing-abc123");
    // Den Host seiner Anfrage kann ein Nutzer fälschen; gemerkt wird nur der des Verwalters.
    expect(db.setting("app-adresse")).toBeNull();
    signInAs(ADMIN, true);
    await expect(saveNotifications(form({ thema: "investing-verwalter" }))).rejects.toThrow("nachricht=an");
    expect(db.setting("app-adresse")).toBe("https://investing.example.org");
    signInAs("stefan@example.org");
    await expect(saveNotifications(form({ aus: "1" }))).rejects.toThrow("nachricht=aus");
    expect(db.setting(`ntfy:${stefan}`)).toBe("");
    db.addStockRequest(stefan, "KO.US");
    db.deleteUser(stefan);
    expect(db.setting(`ntfy:${stefan}`)).toBeNull();
    expect(db.setting(`ntfy-stand:${stefan}`)).toBeNull();
    expect(db.stockRequests()).toEqual([]);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
});
