import { describe, expect, it } from "vitest";
import { Database } from "./db.ts";
import { chargeRuns, DEFAULT_RUN_LIMIT, defaultRunLimit, runQuota } from "./runQuota.ts";

describe("Kontingent an Läufen (Spezifikation 6.2)", () => {
  const december = new Date("2026-12-21T10:00:00Z");

  it("zählt je Kalendermonat, bucht nur, wenn es reicht, und nie beim Verwalter", () => {
    const db = new Database(":memory:");
    expect(defaultRunLimit(db)).toBe(DEFAULT_RUN_LIMIT);
    db.setSetting("laeufe-limit", "3");
    db.recordRuns(2, ["ALT.US"], "2026-11-30T23:59:59.000Z");
    expect(runQuota(db, 2, december)).toEqual({ month: "2026-12", base: 3, personal: false, granted: 0, used: 0, remaining: 3 });

    expect(chargeRuns(db, { userId: 2, admin: false }, ["A.US", "B.US"], december)).toEqual({ ok: true });
    const refused = chargeRuns(db, { userId: 2, admin: false }, ["C.US", "D.US"], december);
    expect(refused).toEqual({ ok: false, message: expect.stringMatching(/nur noch 1 Lauf für 2 Titel/) });
    expect(runQuota(db, 2, december).used).toBe(2);
    expect(chargeRuns(db, { userId: 2, admin: false }, ["C.US"], december)).toEqual({ ok: true });
    expect(chargeRuns(db, { userId: 2, admin: false }, ["E.US"], december)).toEqual({
      ok: false,
      message: expect.stringMatching(/keine Läufe mehr\. Mehr Läufe erfragst du/),
    });
    // Der Verwalter zahlt nichts; im neuen Monat ist das Kontingent wieder voll.
    expect(chargeRuns(db, { userId: 1, admin: true }, ["E.US"], december)).toEqual({ ok: true });
    expect(runQuota(db, 1, december).used).toBe(0);
    expect(runQuota(db, 2, new Date("2027-01-01T00:00:00Z")).remaining).toBe(3);
  });

  it("rechnet Freigaben des Monats und ein eigenes Kontingent ein, unbrauchbare Einstellungen nicht", () => {
    const db = new Database(":memory:");
    db.setSetting("laeufe-limit", "viele");
    db.setSetting("laeufe-limit:2", "8");
    const id = db.addRunRequest(2, "bitte");
    expect(db.decideRunRequest(id, { status: "freigegeben", granted: 10, month: "2026-12" })).toBe(true);
    expect(db.decideRunRequest(id, { status: "abgelehnt", month: "2026-12" })).toBe(false);
    db.decideRunRequest(db.addRunRequest(2, "alt"), { status: "freigegeben", granted: 20, month: "2026-11" });
    expect(runQuota(db, 2, december)).toMatchObject({ base: 8, personal: true, granted: 10, remaining: 18 });
    expect(runQuota(db, 3, december)).toMatchObject({ base: DEFAULT_RUN_LIMIT, personal: false, granted: 0 });
    expect(chargeRuns(db, { userId: 3, admin: false }, [], december)).toEqual({ ok: true });
  });
});
