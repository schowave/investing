import type { NextConfig } from "next";

const config: NextConfig = {
  // Sonst entfernt Next.js die Prefetch-Header, bevor src/proxy.ts sie sieht, und schon ein vorab geladener Link „Ansicht
  // wechseln“ merkte sich die andere Strategie.
  skipProxyUrlNormalize: true,
  // Die Typprüfung läuft über `npm run typecheck`.
  typescript: { ignoreBuildErrors: true },
  experimental: {
    // `forbidden()` für „Kein Zugang“ (src/app/session.ts, ADR 0003).
    authInterrupts: true,
    // Geschäftsberichte als PDF bis 20 MB (src/app/fundamentalsActions.ts); Standard wäre 1 MB.
    serverActions: { bodySizeLimit: "21mb" },
  },
};

export default config;
