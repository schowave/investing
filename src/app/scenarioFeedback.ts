// Gemeinsames der Rückmeldungen zu Szenarien für Seite und Server Action („use server“ erlaubt dort nur Funktionen).

import type { FeedbackStatus, FeedbackVerdict } from "../data/db.ts";

/** Name, unter dem der Leser zuletzt eine Rückmeldung gegeben hat; die Seite füllt ihn vor. */
export const FEEDBACK_AUTHOR_COOKIE = "rueckmeldung_name";

export const VERDICT_LABEL: Record<FeedbackVerdict, string> = { passt: "passt", "passt-nicht": "passt nicht", fehlt: "Szenario fehlt" };

export const STATUS_LABEL: Record<FeedbackStatus, string> = {
  offen: "offen",
  uebernommen: "übernommen",
  abgelehnt: "abgelehnt",
  beantwortet: "beantwortet",
};
