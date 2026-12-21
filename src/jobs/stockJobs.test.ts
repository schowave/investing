import { describe, expect, it } from "vitest";
import { Database } from "../data/db.ts";
import { stockJobs } from "./stockJobs.ts";

describe("stockJobs", () => {
  it("findet wartende und laufende Läufe für den Titel, nicht die anderer Titel", () => {
    const db = new Database(":memory:");
    const refresh = db.enqueueJob("stock-refresh", { id: "A.US" }).id;
    db.enqueueJob("stock-refresh", { id: "B.US" });
    const judge = db.enqueueJob("judge", { ids: ["B.US", "A.US"], research: true }).id;
    db.enqueueJob("sync", {});
    db.claimNextJob();
    const { active, latest } = stockJobs(db, "A.US");
    expect(active.map((job) => [job.id, job.kind, job.status])).toEqual([
      [refresh, "stock-refresh", "running"],
      [judge, "judge", "queued"],
    ]);
    expect(latest).toBeNull();
  });

  it("meldet den jüngsten beendeten Lauf mit seinem Ergebnis", () => {
    const db = new Database(":memory:");
    const first = db.enqueueJob("stock-refresh", { id: "A.US" }).id;
    db.finishJob(first, "done", "13 Abrufe", "");
    const second = db.enqueueJob("judge", { ids: ["A.US"], research: false }).id;
    db.finishJob(second, "failed", "Gemini hat abgelehnt.", "");
    const other = db.enqueueJob("stock-refresh", { id: "B.US" }).id;
    db.finishJob(other, "done", "", "");
    db.enqueueJob("judge", { ids: "kaputt" });
    expect(stockJobs(db, "A.US")).toEqual({
      active: [],
      latest: { id: second, kind: "judge", status: "failed", summary: "Gemini hat abgelehnt." },
    });
  });
});
