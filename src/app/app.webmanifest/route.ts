// Web-App-Manifest für den Home-Bildschirm. Ohne Manifest gilt auf dem iPhone nur der Ordner der Seite, auf der die App
// hinzugefügt wurde, als ihr Bereich; jede Seite außerhalb öffnet iOS dann im eingebetteten Browser mit Adresszeile und
// Leiste unten. `scope: "/"` nimmt die ganze Anwendung hinein. Eine eigene Route statt `manifest.ts`, weil der Link darauf
// `crossorigin="use-credentials"` braucht (layout.tsx): Sonst holt der Browser es ohne das Cookie von Cloudflare Access, und
// Access leitet auf die Anmeldung um.

import type { MetadataRoute } from "next";
import { APP_NAME } from "../brand.ts";

export const dynamic = "force-static";

export function GET(): Response {
  const manifest: MetadataRoute.Manifest = {
    id: "/",
    name: APP_NAME,
    short_name: APP_NAME,
    description: "Dividendenaktien bewerten und Portfolios gegen ihr Zielportfolio abgleichen",
    lang: "de",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f2f4f7",
    theme_color: "#f2f4f7",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
  return new Response(JSON.stringify(manifest), { headers: { "content-type": "application/manifest+json" } });
}
