import { beforeEach, describe, expect, it, vi } from "vitest";
import { Credentials } from "../data/credentials.ts";
import { Database } from "../data/db.ts";
import { DIVIDENDENRENDITE } from "../strategies/dividendenrendite/index.ts";
import { LEVELS_VERSION } from "../strategies/rueckflussrendite/judgement/factors.ts";
import { stock } from "../test/fixtures.ts";
import { ADMIN, signInAs } from "../test/session.ts";
import { UNDO_MAX } from "./pruneGroups.ts";

// redirect() und forbidden() beenden eine Server Action in Next.js mit einer Ausnahme; hier ebenso, mit dem Ziel als Text.
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
  forbidden: () => {
    throw new Error("forbidden");
  },
}));
const refresh = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: () => {}, refresh: () => refresh() }));
const cookieJar = new Map<string, string>();
vi.mock("next/headers", async () => {
  const { cookieStore } = await import("../test/session.ts");
  return { cookies: async () => cookieStore(cookieJar), headers: async () => new Headers() };
});
let db: Database;
let openIds: string[] = [];
vi.mock("./server.ts", () => ({
  database: () => db,
  today: () => "2026-11-19",
  watchlistRanking: () => ({ incomplete: openIds.map((id) => ({ stock: { id } })) }),
  chosenStrategy: async () => ({ id: "rueckflussrendite" }),
  credentials: () => new Credentials(db),
}));
// Jev und die Recherche laufen nicht wirklich; der Test entscheidet, ob die Einstufung gelingt.
const judgeStock = vi.fn();
vi.mock("../strategies/rueckflussrendite/judgement/judge.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../strategies/rueckflussrendite/judgement/judge.ts")>()),
  judgeStock: (...args: unknown[]) => judgeStock(...args),
}));

const {
  addStocks,
  cancelJob,
  createModelPortfolios,
  createPortfolio,
  deletePortfolio,
  acknowledgeProfit,
  confirmStockData,
  refreshStockData,
  withdrawStockData,
  requestJudgement,
  prepareCandidatesFor,
  saveHoldings,
  saveInputs,
  saveManualPrice,
  setAutoSync,
  setPortfolioSelection,
  setPortfolioStrategy,
  setPortfolioSource,
  setWatched,
  startHistory,
  startDataCheck,
  startIndexImport,
  startJudging,
  startJudgingOpen,
  startRefresh,
  startSync,
  startWikifolioSync,
  submitScenarioFeedback,
  unwatchStocks,
  rewatchStocks,
} = await import("./actions.ts");

const form = (fields: Record<string, string>) => {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
};
const london = { ...stock, id: "IMB.LSE", priceCurrency: "GBP", reportingCurrency: "GBP", priceDivisor: 100 };

beforeEach(() => {
  vi.unstubAllEnvs();
  signInAs(ADMIN, true);
  cookieJar.clear();
  db = new Database(":memory:");
  db.addStockIfMissing(london);
});

