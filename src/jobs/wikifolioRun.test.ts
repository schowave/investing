import { describe, expect, it } from "vitest";
import { Database } from "../data/db.ts";
import { wikifolioRun, wikifolioRunText } from "./wikifolioRun.ts";

describe("Abgleich mit wikifolio auf der Portfolioseite", () => {
  it("findet den Lauf des Portfolios, auch einen für alle, nicht den eines anderen", () => {
    const db = new Database(":memory:");
    expect(wikifolioRun(db, 1)).toEqual({ active: null, latest: null });
    db.enqueueJob("wikifolio", { portfolioId: 2 });
    db.enqueueJob("recompute", {});
    expect(wikifolioRun(db, 1).active).toBeNull();
    const { id } = db.enqueueJob("wikifolio", { portfolioId: 1 });
    expect(wikifolioRun(db, 1).active?.id).toBe(id);
    db.finishJob(id, "failed", "0 von 1 Wikifolios abgeglichen, 1 fehlgeschlagen", "");
    expect(wikifolioRun(db, 1)).toMatchObject({ active: null, latest: { id, status: "failed" } });
    const all = db.enqueueJob("wikifolio", {});
    expect(wikifolioRun(db, 1).active?.id).toBe(all.id);
  });

  it("sagt, was gerade passiert", () => {
    const db = new Database(":memory:");
    const { id } = db.enqueueJob("wikifolio", { portfolioId: 1 });
    const text = () => wikifolioRunText(wikifolioRun(db, 1));
    expect(text()).toBe("Abgleich mit wikifolio startet …");
    db.claimNextJob();
    expect(text()).toBe("Bestand wird aus wikifolio geholt …");
    db.updateJobProgress(id, { done: 34, total: 162, log: "" });
    expect(text()).toBe("Bestand übernommen. Anlageuniversum wird geladen: Seite 34 von 162.");
    db.finishJob(id, "done", "fertig", "");
    expect(text()).toBeNull();
    // „Daten nachprüfen“ läuft daneben und hält den Abgleich nicht auf.
    db.enqueueJob("data-check", { ids: ["A.US"] });
    db.claimNextJob();
    const beside = db.enqueueJob("wikifolio", { portfolioId: 1 }).id;
    expect(text()).toBe("Abgleich mit wikifolio startet …");
    db.finishJob(beside, "done", "fertig", "");
    db.enqueueJob("recompute", {});
    db.claimNextJob();
    db.enqueueJob("wikifolio", { portfolioId: 1 });
    expect(text()).toBe("Abgleich mit wikifolio wartet auf einen anderen Lauf …");
  });
});
