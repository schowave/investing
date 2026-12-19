import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "../proxy.ts";
import { knownStrategy, rememberedStrategy, STRATEGY_COOKIE, strategyParam, switchHref, switchNote } from "./strategyChoice.ts";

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

describe("switchNote", () => {
  it("sagt, wo die Wahl nicht gilt", () => {
    expect(switchNote("/portfolio/2")).toMatch(/eigenen Strategie/);
    expect(switchNote("/aktie/MBG.XETRA")).toMatch(/Rückflussrendite/);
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
  const cookieOf = (url: string, cookie?: string, headers: Record<string, string> = {}) => {
    const request = new NextRequest(url, { headers: { ...headers, ...(cookie ? { cookie: `${STRATEGY_COOKIE}=${cookie}` } : {}) } });
    return proxy(request).cookies.get(STRATEGY_COOKIE)?.value;
  };

  it("merkt die Strategie aus der Adresse", () => {
    expect(cookieOf("http://localhost/?strategie=dividendenrendite")).toBe("dividendenrendite");
  });

  it("lässt das Cookie, wenn es schon stimmt oder der Wert nicht passt", () => {
    expect(cookieOf("http://localhost/?strategie=dividendenrendite", "dividendenrendite")).toBeUndefined();
    expect(cookieOf("http://localhost/?strategie=%3Cb%3E")).toBeUndefined();
  });

  it("merkt sich keine unbekannte Strategie und lässt die gemerkte stehen", () => {
    expect(cookieOf("http://localhost/?strategie=rueckfluss", "dividendenrendite")).toBeUndefined();
    expect(knownStrategy("rueckfluss")).toBeNull();
    expect(knownStrategy("dividendenrendite")).toBe("dividendenrendite");
  });

  it("übergeht vorab geladene Seiten, die der Nutzer nicht gewählt hat", () => {
    expect(cookieOf("http://localhost/?strategie=dividendenrendite", undefined, { "next-router-prefetch": "1" })).toBeUndefined();
    expect(cookieOf("http://localhost/?strategie=dividendenrendite", undefined, { purpose: "prefetch" })).toBeUndefined();
  });
});
