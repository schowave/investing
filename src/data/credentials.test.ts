import { afterEach, describe, expect, it, vi } from "vitest";
import { Credentials, CredentialsError } from "./credentials.ts";
import { Database, FIRST_USER_ID } from "./db.ts";
import { credentialsKey } from "./seal.ts";

const KEY = Buffer.alloc(32, 7).toString("base64");
const OTHER_KEY = Buffer.alloc(32, 9).toString("base64");
const comdirect = { clientId: "id", clientSecret: "geheim", username: "12345678" };
const ENV_COMDIRECT = { COMDIRECT_CLIENT_ID: "env-id", COMDIRECT_CLIENT_SECRET: "env-secret", COMDIRECT_USERNAME: "87654321" };

function setup() {
  const db = new Database(":memory:");
  const stefan = db.signIn("stefan@example.org", false).id;
  return { db, stefan };
}

afterEach(() => vi.restoreAllMocks());

describe("Zugangsdaten je Nutzer (Spezifikation 6.1)", () => {
  it("speichert verschlüsselt und liest nur mit demselben Schlüssel und für denselben Nutzer", () => {
    const { db, stefan } = setup();
    const vault = new Credentials(db, { CREDENTIALS_KEY: KEY });
    vault.save(stefan, "comdirect", { ...comdirect, clientId: "  id  " }, new Date("2026-12-21T08:00:00Z"));

    const row = db.sealedCredentials(stefan, "comdirect")!;
    expect(row.sealed).toMatch(/^v1\./);
    expect(row.sealed).not.toContain("geheim");
    expect(vault.comdirect(stefan)).toEqual(comdirect);
    expect(vault.status(stefan)).toEqual({ comdirect: { saved: "2026-12-21T08:00:00.000Z" }, wikifolio: null });

    vi.spyOn(console, "error").mockImplementation(() => {});
    // Anderer Schlüssel: nichts lesbar, nichts verraten.
    expect(new Credentials(db, { CREDENTIALS_KEY: OTHER_KEY }).comdirect(stefan)).toBeNull();
    // Derselbe Datensatz bei einem anderen Nutzer oder Broker: abgelehnt (Nutzer und Broker sind gebunden).
    const third = db.signIn("dritte@example.org", false).id;
    db.storeSealedCredentials(third, "comdirect", row.sealed, row.updatedAt);
    db.storeSealedCredentials(stefan, "wikifolio", row.sealed, row.updatedAt);
    expect(vault.comdirect(third)).toBeNull();
    expect(vault.wikifolio(stefan)).toBeNull();
    expect(String(vi.mocked(console.error).mock.calls)).not.toContain("geheim");

    vault.remove(stefan, "comdirect");
    expect(vault.comdirect(stefan)).toBeNull();
    db.deleteUser(third);
    expect(db.sealedCredentials(third, "comdirect")).toBeNull();
  });

  it("prüft die Felder und speichert ohne Schlüssel nichts", () => {
    const { db, stefan } = setup();
    const vault = new Credentials(db, { CREDENTIALS_KEY: KEY });
    expect(() => vault.save(stefan, "wikifolio", { clientApiKey: "c", userApiKey: " " })).toThrow("User-API-Key fehlt.");
    expect(() => vault.save(stefan, "comdirect", { clientId: "x".repeat(501), clientSecret: "s", username: "1" })).toThrow(
      "Client-ID ist zu lang.",
    );
    const locked = new Credentials(db, {});
    expect(locked.storable).toBe(false);
    expect(() => locked.save(stefan, "comdirect", comdirect)).toThrow(CredentialsError);
    expect(db.credentialDates(stefan).size).toBe(0);
    expect(credentialsKey({ CREDENTIALS_KEY: Buffer.alloc(16).toString("base64") })).toBeNull();
  });

  it("übernimmt die Werte der Umgebung einmal für den ersten Nutzer", () => {
    const { db, stefan } = setup();
    // Ohne Schlüssel gelten sie weiter, nur für den ersten Nutzer.
    const locked = new Credentials(db, ENV_COMDIRECT);
    expect(locked.status(FIRST_USER_ID).comdirect).toBe("umgebung");
    expect(locked.comdirect(FIRST_USER_ID)).toEqual({ clientId: "env-id", clientSecret: "env-secret", username: "87654321" });
    expect(locked.comdirect(stefan)).toBeNull();

    // Mit Schlüssel werden sie verschlüsselt gespeichert und gelten auch ohne die Umgebung.
    new Credentials(db, { ...ENV_COMDIRECT, CREDENTIALS_KEY: KEY }).comdirect(FIRST_USER_ID);
    const vault = new Credentials(db, { CREDENTIALS_KEY: KEY });
    expect(vault.comdirect(FIRST_USER_ID)).toMatchObject({ clientId: "env-id" });
    expect(vault.status(FIRST_USER_ID).comdirect).toMatchObject({ saved: expect.any(String) });

    // Entfernt ist entfernt: Die Umgebung springt nicht wieder ein.
    const withEnv = new Credentials(db, { ...ENV_COMDIRECT, CREDENTIALS_KEY: KEY });
    withEnv.remove(FIRST_USER_ID, "comdirect");
    expect(withEnv.comdirect(FIRST_USER_ID)).toBeNull();
    expect(withEnv.status(FIRST_USER_ID).comdirect).toBeNull();
  });
});
