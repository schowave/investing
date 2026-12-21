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
  return { cookies: async () => store(cookieJar), headers: async () => new Headers() };
});
let db: Database;
vi.mock("./server.ts", () => ({ database: () => db, today: () => "2026-12-21" }));

const { deleteUser, renameSelf, stopViewing, viewAs } = await import("./userActions.ts");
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
});