describe("Server Actions", () => {
  it("speichert einen Handkurs mit Dezimalkomma in der Einheit der Notiz", async () => {
    await expect(saveManualPrice("IMB.LSE", form({ price: "28,5" }))).rejects.toThrow(
      "redirect:/aktie/IMB.LSE?ansicht=bewertung&gespeichert=1",
    );
    expect(db.latestPrice("IMB.LSE")).toEqual({ date: "2026-11-19", close: 28.5 });
  });

  it.each(["0", "-3", "abc", "", "1.2.3"])("weist den Kurs %j zurück", async (price) => {
    await expect(saveManualPrice("IMB.LSE", form({ price }))).rejects.toThrow(/fehler=Der\+Kurs/);
    expect(db.latestPrice("IMB.LSE")).toBeNull();
  });

  it("stellt die Auswahl eines Portfolios um und weist Unbekanntes ab", async () => {
    const id = db.createPortfolio("Wikifolio", "fokussiert");
    await expect(setPortfolioSelection(id, form({ auswahl: "bestand" }))).rejects.toThrow(`redirect:/portfolio/${id}`);
    expect(db.portfolio(id)!.selection).toBe("bestand");
    await expect(setPortfolioSelection(id, form({ auswahl: "alles" }))).rejects.toThrow(/fehler=Unbekannte/);
    await expect(setPortfolioSelection(9999, form({ auswahl: "bestand" }))).rejects.toThrow("redirect:/portfolio");
    const model = db.createPortfolio("Muster", "fokussiert", "muster", {}, "rueckflussrendite", 0, "2026-11-19");
    await expect(setPortfolioSelection(model, form({ auswahl: "bestand" }))).rejects.toThrow(/fehler=Ein%20Musterportfolio/);
    expect(db.portfolio(model)!.selection).toBe("watchlist");
  });

  it("wechselt die Strategie eines Portfolios und weist Unbekanntes ab", async () => {
    const id = db.createPortfolio("Depot", "fokussiert");
    await expect(setPortfolioStrategy(id, form({ strategie: "dividendenrendite:top10" }))).rejects.toThrow(`redirect:/portfolio/${id}`);
    expect(db.portfolio(id)).toMatchObject({ strategy: "dividendenrendite", profile: "top10" });
    await expect(setPortfolioStrategy(id, form({ strategie: "rueckflussrendite:top10" }))).rejects.toThrow(/fehler=Unbekannte/);
    await expect(setPortfolioStrategy(9999, form({ strategie: "rueckflussrendite:global" }))).rejects.toThrow("redirect:/portfolio");
  });

  it("legt Portfolios mit Strategie und Profil an und weist unbekannte Paare ab", async () => {
    await expect(createPortfolio(form({ name: "  ", strategie: "rueckflussrendite:global" }))).rejects.toThrow(/fehler=Bitte/);
    await expect(createPortfolio(form({ name: " Depot ", strategie: "rueckflussrendite:global" }))).rejects.toThrow(
      "redirect:/portfolio/1",
    );
    await expect(createPortfolio(form({ name: "Hochzins", strategie: "dividendenrendite:top10" }))).rejects.toThrow(
      "redirect:/portfolio/2",
    );
    await expect(createPortfolio(form({ name: "Falsch", strategie: "dividendenrendite:global" }))).rejects.toThrow(/fehler=Unbekannte/);
    await expect(createPortfolio(form({ name: "Falsch", strategie: "erfunden:top10" }))).rejects.toThrow(/fehler=Unbekannte/);
    expect(db.portfolios().map((p) => [p.name, p.strategy, p.profile])).toEqual([
      ["Depot", "rueckflussrendite", "global"],
      ["Hochzins", "dividendenrendite", "top10"],
    ]);
    // Danach steht die Übersicht mit dem Namen des gelöschten da; ein unbekanntes meldet nichts.
    await expect(deletePortfolio(1)).rejects.toThrow("redirect:/portfolio?geloescht=Depot");
    expect(db.portfolios().map((p) => p.name)).toEqual(["Hochzins"]);
    await expect(deletePortfolio(1)).rejects.toThrow(/^redirect:\/portfolio$/);
  });

  it("speichert Barbestand, sonstige Anlagen und Stückzahlen; leer heißt 0", async () => {
    const id = db.createPortfolio("Depot", "fokussiert");
    db.setHolding(id, "IMB.LSE", 5);
    await expect(saveHoldings(id, form({ cash: "1.000,5", other: "" }))).rejects.toThrow(/fehler=Barbestand/);
    await expect(saveHoldings(id, form({ cash: "1000,5", other: "", "shares:IMB.LSE": "12" }))).rejects.toThrow(/gespeichert=1/);
    expect(db.portfolio(id)).toMatchObject({ cashEur: 1000.5, otherEur: 0 });
    expect(db.holdings(id).get("IMB.LSE")).toBe(12);
    // Einstand: eine Zahl ab 0, leer heißt unbekannt, ohne Stückzahl fällt er weg.
    await expect(saveHoldings(id, form({ "shares:IMB.LSE": "12", "cost:IMB.LSE": "x" }))).rejects.toThrow(/fehler=Einstand/);
    await expect(saveHoldings(id, form({ "shares:IMB.LSE": "12", "cost:IMB.LSE": "300" }))).rejects.toThrow(/gespeichert=1/);
    expect(db.holdingCosts(id)).toEqual(new Map([["IMB.LSE", 300]]));
    await expect(saveHoldings(id, form({ "shares:IMB.LSE": "12", "cost:IMB.LSE": "" }))).rejects.toThrow(/gespeichert=1/);
    expect(db.holdingCosts(id).size).toBe(0);
    await expect(saveHoldings(id, form({ "shares:IMB.LSE": "", "cost:IMB.LSE": "300" }))).rejects.toThrow(/gespeichert=1/);
    expect(db.holdingCosts(id).size).toBe(0);
    await expect(saveHoldings(id, form({ "shares:IMB.LSE": "12" }))).rejects.toThrow(/gespeichert=1/);
    await expect(saveHoldings(id, form({ "shares:IMB.LSE": "-1" }))).rejects.toThrow(/fehler=IMB.LSE/);
    await expect(saveHoldings(id, form({}))).rejects.toThrow(/gespeichert=1/);
    expect(db.holdings(id).size).toBe(0);
    await expect(saveHoldings(999, form({}))).rejects.toThrow("redirect:/portfolio");
  });

  it("legt ein Musterportfolio mit Startkapital an und lässt seinen Bestand nicht von Hand ändern", async () => {
    const fields = { name: "Probe", strategie: "dividendenrendite:top10", art: "muster", depot: "", wikifolio: "" };
    await expect(createPortfolio(form({ ...fields, start: "0" }))).rejects.toThrow(/fehler=Startkapital/);
    await expect(createPortfolio(form({ ...fields, start: "viel" }))).rejects.toThrow(/fehler=Startkapital/);
    await expect(createPortfolio(form({ ...fields, start: "5000,50" }))).rejects.toThrow("redirect:/portfolio/1");
    // Ohne Kandidaten bleibt alles Bargeld; der Start steht trotzdem fest.
    expect(db.portfolio(1)).toMatchObject({
      source: "muster",
      strategy: "dividendenrendite",
      cashEur: 5000.5,
      startEur: 5000.5,
      startedOn: "2026-11-19",
    });
    expect(db.portfolioSnapshots(1, 5)).toHaveLength(1);
    await expect(createPortfolio(form({ ...fields, start: "" }))).rejects.toThrow("redirect:/portfolio/2");
    expect(db.portfolio(2)!.cashEur).toBe(100_000);
    await expect(saveHoldings(1, form({ cash: "1" }))).rejects.toThrow(/fehler=Ein%20Musterportfolio/);
    expect(db.portfolio(1)!.cashEur).toBe(5000.5);
    // Strategie und Art bleiben, und kein echtes Portfolio wird nachträglich zum Musterportfolio.
    await expect(setPortfolioStrategy(1, form({ strategie: "rueckflussrendite:global" }))).rejects.toThrow(/fehler=Ein%20Musterportfolio/);
    const hand = { art: "hand", depot: "", wikifolio: "" };
    await expect(setPortfolioSource(1, form(hand))).rejects.toThrow(/fehler=Ein%20Musterportfolio/);
    const own = db.createPortfolio("Depot", "fokussiert");
    await expect(setPortfolioSource(own, form({ ...hand, art: "muster" }))).rejects.toThrow(/fehler=Ein%20Musterportfolio/);
    expect(db.portfolio(1)).toMatchObject({ source: "muster", strategy: "dividendenrendite" });
    expect(db.portfolio(own)!.source).toBe("hand");
  });

  it("legt fehlende Musterportfolios für jedes Paar aus Strategie und Profil an, vorhandene nicht noch einmal", async () => {
    db.createPortfolio("Eigenes Muster", "top10", "muster", {}, "dividendenrendite", 1);
    await expect(createModelPortfolios()).rejects.toThrow("redirect:/portfolio");
    const models = db.portfolios().filter((p) => p.source === "muster");
    expect(models.map((p) => `${p.strategy}:${p.profile}`).sort()).toEqual([
      "dividendenrendite:top10",
      "rueckflussrendite:fokussiert",
      "rueckflussrendite:global",
    ]);
    expect(models.find((p) => p.name === "Muster Rückflussrendite · global")!.cashEur).toBe(100_000);
    await expect(createModelPortfolios()).rejects.toThrow("redirect:/portfolio");
    expect(db.portfolios()).toHaveLength(3);
  });

  it("zählt ein Musterportfolio mit veraltetem Profil wie die Übersicht als das Paar, nach dem es rechnet", async () => {
    // Profil „top10“ gibt es bei der Rückflussrendite nicht: Das Portfolio rechnet nach ihrem ersten Profil, fokussiert.
    db.createPortfolio("Alt", "top10", "muster", {}, "rueckflussrendite", 100_000, "2026-12-01");
    await expect(createModelPortfolios()).rejects.toThrow("redirect:/portfolio");
    const models = db.portfolios().filter((p) => p.source === "muster");
    expect(models.map((p) => p.name).sort()).toEqual(["Alt", "Muster Höchste Dividendenrendite", "Muster Rückflussrendite · global"]);
  });

  it("nimmt ausgewählte Titel aus der Watchlist und übergeht unbekannte", async () => {
    db.addStockIfMissing({ ...stock, id: "B.US", watched: true });
    db.addStockIfMissing({ ...stock, id: "C.US", watched: true });
    db.setWatched("rueckflussrendite", "IMB.LSE", true);
    const own = () => db.watchlistIds("rueckflussrendite");
    const data = new FormData();
    data.append("strategie", "rueckflussrendite");
    for (const id of ["IMB.LSE", "B.US", "FEHLT.US"]) data.append("ids", id);
    await expect(unwatchStocks(data)).rejects.toThrow("redirect:/?entfernt=IMB.LSE%2CB.US");
    expect(["IMB.LSE", "B.US", "C.US"].map((id) => own().has(id))).toEqual([false, false, true]);
    // Die Watchlist der anderen Strategie bleibt, wie sie war.
    expect(db.watchlistIds("dividendenrendite").has("B.US")).toBe(true);
    const empty = new FormData();
    empty.append("strategie", "rueckflussrendite");
    await expect(unwatchStocks(empty)).rejects.toThrow(/^redirect:\/$/);
    expect(own().has("C.US")).toBe(true);

    // Rückgängig bringt genau die entfernten zurück.
    const undo = new FormData();
    undo.append("strategie", "rueckflussrendite");
    for (const id of ["IMB.LSE", "B.US", "FEHLT.US"]) undo.append("ids", id);
    await expect(rewatchStocks(undo)).rejects.toThrow(/^redirect:\/$/);
    expect(["IMB.LSE", "B.US", "C.US"].map((id) => own().has(id))).toEqual([true, true, true]);
  });

  it("trägt beim Ausmisten vieler Titel nur die Zahl weiter", async () => {
    const data = new FormData();
    data.append("strategie", "rueckflussrendite");
    for (let i = 0; i <= UNDO_MAX; i++) {
      db.addStockIfMissing({ ...stock, id: `T${i}.US`, watched: true });
      data.append("ids", `T${i}.US`);
    }
    await expect(unwatchStocks(data)).rejects.toThrow(`redirect:/?entfernt=${UNDO_MAX + 1}`);
  });

  it("springt nach dem Merken nur innerhalb der Anwendung zurück", async () => {
    await expect(setWatched("rueckflussrendite", "IMB.LSE", false, "/vorrat?q=imb")).rejects.toThrow("redirect:/vorrat?q=imb");
    expect(db.watchlistIds("rueckflussrendite").has("IMB.LSE")).toBe(false);
    // Nur die Watchlist dieser Strategie.
    expect(db.watchlistIds("dividendenrendite").has("IMB.LSE")).toBe(true);
    await expect(setWatched("rueckflussrendite", "IMB.LSE", true, "https://example.com")).rejects.toThrow(/^redirect:\/$/);
    await expect(setWatched("rueckflussrendite", "IMB.LSE", true, "//example.com")).rejects.toThrow(/^redirect:\/$/);
    await expect(setWatched("rueckflussrendite", "IMB.LSE", true, "/\\example.com")).rejects.toThrow(/^redirect:\/$/);
    await expect(setWatched("erfunden", "IMB.LSE", true, "/")).rejects.toThrow();
  });

  it("speichert Eingaben, leert manuelle Werte und meldet ungültige", async () => {
    await expect(saveInputs("UNBEKANNT", form({}))).rejects.toThrow(/^redirect:\/$/);
    db.setManualInput("IMB.LSE", "risk.forecast", 0.05, "Notiz bleibt");
    await expect(saveInputs("IMB.LSE", form({ growth: "2,3", "risk.forecast": "4" }))).rejects.toThrow(/gespeichert=1/);
    expect(db.manualInputs("IMB.LSE").map((i) => [i.key, i.value, i.note])).toEqual([
      ["growth", 0.023, ""],
      ["risk.forecast", 0.04, "Notiz bleibt"],
    ]);
    await expect(saveInputs("IMB.LSE", form({ growth: "viel" }))).rejects.toThrow(/fehler=/);
    await expect(saveInputs("IMB.LSE", form({}))).rejects.toThrow(/gespeichert=1/);
    expect(db.manualInputs("IMB.LSE")).toEqual([]);
  });

  it("speichert eine Begründung je Faktor und mit „nur“ allein die genannten Eingaben", async () => {
    db.setManualInput("IMB.LSE", "growth", 0.02, "");
    await expect(
      saveInputs("IMB.LSE", form({ nur: "risk.forecast,risk.management", "risk.forecast": "5", "risk.management": "0", growth: "" })),
    ).rejects.toThrow(/gespeichert=1/);
    expect(db.manualInputs("IMB.LSE").map((i) => [i.key, i.value])).toEqual([
      ["growth", 0.02],
      ["risk.forecast", 0.05],
      ["risk.management", 0],
    ]);
    await expect(
      saveInputs(
        "IMB.LSE",
        form({ nur: "risk.forecast", "risk.forecast": "0", "notiz.risk.forecast": "Vorschlag 5 %, ich 0 %: Marke trägt" }),
      ),
    ).rejects.toThrow(/gespeichert=1/);
    expect(db.manualInputs("IMB.LSE").find((i) => i.key === "risk.forecast")).toMatchObject({
      value: 0,
      note: "Vorschlag 5 %, ich 0 %: Marke trägt",
    });
  });

  it("öffnet mit „Speichern und weiter“ die nächste Bewertung und nennt dort den gespeicherten Titel", async () => {
    db.addStockIfMissing({ ...stock, id: "B.US", watched: true });
    await expect(saveInputs("IMB.LSE", form({ growth: "2", weiter: "B.US" }))).rejects.toThrow(
      "redirect:/aktie/B.US?ansicht=bewertung&gespeichert=IMB.LSE#urteil",
    );
    expect(db.manualInputs("IMB.LSE").map((i) => i.key)).toEqual(["growth"]);
    // Ein unbekannter oder derselbe Titel bleibt beim gewohnten Speichern.
    await expect(saveInputs("IMB.LSE", form({ weiter: "FEHLT.US" }))).rejects.toThrow(/IMB\.LSE\?ansicht=bewertung&gespeichert=1$/);
    await expect(saveInputs("IMB.LSE", form({ weiter: "IMB.LSE" }))).rejects.toThrow(/IMB\.LSE\?ansicht=bewertung&gespeichert=1$/);
  });

  it("stellt das Einstufen eines Titels ein und bleibt auf der Seite (Spezifikation 6, Läufe im Hintergrund)", async () => {
    vi.stubEnv("JUDGE_LLM", "gemini");
    vi.stubEnv("RESEARCH_LLM", "gemini");
    vi.stubEnv("GEMINI_API_KEY", "test");
    await expect(requestJudgement("UNBEKANNT", form({}))).rejects.toThrow(/^redirect:\/$/);
    refresh.mockClear();
    await requestJudgement("IMB.LSE", form({ research: "off" }));
    expect(refresh).toHaveBeenCalledOnce();
    expect(db.activeJobs().map((j) => [j.kind, j.args])).toEqual([["judge", { ids: ["IMB.LSE"], research: false }]]);
    // Ein zweiter Klick, solange der Titel eingestuft wird, stellt nichts ein.
    await requestJudgement("IMB.LSE", form({ research: "on", fresh: "1" }));
    expect(db.activeJobs()).toHaveLength(1);
    db.finishJob(db.activeJobs()[0]!.id, "done", "", "");
    await requestJudgement("IMB.LSE", form({ research: "on", fresh: "1" }));
    expect(db.activeJobs().map((j) => j.args)).toEqual([{ ids: ["IMB.LSE"], research: true, fresh: true }]);
    expect(judgeStock).not.toHaveBeenCalled();
    vi.stubEnv("GEMINI_API_KEY", "");
    await expect(requestJudgement("IMB.LSE", form({ research: "off" }))).rejects.toThrow(
      /ansicht=bewertung&fehler=Der\+Schl%C3%BCssel\+f%C3%BCr\+Gemini/,
    );
  });

  it("behält den Ursprung der Aktienseite durch Speichern, Fehler, Jev und Aktualisieren", async () => {
    const von = "/portfolio/2";
    await expect(saveInputs("IMB.LSE", form({ growth: "2", von }))).rejects.toThrow(
      "redirect:/aktie/IMB.LSE?von=%2Fportfolio%2F2&ansicht=bewertung&gespeichert=1",
    );
    await expect(saveInputs("IMB.LSE", form({ growth: "viel", von }))).rejects.toThrow(/von=%2Fportfolio%2F2&ansicht=bewertung&fehler=/);
    await expect(saveManualPrice("IMB.LSE", form({ price: "12,5", von }))).rejects.toThrow(
      /von=%2Fportfolio%2F2&ansicht=bewertung&gespeichert=1/,
    );
  });

  it("bleibt nach dem Speichern in der Ansicht der Strategie und nimmt die Rückkehradresse des nächsten Titels", async () => {
    db.addStockIfMissing({ ...stock, id: "B.US" });
    const strategie = "rueckflussrendite";
    await expect(saveInputs("IMB.LSE", form({ growth: "2", strategie }))).rejects.toThrow(
      "redirect:/aktie/IMB.LSE?strategie=rueckflussrendite&ansicht=bewertung&gespeichert=1",
    );
    await expect(
      saveInputs("IMB.LSE", form({ growth: "2", strategie, von: "/vorrat", weiter: "B.US", weiterVon: "/vorrat?seite=2" })),
    ).rejects.toThrow(
      "redirect:/aktie/B.US?von=%2Fvorrat%3Fseite%3D2&strategie=rueckflussrendite&ansicht=bewertung&gespeichert=IMB.LSE#urteil",
    );
  });

  it("ignoriert einen fremden Ursprung", async () => {
    await expect(saveInputs("IMB.LSE", form({ growth: "2", von: "https://example.com" }))).rejects.toThrow(
      "redirect:/aktie/IMB.LSE?ansicht=bewertung&gespeichert=1",
    );
  });

  it("vermerkt einen unverändert übernommenen Jev-Vorschlag in der Notiz", async () => {
    db.saveJudgement("IMB.LSE", {
      createdAt: "2026-11-18T10:00:00.000Z",
      judgeModel: "jev-test",
      researchModel: null,
      research: null,
      researchedAt: null,
      sources: [],
      proposals: {
        forecast: { value: 0.1, confidence: 0.7, probabilities: { "1": 1 } },
        management: { value: 0, confidence: 0.6, probabilities: {} },
      },
      levelsVersion: LEVELS_VERSION,
    });
    await expect(saveInputs("IMB.LSE", form({ "risk.forecast": "10", "risk.management": "5" }))).rejects.toThrow(/gespeichert=1/);
    expect(db.manualInputs("IMB.LSE").map((i) => [i.key, i.note])).toEqual([
      ["risk.forecast", "Jev-Vorschlag vom 2026-11-18 übernommen"],
      ["risk.management", ""],
    ]);
  });

  it("vermerkt nichts, wenn die Einstufung nach älteren Stufen entstand", async () => {
    db.saveJudgement("IMB.LSE", {
      createdAt: "2026-11-18T10:00:00.000Z",
      judgeModel: "jev-test",
      researchModel: null,
      research: null,
      researchedAt: null,
      sources: [],
      proposals: { forecast: { value: 0.1, confidence: 0.7, probabilities: { "1": 1 } } },
      levelsVersion: LEVELS_VERSION - 1,
    });
    await expect(saveInputs("IMB.LSE", form({ "risk.forecast": "10" }))).rejects.toThrow(/gespeichert=1/);
    expect(db.manualInputs("IMB.LSE").map((i) => [i.key, i.note])).toEqual([["risk.forecast", ""]]);
  });

  it("schaltet den nächtlichen Abgleich aus und wieder ein, der Standard ist an", async () => {
    expect(db.autoSync()).toBe(true);
    await expect(setAutoSync(form({ automatisch: "aus" }))).rejects.toThrow(/^redirect:\/abgleich$/);
    expect(db.autoSync()).toBe(false);
    await expect(setAutoSync(form({ automatisch: "vielleicht" }))).rejects.toThrow(/fehler=/);
    expect(db.autoSync()).toBe(false);
    await expect(setAutoSync(form({ automatisch: "an" }))).rejects.toThrow(/^redirect:\/abgleich$/);
    expect(db.autoSync()).toBe(true);
  });

  it("stellt Läufe ein, fasst Doppelklicks zusammen und bricht sie ab", async () => {
    await expect(startSync("/abgleich")).rejects.toThrow("redirect:/abgleich?lauf=1");
    await expect(startSync("https://example.com")).rejects.toThrow("redirect:/abgleich?lauf=1");
    // Von der Aktienseite ohne Umleiten: kein Sprung nach oben, die Seite zeigt den Lauf selbst.
    refresh.mockClear();
    await refreshStockData("IMB.LSE", form({}));
    expect(refresh).toHaveBeenCalledOnce();
    await expect(refreshStockData("FEHLT", form({}))).rejects.toThrow(/^redirect:\/$/);
    expect(db.activeJobs().map((j) => [j.kind, j.args])).toEqual([
      ["sync", {}],
      ["stock-refresh", { id: "IMB.LSE" }],
    ]);
    await expect(cancelJob(1)).rejects.toThrow("redirect:/abgleich");
    expect(db.job(1)!.status).toBe("cancelled");
  });

  it("bereitet Kandidaten für ein Portfolio vor: sofort als Lauf oder jede Nacht, nur als Verwalter", async () => {
    const id = db.createPortfolio("Depot", "fokussiert");
    const page = `/portfolio/${id}`;
    await expect(prepareCandidatesFor(id, form({ anzahl: "11" }))).rejects.toThrow(/fehler=Bitte%20eine%20Zahl%20von%200%20bis%2010/);
    await expect(prepareCandidatesFor(id, form({ anzahl: "drei" }))).rejects.toThrow(/fehler=Bitte/);

    // Die Zahl für die Nacht braucht keinen Schlüssel; der Lauf selbst schon.
    vi.stubEnv("JUDGE_LLM", "gemini");
    vi.stubEnv("RESEARCH_LLM", "gemini");
    vi.stubEnv("GEMINI_API_KEY", "");
    await expect(prepareCandidatesFor(id, form({ anzahl: "3", nachts: "" }))).rejects.toThrow(`redirect:${page}?gespeichert=1`);
    expect(db.portfolio(id)!.autoCandidates).toBe(3);
    await expect(prepareCandidatesFor(id, form({ anzahl: "2" }))).rejects.toThrow(/fehler=Der%20Schl%C3%BCssel%20f%C3%BCr%20Gemini/);
    expect(db.activeJobs()).toEqual([]);

    vi.stubEnv("GEMINI_API_KEY", "test");
    await prepareCandidatesFor(id, form({ anzahl: "2" })).catch(() => undefined);
    expect(db.activeJobs()).toMatchObject([{ kind: "candidates", args: { portfolioId: id, count: 2, research: true } }]);
    await expect(prepareCandidatesFor(id, form({ anzahl: "0", nachts: "" }))).rejects.toThrow(`redirect:${page}?gespeichert=1`);
    expect(db.portfolio(id)!.autoCandidates).toBe(0);

    signInAs("kollege@example.org");
    await expect(prepareCandidatesFor(id, form({ anzahl: "2" }))).rejects.toThrow("forbidden");
  });

  it("setzt die Bestandsquelle wikifolio, gleicht gleich ab und sperrt die Pflege von Hand", async () => {
    const id = db.createPortfolio("Wikifolio", "fokussiert");
    const page = `/portfolio/${id}`;
    // Ohne Schlüssel bleibt ein Wikifolio von Hand pflegbar und wird nicht abgeglichen.
    await expect(setPortfolioSource(id, form({ art: "wikifolio", wikifolio: "wf0shysel" }))).rejects.toThrow(
      `redirect:${page}?gespeichert=1`,
    );
    expect(db.portfolio(id)).toMatchObject({ source: "wikifolio", wikifolio: "WF0SHYSEL" });
    await expect(saveHoldings(id, form({ cash: "5" }))).rejects.toThrow(`redirect:${page}?gespeichert=1`);
    vi.stubEnv("WIKIFOLIO_CLIENT_API_KEY", "c");
    vi.stubEnv("WIKIFOLIO_USER_API_KEY", "u");
    await expect(setPortfolioSource(id, form({ art: "wikifolio", wikifolio: "wf0shysel" }))).rejects.toThrow(`redirect:${page}?lauf=1`);
    expect(db.portfolio(id)!.wikifolio).toBe("WF0SHYSEL");
    expect(db.job(1)!).toMatchObject({ kind: "wikifolio", args: { portfolioId: id, reloadUniverse: false } });

    // Mit Schlüsseln kommt der Bestand aus wikifolio; von Hand gesetzte 5 € bleiben, bis der Abgleich sie ersetzt.
    await expect(saveHoldings(id, form({ cash: "7" }))).rejects.toThrow(/fehler=Der%20Bestand%20kommt%20aus%20wikifolio/);
    expect(db.portfolio(id)!.cashEur).toBe(5);

    // Der Knopf bleibt auf der Seite; ein zweiter Klick, solange der Lauf wartet, stellt keinen zweiten ein.
    db.finishJob(1, "done", "fertig", "");
    await startWikifolioSync(id);
    await startWikifolioSync(id);
    expect(db.activeJobs()).toMatchObject([{ kind: "wikifolio", args: { portfolioId: id } }]);
    await expect(setPortfolioSource(id, form({ art: "wikifolio", wikifolio: "kein symbol" }))).rejects.toThrow(
      /fehler=Symbol%20des%20Wikifolios/,
    );
    expect(db.portfolio(id)!.wikifolio).toBe("WF0SHYSEL");

    await expect(setPortfolioSource(id, form({ art: "hand", wikifolio: "WF0SHYSEL" }))).rejects.toThrow(`redirect:${page}?gespeichert=1`);
    expect(db.portfolio(id)).toMatchObject({ source: "hand", wikifolio: null });
    // Ein ausgeblendetes Feld einer anderen Art zählt nicht, auch nicht mit ungültigem Inhalt.
    await expect(setPortfolioSource(id, form({ art: "hand", wikifolio: "kein symbol", depot: "FREMD" }))).rejects.toThrow(
      `redirect:${page}?gespeichert=1`,
    );
    await expect(setPortfolioSource(999, form({ wikifolio: "" }))).rejects.toThrow("redirect:/portfolio");
  });

  it("legt Portfolios mit Art und bekanntem Depot an und stellt die Art um", async () => {
    db.rememberComdirectDepots([{ id: "D1", displayId: "123" }], "2026-12-02T05:00:00Z");
    await expect(createPortfolio(form({ name: "Depot", art: "comdirect", depot: "D1" }))).rejects.toThrow("redirect:/portfolio/1");
    expect(db.portfolio(1)).toMatchObject({ source: "comdirect", comdirectDepotId: "D1", wikifolio: null });
    await expect(createPortfolio(form({ name: "Depot", art: "comdirect", depot: "FREMD" }))).rejects.toThrow(/fehler=Unbekanntes%20Depot/);
    await expect(createPortfolio(form({ name: "WF", art: "wikifolio", wikifolio: "wf0abc", depot: "D1" }))).rejects.toThrow(
      "redirect:/portfolio/2",
    );
    expect(db.portfolio(2)).toMatchObject({ source: "wikifolio", wikifolio: "WF0ABC", comdirectDepotId: null });
    await expect(setPortfolioSource(1, form({ art: "comdirect", depot: "" }))).rejects.toThrow("redirect:/portfolio/1?gespeichert=1");
    expect(db.portfolio(1)!.comdirectDepotId).toBe("D1");
    expect(db.comdirectDepots(1)).toEqual([{ id: "D1", displayId: "123" }]);
  });

  it("liest ISINs und Symbole aus dem Textfeld", async () => {
    await expect(addStocks(form({ titel: "Depot: GB0004544929 5 Stück; kap.il, KSPI.US" }))).rejects.toThrow("redirect:/vorrat?lauf=1");
    expect(db.job(1)!.args).toEqual({
      isins: ["GB0004544929"],
      symbols: ["KAP.IL", "KSPI.US"],
      watch: true,
      watchlist: "rueckflussrendite",
      user: 1,
    });
    await expect(addStocks(form({ titel: "nichts Brauchbares" }))).rejects.toThrow(/redirect:\/vorrat\?fehler=Bitte%20mindestens/);
  });

  it("startet kleine Läufe direkt und große nur mit Bestätigung", async () => {
    await expect(startRefresh(form({ umfang: "watchlist" }))).rejects.toThrow("redirect:/abgleich?lauf=1");
    expect(db.job(1)!.args).toEqual({ scope: "watchlist" });
    await expect(startHistory(form({ umfang: "rechenbar", neu: "on" }))).rejects.toThrow("redirect:/abgleich?lauf=2");
    expect(db.job(2)!.args).toEqual({ refresh: true, scope: "rechenbar", monthly: false });
    await expect(startHistory(form({ umfang: "irgendwas" }))).rejects.toThrow(/fehler=Unbekannter/);
    await expect(startRefresh(form({}))).rejects.toThrow(/fehler=Unbekannter/);

    // 201 Titel mit Abschlüssen: alle auffrischen kostet 2.010 Abrufe und braucht das Häkchen.
    for (let i = 0; i < 201; i++) {
      db.addStockIfMissing({ ...stock, id: `V${i}.US`, watched: false });
      db.saveRawDocument(`V${i}.US`, "eodhd-fundamentals", "{}");
    }
    await expect(startRefresh(form({ umfang: "alle" }))).rejects.toThrow(/fehler=Bitte%20best%C3%A4tigen/);
    await expect(startRefresh(form({ umfang: "alle", bestaetigt: "on" }))).rejects.toThrow("redirect:/abgleich?lauf=3");
    await expect(startIndexImport(form({ bestaetigt: "on", indizes: "gspc.indx, STOXX.INDX", boersen: "il" }))).rejects.toThrow(
      "redirect:/abgleich?lauf=4",
    );
    expect(db.job(4)!.args).toEqual({ indices: ["GSPC.INDX", "STOXX.INDX"], exchanges: ["IL"] });
    await expect(startIndexImport(form({ bestaetigt: "on", indizes: "GSPC" }))).rejects.toThrow(/fehler=/);
  });
});

