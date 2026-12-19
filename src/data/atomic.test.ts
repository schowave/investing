import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { stock } from "../test/fixtures.ts";
import { Database } from "./db.ts";

let dir = "";
afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe("atomic", () => {
  it("hält die Schreibsperre vom Anfang an, damit ein Schreiber dazwischen den späteren Schreibvorgang nicht scheitern lässt", () => {
    dir = mkdtempSync(join(tmpdir(), "investing-atomic-"));
    const path = join(dir, "test.sqlite");
    const db = new Database(path);
    db.addStockIfMissing(stock);
    // Der zweite Prozess (Worker) wartet nicht: So zeigt sich die Sperre sofort statt nach zehn Sekunden.
    const worker = new DatabaseSync(path);
    let workerError: unknown = null;
    try {
      db.atomic(() => {
        expect(db.stock(stock.id)).not.toBeNull();
        try {
          worker.exec(`UPDATE stocks SET name = 'Worker' WHERE id = '${stock.id}'`);
        } catch (error) {
          workerError = error;
        }
        db.addStockIfMissing({ ...stock, id: "ZWEI.US" });
      });
    } finally {
      worker.close();
    }
    expect(String(workerError)).toMatch(/locked/);
    expect(db.stock("ZWEI.US")).not.toBeNull();
    expect(db.stock(stock.id)!.name).toBe(stock.name);
    db.close();
  });
});
