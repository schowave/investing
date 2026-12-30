import { describe, expect, it } from "vitest";
import { Database, type StoredJudgement } from "../data/db.ts";
import { LEVELS_VERSION } from "../strategies/rueckflussrendite/judgement/factors.ts";
import { stock } from "../test/fixtures.ts";
import { resumeOrphans } from "./resume.ts";

const soon = () => new Date(Date.now() + 1000);
const later = () => new Date(Date.now() + 2 * 3_600_000);

/** Ein Lauf, den der Neustart mittendrin traf. */
function interrupted(kind: string, args: unknown, done: number | null = null) {
  const db = new Database(":memory:");
  const { id } = db.enqueueJob(kind, args);
  db.claimNextJob();
  db.updateJobProgress(id, { done, total: 5, log: "erste Zeile" });
  return { db, id };
}
const queued = (db: Database) => db.activeJobs().map((job) => [job.kind, job.status, job.args]);

describe("Unterbrochene Läufe", () => {
  it("stellt den Rest neu ein und behält das Protokoll", () => {
    const { db, id } = interrupted("candidates", { portfolioId: 1, count: 5, research: true }, 2);
    expect(resumeOrphans(db, soon())).toEqual(["Lauf 1 (candidates) unterbrochen: der Worker wurde neu gestartet, Lauf 2 macht weiter"]);
    expect(db.job(id)).toMatchObject({ status: "failed", log: "erste Zeile", summary: expect.stringMatching(/^unterbrochen: /) });
    expect(queued(db)).toEqual([["candidates", "queued", { portfolioId: 1, count: 3, research: true }]]);
    expect(resumeOrphans(db, soon())).toEqual([]);
  });

  it("stuft nicht noch einmal ein, was der Lauf schon eingestuft hat", () => {
    const { db } = interrupted("judge", { ids: ["A.US", "B.US"], research: true });
    const judged = (id: string) => {
      db.addStockIfMissing({ ...stock, id });
      const judgement: StoredJudgement = {
        createdAt: soon().toISOString(),
        judgeModel: "gemini",
        researchModel: null,
        research: null,
        researchedAt: null,
        sources: [],
        proposals: {},
        levelsVersion: LEVELS_VERSION,
      };
      db.saveJudgement(id, judgement);
    };
    judged("A.US");
    resumeOrphans(db, soon());
    expect(queued(db)).toEqual([["judge", "queued", { ids: ["B.US"], research: true }]]);

    // Zwei Stunden später trifft es den zweiten Lauf, der gerade fertig geworden wäre.
    db.claimNextJob();
    judged("B.US");
    expect(resumeOrphans(db, later())[0]).toMatch(/nichts mehr zu tun/);
    expect(queued(db)).toEqual([]);
  });

  it("wiederholt nicht, was den Worker vielleicht selbst umbringt, was jemand abbrach und was es nicht mehr gibt", () => {
    const { db } = interrupted("refresh-all", { scope: "alle" });
    resumeOrphans(db, soon());
    db.claimNextJob();
    expect(resumeOrphans(db, soon())[0]).toMatch(/neu gestartet$/);
    expect(queued(db)).toEqual([]);

    const stopped = interrupted("history", { refresh: false });
    stopped.db.requestJobCancel(stopped.id);
    resumeOrphans(stopped.db, soon());
    expect(stopped.db.job(stopped.id)!.status).toBe("cancelled");
    expect(queued(stopped.db)).toEqual([]);

    const unknown = interrupted("gibt-es-nicht", {});
    resumeOrphans(unknown.db, soon());
    expect(queued(unknown.db)).toEqual([]);
    for (const kind of ["judge", "candidates"]) {
      const broken = interrupted(kind, {});
      resumeOrphans(broken.db, soon());
      expect(queued(broken.db)).toEqual([]);
    }
  });
});
