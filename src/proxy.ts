// Merkt die Strategie aus der Adresse (`?strategie=`) im Cookie, damit sie auf allen Seiten gilt (src/app/strategyChoice.ts).
// Vorab geladene Seiten (Prefetch eines Links) zählen nicht: Sonst setzte schon das Laden des Umschalters die andere Strategie.

import { type NextRequest, NextResponse } from "next/server";
import { knownStrategy, STRATEGY_COOKIE, STRATEGY_COOKIE_MAX_AGE } from "./app/strategyChoice.ts";

const isPrefetch = (request: NextRequest) => request.headers.has("next-router-prefetch") || request.headers.get("purpose") === "prefetch";

export function proxy(request: NextRequest): NextResponse {
  const response = NextResponse.next();
  // Nur bekannte Strategien: Ein alter Link mit unbekannter Kennung überschreibt die gemerkte Wahl nicht.
  const chosen = knownStrategy(request.nextUrl.searchParams.get("strategie"));
  if (chosen && !isPrefetch(request) && request.cookies.get(STRATEGY_COOKIE)?.value !== chosen) {
    response.cookies.set(STRATEGY_COOKIE, chosen, { path: "/", maxAge: STRATEGY_COOKIE_MAX_AGE, sameSite: "lax" });
  }
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/|healthz|suche).*)",
      has: [{ type: "query", key: "strategie" }],
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
