// Wer fragt an (ADR 0003): mit Access-Einstellung die Adresse aus dem geprüften Token, ohne sie der feste Nutzer für die
// Entwicklung, sonst niemand. Verwalter ist, wer in `ADMIN_EMAILS` steht.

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
 * Prüft eine Anfrage. Ist Access eingerichtet (`CF_ACCESS_TEAM_DOMAIN`, `CF_ACCESS_AUD`), zählt allein das Token; fehlt die
 * Einstellung, gilt `INVESTING_DEV_USER` (lokal aus `.env.local`), und fehlt auch der, kommt niemand herein.
 */
export async function identify(
  token: string | null,
  env: Env = process.env,
  fetchFn: (url: string) => Promise<Response> = fetch,
): Promise<Identity> {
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
  const dev = env.INVESTING_DEV_USER?.trim().toLowerCase();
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
