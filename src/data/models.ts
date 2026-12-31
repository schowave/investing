// Welches Modell welche Aufgabe macht und mit welchem Schlüssel (Seite „Einstellungen“, Spezifikation 3): gewählt und
// hinterlegt vom Verwalter, sonst gilt die Umgebung. Oberfläche und Worker sind zwei Prozesse mit derselben Datenbank; gelesen
// wird deshalb bei jedem Aufruf, eine Änderung wirkt sofort in beiden.

import type { Database } from "./db.ts";
import type { ModelCall } from "./schema.ts";
import { credentialsKey, seal, unseal } from "./seal.ts";

/** Aufgaben, die ein Sprachmodell erledigt; dieselben Namen wie `model_calls.purpose`. */
export const MODEL_TASKS = ["recherche", "einstufen", "daten", "bericht"] as const satisfies readonly ModelCall["purpose"][];
export type ModelTask = (typeof MODEL_TASKS)[number];

export type Provider = "gemini" | "claude" | "jev";
/** Anbieter, deren Schlüssel der Verwalter hinterlegen kann; Jev bekommt seinen nur aus der Umgebung. */
export const KEY_PROVIDERS = ["claude", "gemini"] as const satisfies readonly Provider[];
export type KeyProvider = (typeof KEY_PROVIDERS)[number];

export const PROVIDER_NAME: Record<Provider, string> = { gemini: "Gemini", claude: "Claude", jev: "Jev" };
const ENV_KEY: Record<Provider, string> = { gemini: "GEMINI_API_KEY", claude: "ANTHROPIC_API_KEY", jev: "TYPESAFE_API_KEY" };

interface ModelOption {
  id: string;
  label: string;
  tasks: readonly ModelTask[];
}

const JUDGING: readonly ModelTask[] = ["recherche", "einstufen"];
/**
 * Modelle zur Auswahl. „Daten nachprüfen“ und „Berichte lesen“ sind nur für Gemini gebaut. Ein neues Modell braucht hier eine
 * Zeile und einen Preis in `src/jobs/judgeCost.ts`.
 */
