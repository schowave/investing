import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import nextConfig from "../../next.config.ts";
import { proxy, config as proxyConfig } from "../proxy.ts";
import {
  knownStrategy,
  rememberedStrategy,
  STRATEGY_COOKIE,
  strategyParam,
  switchedOrigin,
  switchHref,
  switchNote,
} from "./strategyChoice.ts";

describe("strategyParam", () => {
  it("nimmt nur Kennungen aus Kleinbuchstaben, Ziffern und Bindestrich", () => {
    expect(strategyParam("dividendenrendite")).toBe("dividendenrendite");
    expect(strategyParam("top10-us")).toBe("top10-us");
    expect(strategyParam("x; Path=/")).toBeNull();
    expect(strategyParam("")).toBeNull();
    expect(strategyParam(null)).toBeNull();
    expect(strategyParam(undefined)).toBeNull();
  });
});

describe("rememberedStrategy", () => {
  it("liest die Strategie aus dem Cookie des Browsers", () => {
    expect(rememberedStrategy("a=1; strategie=dividendenrendite; b=2")).toBe("dividendenrendite");
    expect(rememberedStrategy("a=1")).toBeNull();
    expect(rememberedStrategy("strategie=%3C")).toBeNull();
  });
});

describe("switchedOrigin", () => {
  it("führt in den Datenvorrat der neuen Strategie, ohne die Seitenzahl der alten", () => {
    expect(switchedOrigin("/vorrat?q=a&strategie=dividendenrendite&seite=3", "rueckflussrendite")).toBe(
      "/vorrat?q=a&strategie=rueckflussrendite",
    );
    expect(switchedOrigin("/", "rueckflussrendite")).toBe("/");
    expect(switchedOrigin("/portfolio/2", "rueckflussrendite")).toBe("/portfolio/2");
  });
});

describe("switchNote", () => {
  it("sagt, wo die Wahl nicht gilt", () => {
    expect(switchNote("/portfolio/2")).toMatch(/eigenen Strategie/);
    expect(switchNote("/aktie/MBG.XETRA")).toBeNull();
    expect(switchNote("/vorrat/maerkte")).toMatch(/Rückflussrendite/);
    expect(switchNote("/abgleich")).toMatch(/alle Strategien/);
    expect(switchNote("/")).toBeNull();
    expect(switchNote("/vorrat")).toBeNull();
    expect(switchNote("/portfolio")).toBeNull();
    expect(switchNote("/strategie/szenarien")).toBeNull();
  });
});

describe("switchHref", () => {
  it("behält Seite und übrige Parameter", () => {
    expect(switchHref("/aktie/MBG.XETRA", "?von=%2Fvorrat&strategie=rueckflussrendite", "dividendenrendite")).toBe(
      "/aktie/MBG.XETRA?von=%2Fvorrat%3Fstrategie%3Ddividendenrendite&strategie=dividendenrendite",
    );
    expect(switchHref("/", "", "rueckflussrendite")).toBe("/?strategie=rueckflussrendite");
  });

  it("nimmt die neue Wahl in die Rückkehradresse des Datenvorrats mit", () => {
    const from = encodeURIComponent("/vorrat?q=bank&strategie=dividendenrendite");
    const target = new URL(switchHref("/aktie/MBG.XETRA", `?von=${from}`, "rueckflussrendite"), "http://x");
    expect(target.searchParams.get("von")).toBe("/vorrat?q=bank&strategie=rueckflussrendite");
    // Auch ohne Strategie in der Adresse: der Datenvorrat zeigt sonst die Liste der alten Wahl.
    const plain = new URL(switchHref("/aktie/MBG.XETRA", `?von=${encodeURIComponent("/vorrat")}`, "dividendenrendite"), "http://x");
    expect(plain.searchParams.get("von")).toBe("/vorrat?strategie=dividendenrendite");
    // Andere Herkunft ohne Strategie bleibt, wie sie ist.
    expect(switchHref("/aktie/MBG.XETRA", "?von=%2Fportfolio%2F2", "dividendenrendite")).toBe(
      "/aktie/MBG.XETRA?von=%2Fportfolio%2F2&strategie=dividendenrendite",
    );
  });

  it("verwirft die Vorschau eines Portfolios, die zur alten Wahl gehörte", () => {
    expect(switchHref("/portfolio/2", "?vorschau=dividendenrendite%3Atop10", "rueckflussrendite")).toBe(
      "/portfolio/2?strategie=rueckflussrendite",
    );
  });

  it("führt von einer Funktionalität auf die Übersicht der Szenarien", () => {
    expect(switchHref("/strategie/szenarien/sonderdividenden", "?strategie=dividendenrendite", "rueckflussrendite")).toBe(
      "/strategie/szenarien?strategie=rueckflussrendite",
    );
  });
});