describe("Rückmeldungen zu Szenarien", () => {
  const page = "/strategie/szenarien/sonderdividenden?strategie=dividendenrendite";
  const base = { strategie: "dividendenrendite", thema: "sonderdividenden" };

  beforeEach(() => {
    db = new Database(":memory:");
    signInAs("kollege@example.org");
  });

  it("speichert eine Rückmeldung zu einem Szenario mit Version und dem Namen aus der Anmeldung", async () => {
    await expect(
      submitScenarioFeedback(form({ ...base, szenario: "Genau 15 % gilt noch", urteil: "passt-nicht", text: "Eher 12 %." })),
    ).rejects.toThrow(`redirect:${page}&gespeichert=1#szenario-genau-15-gilt-noch`);
    expect(db.scenarioFeedback()).toMatchObject([
      {
        strategy: "dividendenrendite",
        feature: "sonderdividenden",
        scenario: "Genau 15 % gilt noch",
        version: DIVIDENDENRENDITE.version,
        author: "kollege",
        verdict: "passt-nicht",
        status: "offen",
      },
    ]);
  });

  it("nimmt „passt“ ohne Text und ein fehlendes Szenario zum ganzen Thema", async () => {
    await expect(submitScenarioFeedback(form({ ...base, szenario: "Genau 15 % gilt noch", urteil: "passt", text: "" }))).rejects.toThrow(
      /gespeichert=1/,
    );
    await expect(
      submitScenarioFeedback(form({ ...base, szenario: "", urteil: "fehlt", text: "Was ist mit Aktienrückkäufen?" })),
    ).rejects.toThrow(`redirect:${page}&gespeichert=1#rueckmeldung`);
    expect(db.scenarioFeedback().map((f) => [f.scenario, f.verdict])).toEqual([
      [null, "fehlt"],
      ["Genau 15 % gilt noch", "passt"],
    ]);
  });

  it("verlangt eine Begründung bei „passt nicht“ und ein Urteil", async () => {
    await expect(
      submitScenarioFeedback(form({ ...base, szenario: "Genau 15 % gilt noch", urteil: "passt-nicht", text: " " })),
    ).rejects.toThrow(/fehler=Bitte%20kurz%20beschreiben/);
    await expect(submitScenarioFeedback(form({ ...base, szenario: "", urteil: "gut", text: "x" }))).rejects.toThrow(
      /fehler=Bitte%20ein%20Urteil.*#rueckmeldung$/,
    );
    expect(db.scenarioFeedback()).toEqual([]);
  });

  it("zählt Zeilenumbrüche des Browsers (CRLF) als ein Zeichen und nennt eine zu lange Begründung beim Namen", async () => {
    // 3900 Zeichen im Textfeld, mit 200 Zeilenumbrüchen als CRLF gesendet: 4100 Zeichen auf dem Weg, 3900 gezählt.
    const fits = Array.from({ length: 200 }, () => "x".repeat(18))
      .join("\r\n")
      .padEnd(3900, "y");
    await expect(submitScenarioFeedback(form({ ...base, szenario: "", urteil: "fehlt", text: fits }))).rejects.toThrow(/gespeichert=1/);
    expect(db.scenarioFeedback()[0]!.text).not.toContain("\r");
    await expect(submitScenarioFeedback(form({ ...base, szenario: "", urteil: "fehlt", text: "z".repeat(4001) }))).rejects.toThrow(
      /fehler=Die%20Begr%C3%BCndung%20ist%20zu%20lang/,
    );
  });

  it("lehnt unbekannte Themen, Szenarien und Urteile ab", async () => {
    await expect(
      submitScenarioFeedback(form({ ...base, thema: "gibt-es-nicht", szenario: "", urteil: "fehlt", text: "x" })),
    ).rejects.toThrow("redirect:/strategie/szenarien?strategie=dividendenrendite");
    await expect(submitScenarioFeedback(form({ ...base, szenario: "Erfunden", urteil: "passt", text: "" }))).rejects.toThrow(
      `redirect:${page}`,
    );
    await expect(submitScenarioFeedback(form({ ...base, szenario: "", urteil: "super", text: "x" }))).rejects.toThrow(
      /fehler=Bitte%20ein%20Urteil/,
    );
    await expect(
      submitScenarioFeedback(form({ ...base, strategie: "erfunden", szenario: "", urteil: "fehlt", text: "x" })),
    ).rejects.toThrow("redirect:/strategie/szenarien?strategie=rueckflussrendite");
    expect(db.scenarioFeedback()).toEqual([]);
  });

  it("stellt „Einstufen“ für gewählte oder alle offenen Titel ohne Vorschlag ein und meldet einen fehlenden Schlüssel", async () => {
    signInAs(ADMIN, true);
    vi.stubEnv("JUDGE_LLM", "gemini");
    vi.stubEnv("RESEARCH_LLM", "gemini");
    vi.stubEnv("GEMINI_API_KEY", "");
    db.addStockIfMissing(london);
    const chosen = form({ zurueck: "/vorrat?q=imb", recherche: "on" });
    chosen.append("ids", "IMB.LSE");
    chosen.append("ids", "IMB.LSE");
    await expect(startJudging(chosen)).rejects.toThrow("redirect:/vorrat?q=imb&fehler=Der%20Schl%C3%BCssel%20f%C3%BCr%20Gemini%20fehlt");
    expect(db.jobs(10)).toHaveLength(0);

    vi.stubEnv("GEMINI_API_KEY", "test");
    await startJudging(chosen);
    expect(db.jobs(10)[0]).toMatchObject({ kind: "judge", args: { ids: ["IMB.LSE"], research: true } });

    await expect(startJudging(form({ zurueck: "//fremd" }))).rejects.toThrow("redirect:/?fehler=Bitte%20mindestens%20einen%20Titel");

    db.addStockIfMissing({ ...stock, id: "B.US" });
    db.saveJudgement("IMB.LSE", {
      createdAt: "2026-11-19T10:00:00Z",
      judgeModel: "gemini",
      researchModel: null,
      research: null,
      researchedAt: null,
      sources: [],
      proposals: {},
      levelsVersion: LEVELS_VERSION,
    });
    openIds = ["IMB.LSE", "B.US"];
    await startJudgingOpen(form({ zurueck: "/" }));
    expect(db.jobs(10)[0]).toMatchObject({ kind: "judge", args: { ids: ["B.US"], research: false } });
  });
});

