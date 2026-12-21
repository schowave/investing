import { generateKeyPairSync, type KeyObject, sign } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyAccessToken } from "./accessToken.ts";
import { identify, isAdmin } from "./identity.ts";

const pair = () => generateKeyPairSync("rsa", { modulusLength: 2048 });
const { privateKey, publicKey } = pair();
const NOW = Date.parse("2026-12-21T10:00:00Z");
const seconds = NOW / 1000;

const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
function token(
  claims: Record<string, unknown>,
  key: KeyObject = privateKey,
  header: Record<string, unknown> = { alg: "RS256", kid: "k1" },
) {
  const body = `${part(header)}.${part(claims)}`;
  return `${body}.${sign("RSA-SHA256", Buffer.from(body), key).toString("base64url")}`;
}

/** Schlüssel wie unter `/cdn-cgi/access/certs`; zählt die Abrufe. */
function certs(keys: { kid: string; key: KeyObject }[]) {
  const calls: string[] = [];
  const fetchFn = async (url: string) => {
    calls.push(url);
    return Response.json({ keys: keys.map(({ kid, key }) => ({ kid, ...key.export({ format: "jwk" }), alg: "RS256", use: "sig" })) });
  };
  return { calls, fetchFn };
}

let teams = 0;
/** Jeder Test ein eigenes Team: Die Schlüssel sind je Team zwischengespeichert. */
function team() {
  teams += 1;
  const domain = `team${teams}.cloudflareaccess.com`;
  return { config: { teamDomain: domain, audience: "aud-1" }, iss: `https://${domain}` };
}

describe("Token von Cloudflare Access", () => {
  it("nimmt ein gültiges Token und gibt die Adresse klein zurück", async () => {
    const { config, iss } = team();
    const { calls, fetchFn } = certs([{ kid: "k1", key: publicKey }]);
    const claims = { iss, aud: ["aud-1"], exp: seconds + 600, nbf: seconds - 5, email: "David@Example.org" };
    expect(await verifyAccessToken(token(claims), config, fetchFn, NOW)).toEqual({ email: "david@example.org" });
    expect(calls).toEqual([`${iss}/cdn-cgi/access/certs`]);
    // Die Schlüssel bleiben eine Stunde zwischengespeichert.
    await verifyAccessToken(token(claims), config, fetchFn, NOW + 30 * 60 * 1000);
    expect(calls).toHaveLength(1);
  });

  it("lehnt falsche Signatur, Aussteller, Anwendung, Ablauf und Unlesbares ab", async () => {
    const { config, iss } = team();
    const { fetchFn } = certs([{ kid: "k1", key: publicKey }]);
    const good = { iss, aud: "aud-1", exp: seconds + 600, email: "a@example.org" };
    const check = (t: string) => verifyAccessToken(t, config, fetchFn, NOW);
    expect(await check(token(good, pair().privateKey))).toEqual({ reason: "Signatur falsch" });
    expect(await check(token({ ...good, iss: "https://andere.cloudflareaccess.com" }))).toEqual({ reason: "falscher Aussteller" });
    expect(await check(token({ ...good, aud: "aud-2" }))).toEqual({ reason: "andere Access-Anwendung" });
    expect(await check(token({ ...good, exp: seconds - 120 }))).toEqual({ reason: "abgelaufen" });
    expect(await check(token({ ...good, nbf: seconds + 120 }))).toEqual({ reason: "noch nicht gültig" });
    expect(await check(token(good, privateKey, { alg: "HS256", kid: "k1" }))).toEqual({ reason: "Token unlesbar" });
    expect(await check("nur-ein-teil")).toEqual({ reason: "kein JWT" });
    // Unterschrift eines anderen Tokens unter geänderten Angaben.
    const [header, , signature] = token(good).split(".");
    expect(await check(`${header}.${part({ ...good, email: "b@example.org" })}.${signature}`)).toEqual({ reason: "Signatur falsch" });
  });

  it("lädt bei einem neuen Schlüssel nach, höchstens einmal je Minute", async () => {
    const { config, iss } = team();
    const rotated = pair();
    const keys = [{ kid: "k1", key: publicKey }];
    const { calls, fetchFn } = certs(keys);
    const claims = { iss, aud: "aud-1", exp: seconds + 600, email: "a@example.org" };
    await verifyAccessToken(token(claims), config, fetchFn, NOW);
    keys.push({ kid: "k2", key: rotated.publicKey });
    const next = token(claims, rotated.privateKey, { alg: "RS256", kid: "k2" });
    expect(await verifyAccessToken(next, config, fetchFn, NOW + 10_000)).toEqual({ reason: "unbekannter Schlüssel" });
    expect(await verifyAccessToken(next, config, fetchFn, NOW + 61_000)).toEqual({ email: "a@example.org" });
    expect(calls).toHaveLength(2);
  });
});

describe("Wer fragt an", () => {
  it("nimmt mit Access-Einstellung allein das Token, auch wenn ein Nutzer für die Entwicklung gesetzt ist", async () => {
    const { iss } = team();
    const env = { CF_ACCESS_TEAM_DOMAIN: iss, CF_ACCESS_AUD: "aud-1", INVESTING_DEV_USER: "dev@example.org" };
    const { fetchFn } = certs([{ kid: "k1", key: publicKey }]);
    expect(await identify(null, env, fetchFn)).toEqual({ denied: "Anfrage ohne Token von Cloudflare Access" });
    const valid = token({ iss, aud: "aud-1", exp: Date.now() / 1000 + 600, email: "a@example.org" });
    expect(await identify(valid, env, fetchFn)).toEqual({ email: "a@example.org" });
    expect(await identify("x.y.z", env, fetchFn)).toEqual({ denied: "Token von Cloudflare Access: Token unlesbar" });
    const failing = async () => new Response("", { status: 500 });
    const other = team();
    expect(await identify(valid, { ...env, CF_ACCESS_TEAM_DOMAIN: other.config.teamDomain }, failing)).toEqual({
      denied: "Schlüssel von Cloudflare Access: HTTP 500",
    });
  });

  it("nimmt ohne Access-Einstellung den Nutzer für die Entwicklung, sonst niemanden", async () => {
    expect(await identify(null, { INVESTING_DEV_USER: " Dev@Example.org " })).toEqual({ email: "dev@example.org" });
    expect(await identify(null, {})).toEqual({ denied: "Anmeldung nicht eingerichtet (CF_ACCESS_TEAM_DOMAIN, CF_ACCESS_AUD)" });
  });

  it("erkennt Verwalter an ADMIN_EMAILS", () => {
    const env = { ADMIN_EMAILS: "david@example.org, Zweite@Example.org" };
    expect(isAdmin("zweite@example.org", env)).toBe(true);
    expect(isAdmin("david@example.org", env)).toBe(true);
    expect(isAdmin("stefan@example.org", env)).toBe(false);
    expect(isAdmin("", { ADMIN_EMAILS: "" })).toBe(false);
  });
});
