// Vor jeder Anfrage: Ohne gültige Anmeldung über Cloudflare Access gibt es nur „Kein Zugang“ (ADR 0003; die Seiten prüfen
// selbst noch einmal, src/app/session.ts). Dazu merkt der Proxy die Strategie aus der Adresse (`?strategie=`) im Cookie, damit
// sie auf allen Seiten gilt (src/app/strategyChoice.ts). Vorab geladene Seiten (Prefetch eines Links) zählen dabei nicht:
// Sonst setzte schon das Laden des Umschalters die andere Strategie. Die Header dafür kommen nur mit `skipProxyUrlNormalize`
// an (next.config.ts).

import { type NextRequest, NextResponse } from "next/server";
import { knownStrategy, STRATEGY_COOKIE, STRATEGY_COOKIE_MAX_AGE } from "./app/strategyChoice.ts";
import { ACCESS_HEADER, identify } from "./auth/identity.ts";

const isPrefetch = (request: NextRequest) => request.headers.has("next-router-prefetch") || request.headers.get("purpose") === "prefetch";

const DENIED = `<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Kein Zugang</title><body style="font-family:system-ui;margin:3rem auto;max-width:32rem;padding:0 1rem">
<h1>Kein Zugang</h1><p>Die Anmeldung über Cloudflare Access fehlt oder gilt nicht. Bitte über die freigegebene Adresse öffnen und mit dem freigegebenen Google-Konto anmelden.</p></body></html>`;

export async function proxy(request: NextRequest): Promise<NextResponse> {
  const identity = await identify(request.headers.get(ACCESS_HEADER));
  if ("denied" in identity) {
    console.warn(`Kein Zugang: ${identity.denied} (${request.nextUrl.pathname})`);
    return new NextResponse(DENIED, { status: 403, headers: { "content-type": "text/html; charset=utf-8" } });
  }
  const response = NextResponse.next();
  // Nur bekannte Strategien: Ein alter Link mit unbekannter Kennung überschreibt die gemerkte Wahl nicht.
  const chosen = knownStrategy(request.nextUrl.searchParams.get("strategie"));
  if (chosen && !isPrefetch(request) && request.cookies.get(STRATEGY_COOKIE)?.value !== chosen) {
    response.cookies.set(STRATEGY_COOKIE, chosen, { path: "/", maxAge: STRATEGY_COOKIE_MAX_AGE, sameSite: "lax" });
  }
  return response;
}

export const config = {
  // Alles außer Dateien von Next.js, Symbolen, dem Manifest und `/healthz` (der LXC prüft damit das Image ohne Anmeldung).
  matcher: ["/((?!_next/static|_next/image|healthz|icon|apple-icon|favicon|app.webmanifest).*)"],
};