describe("Mehrere Nutzer (ADR 0003)", () => {
  const other = "stefan@example.org";

  it("gibt Aufgaben des Verwalters nur ihm und lässt andere ihre eigene Watchlist pflegen", async () => {
    const first = db.watchlistIds("rueckflussrendite", 1);
    signInAs(other);
    await expect(startSync("/abgleich")).rejects.toThrow("forbidden");
    await expect(addStocks(form({ titel: "GB0004544929" }))).rejects.toThrow("forbidden");
    await expect(saveManualPrice("IMB.LSE", form({ price: "28,5" }))).rejects.toThrow("forbidden");
    await expect(setAutoSync(form({ automatisch: "aus" }))).rejects.toThrow("forbidden");
    await expect(cancelJob(1)).rejects.toThrow("forbidden");
    expect(db.jobs(10)).toEqual([]);

    await expect(setWatched("rueckflussrendite", "IMB.LSE", true, "/")).rejects.toThrow("redirect:/");
    const stefan = db.users().find((u) => u.email === other)!;
    expect(db.watchlistIds("rueckflussrendite", stefan.id)).toEqual(new Set(["IMB.LSE"]));
    await expect(setWatched("rueckflussrendite", "IMB.LSE", false, "/")).rejects.toThrow("redirect:/");
    expect(db.watchlistIds("rueckflussrendite", stefan.id)).toEqual(new Set());
    expect(db.watchlistIds("rueckflussrendite", 1)).toEqual(first);
  });

  it("legt Portfolios für den Nutzer an und schützt sie vor allen anderen", async () => {
    const davids = db.createPortfolio("Depot", "fokussiert");
    signInAs(other);
    await expect(createPortfolio(form({ name: "Meins", art: "hand" }))).rejects.toThrow(/redirect:\/portfolio\/\d+/);
    const stefan = db.users().find((u) => u.email === other)!;
    expect(db.portfolios(stefan.id).map((p) => p.name)).toEqual(["Meins"]);
    // Fremde Portfolios: weder ändern noch löschen.
    await expect(saveHoldings(davids, form({ cash: "5" }))).rejects.toThrow("redirect:/portfolio");
    await expect(setPortfolioSelection(davids, form({ auswahl: "bestand" }))).rejects.toThrow("redirect:/portfolio");
    await expect(deletePortfolio(davids)).rejects.toThrow("redirect:/portfolio");
    expect(db.portfolio(davids)).toMatchObject({ cashEur: 0, selection: "watchlist" });
    // Ein Wikifolio gleicht nur sein Nutzer ab, mit seinen eigenen Schlüsseln (die des ersten Nutzers gelten nicht für ihn).
    await expect(startWikifolioSync(davids)).rejects.toThrow("redirect:/portfolio");
    vi.stubEnv("WIKIFOLIO_CLIENT_API_KEY", "c");
    vi.stubEnv("WIKIFOLIO_USER_API_KEY", "u");
    const wf = db.createPortfolio("WF", "fokussiert", "wikifolio", { wikifolio: "WF0ABC" }, undefined, 0, null, stefan.id);
    await expect(saveHoldings(wf, form({ cash: "5" }))).rejects.toThrow(`redirect:/portfolio/${wf}?gespeichert=1`);
  });

  it("speichert Bewertungen anderer Nutzer als eigene Werte und setzt sie zurück (Spezifikation 6)", async () => {
    db.setManualInput("IMB.LSE", "growth", 0.02, "gemeinsam");
    signInAs(other);
    // Gleich dem gemeinsamen Wert und leere Felder: kein eigener Wert. Abweichend: eigener Wert mit Notiz.
    await expect(saveInputs("IMB.LSE", form({ growth: "2", "risk.forecast": "4", "notiz.risk.forecast": "eigene Sicht" }))).rejects.toThrow(
      /gespeichert=1/,
    );
    const stefan = db.users().find((u) => u.email === other)!;
    expect(db.inputOverrides(stefan.id, "IMB.LSE").map((i) => [i.key, i.value, i.note])).toEqual([["risk.forecast", 0.04, "eigene Sicht"]]);
    // Die gemeinsame Bewertung bleibt unberührt.
    expect(db.manualInputs("IMB.LSE").map((i) => [i.key, i.value])).toEqual([["growth", 0.02]]);
    // Die Seite sendet alle Felder mit; die Notiz eines eigenen Werts bleibt ohne neue stehen.
    await expect(saveInputs("IMB.LSE", form({ growth: "3", "risk.forecast": "4" }))).rejects.toThrow(/gespeichert=1/);
    expect(db.inputOverrides(stefan.id, "IMB.LSE").map((i) => [i.key, i.note])).toEqual([
      ["growth", ""],
      ["risk.forecast", "eigene Sicht"],
    ]);
    // „Speichern, weiter zu …“ führt auch sie zum nächsten Titel.
    db.addStockIfMissing({ ...stock, id: "B.US" });
    await expect(saveInputs("IMB.LSE", form({ growth: "3", "risk.forecast": "4", weiter: "B.US" }))).rejects.toThrow(
      "redirect:/aktie/B.US?ansicht=bewertung&gespeichert=IMB.LSE#urteil",
    );
    await expect(saveInputs("IMB.LSE", form({ zuruecksetzen: "growth", growth: "9" }))).rejects.toThrow(/gespeichert=1/);
    expect(db.inputOverrides(stefan.id, "IMB.LSE").map((i) => i.key)).toEqual(["risk.forecast"]);
    await expect(saveInputs("IMB.LSE", form({ zuruecksetzen: "*" }))).rejects.toThrow(/gespeichert=1/);
    expect(db.inputOverrides(stefan.id, "IMB.LSE")).toEqual([]);
    await expect(saveInputs("IMB.LSE", form({ growth: "viel" }))).rejects.toThrow(/fehler=/);
    // Beim Ansehen speichert niemand, auch nicht der Verwalter.
    signInAs(ADMIN, true);
    cookieJar.set("ansehen", String(stefan.id));
    await expect(saveInputs("IMB.LSE", form({ growth: "5" }))).rejects.toThrow("forbidden");
  });

  it("lässt andere Nutzer aus ihrem Kontingent einstufen und weist ab, was es übersteigt (Spezifikation 6.2)", async () => {
    vi.stubEnv("JUDGE_LLM", "gemini");
    vi.stubEnv("RESEARCH_LLM", "gemini");
    vi.stubEnv("GEMINI_API_KEY", "test");
    db.setSetting("laeufe-limit", "2");
    db.addStockIfMissing({ ...stock, id: "B.US" });
    db.addStockIfMissing({ ...stock, id: "C.US" });
    signInAs(other);
    await requestJudgement("IMB.LSE", form({ research: "on" }));
    db.finishJob(db.jobs(1)[0]!.id, "done", "", "");
    const stefan = db.users().find((u) => u.email === other)!;
    const chosen = form({ zurueck: "/" });
    for (const id of ["B.US", "C.US", "UNBEKANNT"]) chosen.append("ids", id);
    await expect(startJudging(chosen)).rejects.toThrow(/fehler=Kontingent%20ersch%C3%B6pft.*nur%20noch%201%20Lauf%20f%C3%BCr%202%20Titel/);
    const one = form({ zurueck: "/" });
    one.append("ids", "B.US");
    await startJudging(one);
    expect(db.jobs(10)[0]).toMatchObject({ kind: "judge", args: { ids: ["B.US"], user: stefan.id } });
    // Ein zweiter Klick, solange der Titel noch wartet, stellt nichts ein und kostet nichts.
    await expect(startJudging(one)).rejects.toThrow("redirect:/");
    expect(db.jobs(10)).toHaveLength(2);
    expect(db.runsSince(stefan.id, "2000-01-01")).toBe(2);
    judgeStock.mockClear();
    await expect(requestJudgement("IMB.LSE", form({ research: "on" }))).rejects.toThrow(/fehler=Kontingent\+ersch%C3%B6pft/);
    expect(judgeStock).not.toHaveBeenCalled();
    expect(db.runsSince(stefan.id, "2000-01-01")).toBe(2);
  });

  it("lässt beim Ansehen nichts ändern", async () => {
    signInAs(other);
    await expect(setWatched("rueckflussrendite", "IMB.LSE", true, "/")).rejects.toThrow("redirect:/");
    const stefan = db.users().find((u) => u.email === other)!;
    signInAs(ADMIN, true);
    cookieJar.set("ansehen", String(stefan.id));
    await expect(setWatched("rueckflussrendite", "IMB.LSE", false, "/")).rejects.toThrow("forbidden");
    await expect(createPortfolio(form({ name: "X", art: "hand" }))).rejects.toThrow("forbidden");
    await expect(startSync("/abgleich")).rejects.toThrow("forbidden");
    expect(db.watchlistIds("rueckflussrendite", stefan.id)).toEqual(new Set(["IMB.LSE"]));
    expect(db.portfolios()).toEqual([]);
  });
});

