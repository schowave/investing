import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stock } from "../test/fixtures.ts";
import { Database } from "./db.ts";

const at = (iso: string) => vi.setSystemTime(new Date(iso));

afterEach(() => vi.useRealTimers());

describe("Verlauf der Werte von Hand", () => {
  it("hält jede Änderung von Wert oder Notiz fest, jüngste zuerst, und das Löschen als Zeile ohne Wert", () => {
    vi.useFakeTimers();
    const db = new Database(":memory:");
    db.addStockIfMissing(stock);
    at("2026-11-25T10:00:00Z");
    db.setManualInput(stock.id, "risk.sector", 0.08, "Opus-Einschätzung");
    at("2026-11-26T10:00:00Z");
    db.setManualInput(stock.id, "risk.sector", 0.08, "Opus-Einschätzung"); // unverändert: keine Zeile
    at("2026-12-20T10:00:00Z");
    db.setManualInput(stock.id, "risk.sector", 0.05, "Vorschlag 1,0 %, ich 5 %, weil Kabel unter Druck");
    at("2026-12-21T10:00:00Z");
    db.clearManualInput(stock.id, "risk.sector");
    db.clearManualInput(stock.id, "risk.sector"); // nichts mehr da: keine Zeile
    db.setManualInput(stock.id, "growth", 0.02);

    expect(db.manualInputHistory(stock.id)).toEqual([
      { key: "growth", value: 0.02, note: "", setAt: "2026-12-21T10:00:00.000Z" },
      { key: "risk.sector", value: null, note: "", setAt: "2026-12-21T10:00:00.000Z" },
      { key: "risk.sector", value: 0.05, note: "Vorschlag 1,0 %, ich 5 %, weil Kabel unter Druck", setAt: "2026-12-20T10:00:00.000Z" },
      { key: "risk.sector", value: 0.08, note: "Opus-Einschätzung", setAt: "2026-11-25T10:00:00.000Z" },
    ]);
    expect(db.manualInputs(stock.id).map((input) => input.key)).toEqual(["growth"]);
  });

  it("übernimmt einen Wert von vor dem Verlauf beim ersten Ändern mit seinem Tag", () => {
    vi.useFakeTimers();
    const path = join(mkdtempSync(join(tmpdir(), "verlauf-")), "test.sqlite");
    const before = new Database(path);
    before.addStockIfMissing(stock);
    at("2026-11-25T10:00:00Z");
    before.setManualInput(stock.id, "risk.forecast", 0, "Opus-Einschätzung");
    before.close();
    // So sah es vor der Tabelle aus: der Wert ohne Zeile im Verlauf.
    const raw = new DatabaseSync(path);
    raw.prepare("DELETE FROM manual_input_history").run();
    raw.close();
    const db = new Database(path);
    at("2026-12-20T10:00:00Z");
    db.setManualInput(stock.id, "risk.forecast", 0.035, "");
    expect(db.manualInputHistory(stock.id).map((row) => [row.value, row.setAt.slice(0, 10)])).toEqual([
      [0.035, "2026-12-20"],
      [0, "2026-11-25"],
    ]);
  });
});
