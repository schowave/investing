// Wer fragt an (ADR 0003): mit Access-Einstellung die Adresse aus dem geprüften Token, ohne sie (oder unter `next dev`) der
// feste Nutzer für die Entwicklung, sonst niemand. Verwalter ist, wer in `ADMIN_EMAILS` steht.

import { type AccessConfig, verifyAccessToken } from "./accessToken.ts";

export const ACCESS_HEADER = "cf-access-jwt-assertion";

type Env = Record<string, string | undefined>;

export type Identity = { email: string } | { denied: string };

function accessConfig(env: Env): AccessConfig | null {
  const teamDomain = env.CF_ACCESS_TEAM_DOMAIN?.trim();
  const audience = env.CF_ACCESS_AUD?.trim();
  return teamDomain && audience ? { teamDomain, audience } : null;
}

/**
 * Prüft eine Anfrage. Unter `next dev` (`NODE_ENV=development`) gilt `INVESTING_DEV_USER`, wenn er gesetzt ist: `.env.local`
 * trägt auch die Access-Einstellung, die `mise run deploy:env` in den LXC bringt. Sonst zählt mit Access-Einstellung
 * (`CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`) allein das Token; ohne sie gilt `INVESTING_DEV_USER` (Rauchtest), und fehlt auch
 * der, kommt niemand herein. Im LXC fehlt `INVESTING_DEV_USER` immer (deploy:env lässt ihn aus).
 */
export async function identify(
  token: string | null,
  env: Env = process.env,
  fetchFn: (url: string) => Promise<Response> = fetch,
): Promise<Identity> {
  const dev = env.INVESTING_DEV_USER?.trim().toLowerCase();
  if (dev && env.NODE_ENV === "development") return { email: dev };
  const config = accessConfig(env);
  if (config) {
    if (!token) return { denied: "Anfrage ohne Token von Cloudflare Access" };
    try {
      const result = await verifyAccessToken(token, config, fetchFn);
      return "email" in result ? result : { denied: `Token von Cloudflare Access: ${result.reason}` };
    } catch (error) {
      return { denied: error instanceof Error ? error.message : String(error) };
    }
  }
  return dev ? { email: dev } : { denied: "Anmeldung nicht eingerichtet (CF_ACCESS_TEAM_DOMAIN, CF_ACCESS_AUD)" };
}

/** Ob die Adresse in `ADMIN_EMAILS` steht (durch Komma getrennt, Groß- und Kleinschreibung egal). */
export function isAdmin(email: string, env: Env = process.env): boolean {
  const admins = (env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((a) => a.trim().toLowerCase())
    .filter((a) => a !== "");
  return admins.includes(email.toLowerCase());
}
