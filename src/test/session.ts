// Anmeldung in Tests von Server Actions und Seiten: über den festen Nutzer der Entwicklung (src/auth/identity.ts), ohne Token.

import { vi } from "vitest";

export const ADMIN = "verwalter@example.org";

/** Meldet `email` an; mit `admin` steht die Adresse in `ADMIN_EMAILS`. */
export function signInAs(email: string, admin = false): void {
  vi.stubEnv("CF_ACCESS_TEAM_DOMAIN", "");
  vi.stubEnv("CF_ACCESS_AUD", "");
  vi.stubEnv("INVESTING_DEV_USER", email);
  vi.stubEnv("ADMIN_EMAILS", admin ? email : "");
}

/** Cookies wie `next/headers` sie liefert, als Map für `vi.mock`. */
export function cookieStore(jar: Map<string, string>) {
  return {
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => jar.set(name, value),
    delete: (name: string) => jar.delete(name),
  };
}
