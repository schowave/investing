import type { NextConfig } from "next";

const config: NextConfig = {
  // Die Typprüfung läuft über `npm run typecheck`.
  typescript: { ignoreBuildErrors: true },
  // `forbidden()` für „Kein Zugang“ (src/app/session.ts, ADR 0003).
  experimental: { authInterrupts: true },
};

export default config;