export const MODELS: readonly ModelOption[] = [
  { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash", tasks: MODEL_TASKS },
  { id: "gemini-helium", label: "Gemini Helium", tasks: MODEL_TASKS },
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite", tasks: ["einstufen"] },
  { id: "claude-opus-5-6", label: "Claude Opus 5.6", tasks: JUDGING },
  { id: "claude-sonnet-5-6", label: "Claude Sonnet 5.6", tasks: JUDGING },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", tasks: JUDGING },
  { id: "claude-opus-5-5", label: "Claude Opus 5.5", tasks: JUDGING },
  { id: "jev-latest", label: "Jev", tasks: ["einstufen"] },
];

export const providerOf = (model: string): Provider =>
  model.startsWith("gemini") ? "gemini" : model.startsWith("claude") ? "claude" : "jev";
export const modelLabel = (model: string): string => MODELS.find((m) => m.id === model)?.label ?? model;

const GEMINI_DEFAULT = "gemini-3.8-flash";
/**
 * Helium nannte am 31.12.2026 bei drei Titeln mehr belegte Einzelheiten als 3.8 Flash (Anteil des größten Auszahlungspartners,
 * Liefervertrag mit dem größten Abnehmer). Fürs Einstufen und Nachprüfen kostet es mehr, ohne besser zu sein.
 */
const GEMINI_RESEARCH_DEFAULT = "gemini-helium";
const CLAUDE_RESEARCH_DEFAULT = "claude-opus-5-5";

/** Was ohne Wahl des Verwalters gilt: `RESEARCH_LLM`, `JUDGE_LLM` und `GEMINI_MODEL` aus der Umgebung, sonst feste Vorgaben. */
export function defaultModel(task: ModelTask): string {
  const gemini = process.env.GEMINI_MODEL;
  if (task === "recherche") return process.env.RESEARCH_LLM === "gemini" ? gemini || GEMINI_RESEARCH_DEFAULT : CLAUDE_RESEARCH_DEFAULT;
  if (task === "einstufen") {
    const judge = process.env.JUDGE_LLM?.toLowerCase();
    if (judge === "jev" || (judge !== "gemini" && !hasKey("gemini"))) return "jev-latest";
  }
  return gemini || GEMINI_DEFAULT;
}

type Recorder = (call: Omit<ModelCall, "id">) => void;
type ModelsDb = Pick<Database, "setting" | "sealedCredentials"> & { saveModelCall: Recorder };
// Next.js lädt Module je Bündel mehrfach; die Datenbank gilt für den ganzen Prozess.
const holder = globalThis as { modelsDb?: ModelsDb };

/** Ab jetzt gelten in diesem Prozess Wahl und Schlüssel aus dieser Datenbank, und jeder Aufruf steht in `model_calls`. */
export function connectModels(db: ModelsDb): void {
  holder.modelsDb = db;
}

/** Schreibt einen bezahlten Aufruf mit; scheitert das, bleibt die Antwort trotzdem brauchbar. */
export function recordCall(call: Omit<ModelCall, "id" | "at">): void {
  try {
    holder.modelsDb?.saveModelCall({ at: new Date().toISOString(), ...call });
  } catch (error) {
    console.warn(`Verbrauch von ${call.model} nicht mitgeschrieben: ${error instanceof Error ? error.message : error}`);
  }
}

const settingKey = (task: ModelTask) => `modell:${task}`;
const offered = (task: ModelTask, model: string) => MODELS.some((m) => m.id === model && m.tasks.includes(task));

/** Die Wahl des Verwalters; `null` ohne eine oder wenn es das Modell nicht mehr gibt (dann gilt die Vorgabe). */
export function selectedModel(task: ModelTask, db: Pick<Database, "setting"> | undefined = holder.modelsDb): string | null {
  const model = db?.setting(settingKey(task));
  return model && offered(task, model) ? model : null;
}

/** Das Modell, das die Aufgabe jetzt erledigt. */
export const chosenModel = (task: ModelTask): string => selectedModel(task) ?? defaultModel(task);

/** Speichert die Wahl; `null` heißt Vorgabe. Wirft bei einem Modell, das die Aufgabe nicht kann. */
export function selectModel(db: Pick<Database, "setSetting">, task: ModelTask, model: string | null): void {
  if (model !== null && !offered(task, model)) throw new Error("Dieses Modell steht dafür nicht zur Wahl.");
  db.setSetting(settingKey(task), model ?? "");
}

// --- Schlüssel ----------------------------------------------------------------------------------------------------

/** Die Schlüssel gehören keinem Nutzer: Sie liegen in `user_credentials` unter dieser Kennung, die nie ein Nutzer bekommt. */
const SERVER_ID = 0;
const owner = (provider: Provider) => `anbieter:${provider}`;

function storedKey(provider: Provider): string | null {
  const row = holder.modelsDb?.sealedCredentials(SERVER_ID, owner(provider));
  const key = credentialsKey();
  if (!row || !key) return null;
  try {
    return unseal(key, owner(provider), row.sealed);
  } catch {
    // Kein Inhalt in die Meldung: Er könnte ein Geheimnis sein.
    console.error(`Der Schlüssel für ${PROVIDER_NAME[provider]} lässt sich nicht entschlüsseln (anderer CREDENTIALS_KEY?).`);
    return null;
  }
}

/** Schlüssel eines Anbieters: der hinterlegte, sonst der aus der Umgebung. Nie anzeigen. */
export const apiKey = (provider: Provider): string | null => storedKey(provider) ?? (process.env[ENV_KEY[provider]] || null);
export const hasKey = (provider: Provider): boolean => apiKey(provider) !== null;
/** Für den Hinweis, wenn er fehlt. */
export const keyName = (provider: Provider): string => `Der Schlüssel für ${PROVIDER_NAME[provider]}`;

/** Woher der Schlüssel kommt: hinterlegt (mit Zeitpunkt), aus der Umgebung des Servers oder gar nicht. */
export function keyState(db: Pick<Database, "credentialDates">, provider: KeyProvider): { saved: string } | "umgebung" | null {
  const saved = db.credentialDates(SERVER_ID).get(owner(provider));
  return saved ? { saved } : process.env[ENV_KEY[provider]] ? "umgebung" : null;
}

/** Speichert einen Schlüssel verschlüsselt; `false`, wenn dem Server `CREDENTIALS_KEY` fehlt. */
export function saveKey(db: Pick<Database, "storeSealedCredentials">, provider: KeyProvider, value: string, now = new Date()): boolean {
  const key = credentialsKey();
  if (!key) return false;
  db.storeSealedCredentials(SERVER_ID, owner(provider), seal(key, owner(provider), value), now.toISOString());
  return true;
}

/** Entfernt den hinterlegten Schlüssel; einer aus der Umgebung gilt dann wieder. */
export const removeKey = (db: Pick<Database, "deleteCredentials">, provider: KeyProvider): void =>
  db.deleteCredentials(SERVER_ID, owner(provider));
