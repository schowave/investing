import { describe, expect, it } from "vitest";
import type { OrderEntry } from "../data/db.ts";
import { buyReason, minOrderEur, orderFee, orderSheet, type RowAction, todoRows } from "./orders.ts";

const row = (id: string, action: RowAction, changeEur: number, shares = 1, targetWeight = action === "kaufen" ? 0.1 : 0) => ({
  id,
  action,
  changeEur,
  shares,
  targetWeight,
});
const skipped = (stockId: string, extra: Partial<OrderEntry> = {}): OrderEntry => ({
  id: 1,
  stockId,
  at: "2026-12-01T10:00:00Z",
  action: "kaufen",
  status: "übergangen",
  proposedEur: 2000,
  shares: null,
  priceEur: null,
  feeEur: null,
  note: "",
  metric: null,
  rank: null,
  strategy: "s",
  strategyVersion: "1",
  undo: null,
  limitEur: null,
  validUntil: null,
  brokerOrderId: null,
  brokerStatus: null,
  ...extra,
});
const ids = (rows: readonly { id: string }[]) => rows.map((r) => r.id);

describe("todoRows", () => {
  it("ordnet Verkäufe vor Käufe, je größter Betrag zuerst, dann gehaltene Titel ohne Bewertung oder mit zweifelhaften Zahlen", () => {
    const rows = [
      row("kauf-klein", "kaufen", 500),
      row("halten", "halten", 0),
      row("verkauf-klein", "verkaufen", -300),
      row("offen-gehalten", "bewerten", 0),
      row("offen-neu", "bewerten", 0, 0),
      row("zweifel", "prüfen", 0),
      row("kauf-gross", "kaufen", 7000),
      row("verkauf-gross", "verkaufen", -16000),
    ];
    expect(ids(todoRows(rows))).toEqual(["verkauf-gross", "verkauf-klein", "kauf-gross", "kauf-klein", "offen-gehalten", "zweifel"]);
  });
});

describe("orderSheet", () => {
  const rows = [
    row("grenze", "kaufen", 1000),
    row("klein", "kaufen", 999),
    row("rest", "verkaufen", -40),
    row("teil", "verkaufen", -40, 5, 0.1),
    row("zweifel", "prüfen", 0),
  ];

  it("klappt Käufe und Teilverkäufe unter 1.000 € ein, nie einen Verkauf auf 0", () => {
    const sheet = orderSheet(rows, { source: "comdirect", totalEur: 0, strategy: "s", entries: [] });
    expect(ids(sheet.now)).toEqual(["rest", "grenze", "zweifel"]);
    expect(ids(sheet.small)).toEqual(["teil", "klein"]);
  });

  it("klappt bei einem Wikifolio ein, was unter einem halben Prozent des Portfolios liegt", () => {
    expect(minOrderEur("hand", 90_000)).toBe(1000);
    expect(minOrderEur("muster", 90_000)).toBe(0);
    const sheet = orderSheet([...rows, row("ein-euro", "kaufen", 1), row("knapp", "kaufen", 450)], {
      source: "wikifolio",
      totalEur: 90_123,
      strategy: "s",
      entries: [],
    });
    expect(sheet.minimum).toBe(450);
    expect(ids(sheet.now)).toEqual(["rest", "grenze", "klein", "knapp", "zweifel"]);
    expect(ids(sheet.small)).toEqual(["teil", "ein-euro"]);
  });

  it("blendet Übergangenes aus, bis Betrag, Richtung oder Strategie sich ändern", () => {
    const sheet = (changeEur: number, entries: OrderEntry[], strategy = "s") =>
      orderSheet([row("a", changeEur > 0 ? "kaufen" : "verkaufen", changeEur)], { source: "hand", totalEur: 0, strategy, entries });
    expect(sheet(2000, [skipped("a")]).skipped).toHaveLength(1);
    expect(sheet(2500, [skipped("a")]).skipped).toHaveLength(1);
    expect(sheet(2501, [skipped("a")]).now).toHaveLength(1);
    expect(sheet(1499, [skipped("a")]).now).toHaveLength(1);
    expect(sheet(-2000, [skipped("a")]).now).toHaveLength(1);
    expect(sheet(2000, [skipped("a")], "andere").now).toHaveLength(1);
    // Es zählt der jüngste Eintrag: Nach einem Auftrag gilt das Übergehen davor nicht mehr.
    expect(sheet(2000, [skipped("a", { status: "ausgeführt" }), skipped("a")]).now).toHaveLength(1);
  });
});

describe("Grund und Gebühr", () => {
  it("nennt, warum gekauft werden soll", () => {
    expect(buyReason({ shares: 0 })).toBe("neu im Ziel");
    expect(buyReason({ shares: 3 })).toBe("unter Zielgewicht");
  });

  it("schätzt die Gebühr der comdirect zwischen Mindest- und Höchstbetrag", () => {
    expect(orderFee("comdirect", 500)).toBe(9.9);
    expect(orderFee("comdirect", 4000)).toBe(14.9);
    expect(orderFee("comdirect", 100_000)).toBe(59.9);
    expect(orderFee("wikifolio", 4000)).toBe(0);
    expect(orderFee("hand", 4000)).toBeNull();
  });

  it("setzt Vorschläge ab, für die schon eine Order bei wikifolio liegt, auch wenn sich der Betrag ändert", () => {
    const rows = [row("A", "kaufen", 5000), row("B", "kaufen", 2000)];
    const entries = [skipped("A", { status: "aufgegeben", brokerOrderId: "o-1" })];
    const sheet = orderSheet(rows, { source: "wikifolio", totalEur: 0, strategy: "s", entries });
    expect(ids(sheet.now)).toEqual(["B"]);
    expect(sheet.placed.map((p) => p.row.id)).toEqual(["A"]);
    // Verfallen oder ausgeführt: Der Vorschlag steht wieder oben.
    const later = orderSheet(rows, { source: "wikifolio", totalEur: 0, strategy: "s", entries: [skipped("A", { status: "verfallen" })] });
    expect(ids(later.now)).toEqual(["A", "B"]);
  });
});
