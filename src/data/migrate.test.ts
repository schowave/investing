import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { Database, FUNDAMENTAL_FIELDS, toColumn } from "./db.ts";

const dirs: string[] = [];
const scratch = () => {
  const dir = mkdtempSync(join(tmpdir(), "investing-migrate-"));
  dirs.push(dir);
  return dir;
};
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  delete process.env.INVESTING_MIGRATIONS;
});

const names = (client: DatabaseSync, type: "table" | "index") =>
  (client.prepare("SELECT name FROM sqlite_master WHERE type = ? ORDER BY name").all(type) as { name: string }[]).map((r) => r.name);
const columns = (client: DatabaseSync, table: string) =>
  client.prepare(`PRAGMA table_info(${table})`).all() as { name: string; type: string }[];
const migrationFolders = readdirSync(join(process.cwd(), "db", "migrations"));

describe("Migrationen", () => {
  it("legen eine neue Datenbank vollständig an und laufen nur einmal", () => {
    const path = join(scratch(), "neu.sqlite");
    new Database(path).close();
    new Database(path).close();
    const client = new DatabaseSync(path);
    expect(client.prepare("SELECT count(*) AS n FROM __drizzle_migrations").get()).toEqual({ n: migrationFolders.length });
    expect(names(client, "table")).toEqual(expect.arrayContaining(["stocks", "prices", "fundamentals", "raw_documents", "screening"]));
    expect(names(client, "index")).toEqual(
      expect.arrayContaining(["fx_rates_currency_date", "screening_inner_return", "history_loaded_kind", "raw_documents_kind"]),
    );
    expect(columns(client, "fundamentals").map((c) => c.name)).toEqual(expect.arrayContaining(FUNDAMENTAL_FIELDS.map(toColumn)));
    client.close();
  });

  it("übernehmen eine Datenbank aus der Zeit vor Drizzle ohne Datenverlust", () => {
    const path = join(scratch(), "alt.sqlite");
    const legacy = new DatabaseSync(path);
    // Aufbau wie vor den Migrationen: Spalten per ALTER nachgerüstet, Rohantworten gepackt in einer TEXT-Spalte,
    // dazu die Buchführung von dbmate.
    legacy.exec(`
      CREATE TABLE stocks (id TEXT PRIMARY KEY, name TEXT NOT NULL, sector TEXT NOT NULL, region TEXT NOT NULL,
        country TEXT NOT NULL, reporting_currency TEXT NOT NULL, price_currency TEXT NOT NULL,
        price_divisor REAL NOT NULL DEFAULT 1, founded_year INTEGER, is_financial INTEGER NOT NULL DEFAULT 0);
      ALTER TABLE stocks ADD COLUMN watched INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE stocks ADD COLUMN security_type TEXT;
      CREATE TABLE raw_documents (stock_id TEXT NOT NULL REFERENCES stocks(id), kind TEXT NOT NULL,
        fetched_at TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY (stock_id, kind));
      CREATE TABLE schema_migrations (version VARCHAR(128) PRIMARY KEY);
      INSERT INTO stocks VALUES ('IMB.LSE', 'Imperial Brands', 'Tabak', 'Europa', 'GB', 'GBP', 'GBP', 100, 1901, 0, 1, 'Common Stock');
    `);
    legacy.prepare("INSERT INTO raw_documents VALUES ('IMB.LSE', 'eodhd-fundamentals', '2026-11-01', ?)").run(gzipSync('{"General":{}}'));
    legacy.close();

    const db = new Database(path);
    expect(db.stock("IMB.LSE")).toMatchObject({ name: "Imperial Brands", priceDivisor: 100, foundedYear: 1901 });
    // Die frühere gemeinsame Watchlist gilt danach für jede Strategie.
    expect([db.watchlistIds("rueckflussrendite").has("IMB.LSE"), db.watchlistIds("dividendenrendite").has("IMB.LSE")]).toEqual([
      true,
      true,
    ]);
    expect(db.rawDocument("IMB.LSE", "eodhd-fundamentals")?.body).toBe('{"General":{}}');
    db.close();

    const client = new DatabaseSync(path);
    expect(names(client, "table")).not.toContain("schema_migrations");
    expect(
      columns(client, "raw_documents")
        .find((c) => c.name === "body")
        ?.type.toLowerCase(),
    ).toBe("blob");
    client.close();
  });

  it("rechnen sechs Urteile in drei um und behalten die alten Werte im Verlauf (Strategie 1.4)", () => {
    // Stand davor: alle Migrationen bis auf diese.
    const before = scratch();
    for (const folder of migrationFolders.filter((name) => name < "20261231101239")) {
      cpSync(join(process.cwd(), "db", "migrations", folder), join(before, folder), { recursive: true });
    }
    process.env.INVESTING_MIGRATIONS = before;
    const path = join(scratch(), "urteile.sqlite");
    const old = new Database(path);
    const user = old.signIn("eigene@example.org", true).id;
    const base = { sector: "Tabak", region: "Europa", country: "GB", reportingCurrency: "GBP", priceCurrency: "GBP", priceDivisor: 1 };
    for (const id of ["VOLL", "HOCH", "LUECKE"])
      old.addStockIfMissing({ ...base, id, name: id, foundedYear: 1901, isFinancial: false, watched: true });
    old.close();
    const client = new DatabaseSync(path);
    const shared = client.prepare(
      "INSERT INTO manual_inputs (stock_id, key, value, note, updated_at) VALUES (?, ?, ?, 'alt', '2026-12-01')",
    );
    const own = client.prepare(
      "INSERT INTO input_overrides (user_id, stock_id, key, value, note, updated_at) VALUES (?, ?, ?, ?, 'eigen', '2026-12-02')",
    );
    const all = (id: string, values: Record<string, number>) => {
      for (const [key, value] of Object.entries(values)) shared.run(id, `risk.${key}`, value);
    };
    all("VOLL", { sector: 0.08, moat: -0.1, management: -0.05, forecast: 0.05, dependencies: 0.1, situation: 0 });
    all("HOCH", { management: 0.15, forecast: 0.4, dependencies: 0.2, situation: 0.3 });
    all("LUECKE", { forecast: 0.05, dependencies: 0.1 });
    own.run(user, "VOLL", "risk.situation", 0.2);
    own.run(user, "VOLL", "risk.moat", 0.1);
    client.close();

    delete process.env.INVESTING_MIGRATIONS;
    const db = new Database(path);
    const values = (id: string) => Object.fromEntries(db.manualInputs(id).map((input) => [input.key, input.value]));
    expect(values("VOLL")).toEqual({ "risk.sector": 0.08, "risk.management": 0, "risk.forecast": expect.closeTo(0.15) });
    expect(values("HOCH")).toEqual({ "risk.management": 0.15, "risk.forecast": 0.6 });
    // Fehlt eines der drei Urteile, bleibt der neue Faktor offen.
    expect(values("LUECKE")).toEqual({});
    // Wer eines übersteuert hat, behält seine Sicht: eigene Lage, sonst die gemeinsamen Werte.
    expect(db.inputOverrides(user, "VOLL").map((input) => [input.key, input.value])).toEqual([["risk.forecast", expect.closeTo(0.35)]]);
    const history = db.manualInputHistory("VOLL").map((row) => [row.key, row.value]);
    expect(history).toEqual(
      expect.arrayContaining([
        ["risk.moat", -0.1],
        ["risk.forecast", 0.05],
        ["risk.forecast", expect.closeTo(0.15)],
      ]),
    );
    db.close();
  });

  it("melden eine fehlerhafte Migration und lassen die Datenbank unverändert", () => {
    const folder = scratch();
    mkdirSync(join(folder, "20260101000000_kaputt"));
    writeFileSync(
      join(folder, "20260101000000_kaputt", "migration.sql"),
      "CREATE TABLE a (x);\n--> statement-breakpoint\nINSERT INTO fehlt VALUES (1);",
    );
    process.env.INVESTING_MIGRATIONS = folder;
    const path = join(scratch(), "kaputt.sqlite");
    expect(() => new Database(path)).toThrow(/fehlt/);
    const client = new DatabaseSync(path);
    expect(names(client, "table")).not.toContain("a");
    client.close();
  });
});