describe("Datenstand (Spezifikation 4.3)", () => {
  it("stellt „Von Gemini prüfen lassen“ ein, nur für bekannte Titel, den Verwalter und mit Schlüssel", async () => {
    vi.stubEnv("GEMINI_API_KEY", "");
    await expect(startDataCheck(["IMB.LSE"], "/portfolio/1")).rejects.toThrow(
      "redirect:/portfolio/1?fehler=Der%20Schl%C3%BCssel%20f%C3%BCr%20Gemini",
    );
    await expect(startDataCheck(["IMB.LSE"], "https://example.org")).rejects.toThrow(
      "redirect:/?fehler=Der%20Schl%C3%BCssel%20f%C3%BCr%20Gemini",
    );
    vi.stubEnv("GEMINI_API_KEY", "test");
    await startDataCheck(["IMB.LSE", "IMB.LSE", "FEHLT"], "/aktie/IMB.LSE");
    expect(
      db
        .activeJobs()
        .filter((job) => job.kind === "data-check")
        .map((job) => job.args),
    ).toEqual([{ ids: ["IMB.LSE"] }]);
    signInAs("kollege@example.org");
    await expect(startDataCheck(["IMB.LSE"], "/")).rejects.toThrow();
    vi.unstubAllEnvs();
  });

  it("bestätigt und nimmt zurück, nur für den Verwalter", async () => {
    const back = "/aktie/IMB.LSE?von=%2Fvorrat";
    await expect(confirmStockData("IMB.LSE", form({ von: "/vorrat" }))).rejects.toThrow(`redirect:${back}`);
    expect(db.dataChecks("IMB.LSE").hand?.state).toBe("bestätigt");
    await expect(withdrawStockData("IMB.LSE", form({}))).rejects.toThrow("redirect:/aktie/IMB.LSE");
    // Mit einem nächsten Titel geht es dort weiter.
    db.addStockIfMissing({ ...db.stock("IMB.LSE")!, id: "NEXT.LSE" });
    await expect(confirmStockData("IMB.LSE", form({ von: "/portfolio/1", weiter: "NEXT.LSE" }))).rejects.toThrow(
      "redirect:/aktie/NEXT.LSE?von=%2Fportfolio%2F1&bestaetigt=IMB.LSE",
    );
    db.deleteDataCheck("IMB.LSE", "hand");
    expect(db.dataChecks("IMB.LSE").hand).toBeUndefined();
    await expect(acknowledgeProfit("IMB.LSE", "2026-09-30", form({}))).rejects.toThrow("redirect:/aktie/IMB.LSE");
    expect(db.dataChecks("IMB.LSE").quartal?.period).toBe("2026-09-30");
    await expect(acknowledgeProfit("IMB.LSE", "gestern", form({}))).rejects.toThrow(/^redirect:\/$/);
    await expect(confirmStockData("FEHLT", form({}))).rejects.toThrow(/^redirect:\/$/);
    signInAs("kollege@example.org");
    await expect(confirmStockData("IMB.LSE", form({}))).rejects.toThrow();
    expect(db.dataChecks("IMB.LSE").hand).toBeUndefined();
  });
});