describe("proxy", () => {
  beforeEach(() => {
    vi.stubEnv("CF_ACCESS_TEAM_DOMAIN", "");
    vi.stubEnv("CF_ACCESS_AUD", "");
    vi.stubEnv("INVESTING_DEV_USER", "nutzer@example.org");
  });
  afterEach(() => vi.unstubAllEnvs());

  const cookieOf = async (url: string, cookie?: string, headers: Record<string, string> = {}) => {
    const request = new NextRequest(url, { headers: { ...headers, ...(cookie ? { cookie: `${STRATEGY_COOKIE}=${cookie}` } : {}) } });
    return (await proxy(request)).cookies.get(STRATEGY_COOKIE)?.value;
  };

  it("merkt die Strategie aus der Adresse", async () => {
    expect(await cookieOf("http://localhost/?strategie=dividendenrendite")).toBe("dividendenrendite");
  });

  it("lässt das Cookie, wenn es schon stimmt oder der Wert nicht passt", async () => {
    expect(await cookieOf("http://localhost/?strategie=dividendenrendite", "dividendenrendite")).toBeUndefined();
    expect(await cookieOf("http://localhost/?strategie=%3Cb%3E")).toBeUndefined();
  });

  it("merkt sich keine unbekannte Strategie und lässt die gemerkte stehen", async () => {
    expect(await cookieOf("http://localhost/?strategie=rueckfluss", "dividendenrendite")).toBeUndefined();
    expect(knownStrategy("rueckfluss")).toBeNull();
    expect(knownStrategy("dividendenrendite")).toBe("dividendenrendite");
  });

  it("übergeht vorab geladene Seiten, die der Nutzer nicht gewählt hat", async () => {
    // Ohne diese Einstellung entfernt Next.js die Header vor dem Proxy, und die Prüfung hier liefe ins Leere.
    expect(nextConfig.skipProxyUrlNormalize).toBe(true);
    expect(await cookieOf("http://localhost/?strategie=dividendenrendite", undefined, { "next-router-prefetch": "1" })).toBeUndefined();
    expect(await cookieOf("http://localhost/?strategie=dividendenrendite", undefined, { purpose: "prefetch" })).toBeUndefined();
  });

  it("lässt ohne Anmeldung niemanden herein, auch nicht mit einem erfundenen Token (ADR 0003)", async () => {
    vi.stubEnv("INVESTING_DEV_USER", "");
    const denied = await proxy(new NextRequest("http://localhost/portfolio"));
    expect(denied.status).toBe(403);
    expect(await denied.text()).toContain("Kein Zugang");
    vi.stubEnv("CF_ACCESS_TEAM_DOMAIN", "team.example.org");
    vi.stubEnv("CF_ACCESS_AUD", "aud");
    vi.stubEnv("INVESTING_DEV_USER", "nutzer@example.org");
    const forged = await proxy(new NextRequest("http://localhost/", { headers: { "cf-access-jwt-assertion": "a.b.c" } }));
    expect(forged.status).toBe(403);
    // Unter `next dev` gilt der feste Nutzer, auch wenn .env.local die Access-Einstellung für den LXC mitträgt.
    vi.stubEnv("NODE_ENV", "development");
    expect((await proxy(new NextRequest("http://localhost/"))).status).toBe(200);
  });

  it("prüft alles außer Dateien von Next.js, Symbolen und /healthz", () => {
    const matcher = new RegExp(`^${proxyConfig.matcher[0]!}$`);
    expect(matcher.test("/portfolio/1")).toBe(true);
    expect(matcher.test("/")).toBe(true);
    expect(matcher.test("/healthz")).toBe(false);
    expect(matcher.test("/_next/static/chunk.js")).toBe(false);
  });
});
