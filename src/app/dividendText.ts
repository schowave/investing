import type { DividendHint } from "../portfolio/dividends.ts";
import { amount, isoDate } from "./format.ts";

const money = (value: number) => amount(value, value < 1 ? 3 : 2);

/** Hinweis auf eine Kürzung oder ausgebliebene Dividende als Satz ohne Punkt. */
export const dividendHintText = (hint: DividendHint): string =>
  hint.kind === "gekürzt"
    ? `Dividende ${money(hint.before)} → ${money(hint.after)} ${hint.currency}, Ex-Tag ${isoDate(hint.date)}`
    : `Dividende ausgeblieben, erwartet um den ${isoDate(hint.date)} (Vorjahr ${money(hint.before)} ${hint.currency})`;
