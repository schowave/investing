// Eigene Werte eines Nutzers (Spezifikation 6): Sie übersteuern für ihn die gemeinsamen Werte von Hand, nur in der Rechnung
// für ihn. Getrennt von `run.ts`, weil Rückblick, Vorwärtsprotokoll und Szenarien sie nicht kennen.

import type { Database, ManualInput } from "../../../data/db.ts";
import type { InputKey, InputValues } from "./valuation.ts";
import { INPUT_KEYS } from "./valuation.ts";

/**
 * Legt die eigenen Werte von `options.user` über `manual`. @param split bereinigt das Rückflussniveau um spätere Splits und
 * vermerkt das in `notes`. @returns den Nutzer, wenn er für diesen Titel eigene Werte hat, sonst `undefined`.
 */
export function applyOwnInputs(
  db: Database,
  stockId: string,
  options: { manual?: boolean; user?: number },
  manual: InputValues,
  split: {
    afterSplits: (input: ManualInput, splits: readonly { date: string; ratio: number }[], notes: string[]) => number;
    splits: readonly { date: string; ratio: number }[];
    notes: string[];
  },
): number | undefined {
  if (options.manual === false || options.user === undefined) return undefined;
  let owned: number | undefined;
  for (const input of db.inputOverrides(options.user, stockId)) {
    if (!(INPUT_KEYS as string[]).includes(input.key)) continue;
    manual[input.key as InputKey] = input.key === "payoutLevel" ? split.afterSplits(input, split.splits, split.notes) : input.value;
    owned = options.user;
  }
  return owned;
}
