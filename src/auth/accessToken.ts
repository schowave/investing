// Prüft das Token von Cloudflare Access (`Cf-Access-Jwt-Assertion`, ADR 0003): Signatur (RS256) gegen die öffentlichen Schlüssel
// des Teams, Aussteller, Kennung der Access-Anwendung und Gültigkeit. Ohne Bibliothek, mit node:crypto.

import { createPublicKey, type KeyObject, verify } from "node:crypto";
import { z } from "zod";

export interface AccessConfig {
  /** Team-Domain, z. B. `meinteam.cloudflareaccess.com` (mit oder ohne `https://`). */
  teamDomain: string;
  /** Kennung (AUD) der Access-Anwendung. */
  audience: string;
}

/** Wie lange die Schlüssel gelten, bevor sie neu geladen werden; ein unbekannter Schlüssel lädt sofort neu, höchstens einmal je Minute. */
const KEYS_TTL_MS = 60 * 60 * 1000;
const REFETCH_MIN_MS = 60 * 1000;
/** Spielraum für Uhren, die nicht genau gehen. */
const LEEWAY_S = 60;

const Header = z.object({ alg: z.literal("RS256"), kid: z.string().min(1) });
const Claims = z.object({
  iss: z.string(),
  aud: z.union([z.string(), z.array(z.string())]),
  exp: z.number(),
  nbf: z.number().optional(),
  email: z.email(),
});
const Jwks = z.object({
  keys: z.array(z.object({ kid: z.string(), kty: z.literal("RSA"), n: z.string(), e: z.string() }).loose()),
});

type FetchFn = (url: string) => Promise<Response>;

const origin = (teamDomain: string) => `https://${teamDomain.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;

const decodePart = (part: string): unknown => JSON.parse(Buffer.from(part, "base64url").toString("utf8"));

/** Schlüssel eines Teams, zwischengespeichert je Prozess. */
class KeyCache {
  #keys = new Map<string, KeyObject>();
  #fetchedAt = 0;

  async key(team: string, kid: string, fetchFn: FetchFn, now: number): Promise<KeyObject | null> {
    const stale = now - this.#fetchedAt > KEYS_TTL_MS;
    const unknown = !this.#keys.has(kid) && now - this.#fetchedAt > REFETCH_MIN_MS;
    if (stale || unknown) await this.#load(team, fetchFn, now);
    return this.#keys.get(kid) ?? null;
  }

  async #load(team: string, fetchFn: FetchFn, now: number): Promise<void> {
    const response = await fetchFn(`${team}/cdn-cgi/access/certs`);
    if (!response.ok) throw new Error(`Schlüssel von Cloudflare Access: HTTP ${response.status}`);
    const jwks = Jwks.parse(await response.json());
    this.#keys = new Map(jwks.keys.map((jwk) => [jwk.kid, createPublicKey({ key: { kty: "RSA", n: jwk.n, e: jwk.e }, format: "jwk" })]));
    this.#fetchedAt = now;
  }
}

const caches = new Map<string, KeyCache>();

/**
 * Die E-Mail-Adresse aus einem gültigen Token, sonst ein Grund, warum es nicht gilt. Wirft nur, wenn die Schlüssel nicht zu
 * laden sind.
 */
export async function verifyAccessToken(
  token: string,
  config: AccessConfig,
  fetchFn: FetchFn = fetch,
  now: number = Date.now(),
): Promise<{ email: string } | { reason: string }> {
  const parts = token.split(".");
  if (parts.length !== 3) return { reason: "kein JWT" };
  const [headerPart, claimsPart, signaturePart] = parts as [string, string, string];
  let header: z.infer<typeof Header>;
  let claims: z.infer<typeof Claims>;
  try {
    header = Header.parse(decodePart(headerPart));
    claims = Claims.parse(decodePart(claimsPart));
  } catch {
    return { reason: "Token unlesbar" };
  }
  const team = origin(config.teamDomain);
  const cache = caches.get(team) ?? new KeyCache();
  caches.set(team, cache);
  const key = await cache.key(team, header.kid, fetchFn, now);
  if (!key) return { reason: "unbekannter Schlüssel" };
  const signed = verify("RSA-SHA256", Buffer.from(`${headerPart}.${claimsPart}`), key, Buffer.from(signaturePart, "base64url"));
  if (!signed) return { reason: "Signatur falsch" };
  if (claims.iss !== team) return { reason: "falscher Aussteller" };
  const audiences = typeof claims.aud === "string" ? [claims.aud] : claims.aud;
  if (!audiences.includes(config.audience)) return { reason: "andere Access-Anwendung" };
  const seconds = now / 1000;
  if (claims.exp + LEEWAY_S < seconds) return { reason: "abgelaufen" };
  if (claims.nbf !== undefined && claims.nbf - LEEWAY_S > seconds) return { reason: "noch nicht gültig" };
  return { email: claims.email.toLowerCase() };
}
