// Benachrichtigung aufs Telefon über ntfy (Spezifikation 6.2): ein POST mit JSON an `NTFY_URL` (Umlaute gingen in Kopfzeilen
// verloren), das Thema `NTFY_TOPIC` steht im Körper. Ohne `NTFY_TOPIC` gibt es
// keine; die Aufgabe in der Anwendung steht trotzdem. Die Nachricht nennt keinen Namen und keine Begründung, weil sie über
// einen fremden Dienst geht; was angefragt wurde, steht nur in der Anwendung.

const DEFAULT_URL = "https://ntfy.sh";
const TIMEOUT_MS = 5000;

export interface Notice {
  title: string;
  message: string;
  /** Adresse, die ein Tippen auf die Benachrichtigung öffnet. */
  click?: string;
}

/** Ob Benachrichtigungen eingerichtet sind. */
export const notifyConfigured = () => Boolean(process.env.NTFY_TOPIC?.trim());

/**
 * Schickt die Benachrichtigung; ein Fehler wird protokolliert und nicht weitergereicht.
 * @param options.topic Thema eines Nutzers; ohne Angabe das des Verwalters (`NTFY_TOPIC`).
 * @returns ob sie angekommen ist.
 */
export async function notify(notice: Notice, options: { topic?: string; fetcher?: typeof fetch } = {}): Promise<boolean> {
  const fetcher = options.fetcher ?? fetch;
  const topic = options.topic ?? process.env.NTFY_TOPIC?.trim();
  if (!topic) return false;
  const base = (process.env.NTFY_URL?.trim() || DEFAULT_URL).replace(/\/+$/, "");
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const token = process.env.NTFY_TOKEN?.trim();
  if (token) headers.Authorization = `Bearer ${token}`;
  const body = { topic, title: notice.title, message: notice.message, tags: ["bell"], ...(notice.click ? { click: notice.click } : {}) };
  try {
    const response = await fetcher(base, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) console.warn(`ntfy: Status ${response.status}`);
    return response.ok;
  } catch (error) {
    console.warn(`ntfy: ${error instanceof Error ? error.message : String(error)}`);
    return false;
  }
}
