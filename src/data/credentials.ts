// Zugangsdaten je Nutzer für comdirect und wikifolio (ADR 0003, Spezifikation 6.1): verschlüsselt mit AES-256-GCM unter
// `CREDENTIALS_KEY` (32 Byte, Base64). Nutzer und Broker sind als zusätzliche Daten gebunden: Ein Datensatz lässt sich nicht
// einem anderen Nutzer unterschieben. Klartext verlässt dieses Modul nur zum Abruf; PIN und TAN werden nie gespeichert.

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { z } from "zod";
import { type ComdirectConfig, comdirectConfig } from "../comdirect/api.ts";
import { type Database, FIRST_USER_ID } from "./db.ts";
import { type WikifolioCredentials, wikifolioCredentials } from "./wikifolio.ts";

type Env = Record<string, string | undefined>;

export const BROKERS = ["comdirect", "wikifolio"] as const;
export type Broker = (typeof BROKERS)[number];

const field = (label: string) =>
  z
    .string({ error: `${label} fehlt.` })
    .trim()
    .min(1, `${label} fehlt.`)
    .max(500, `${label} ist zu lang.`);

/** Formularfelder und gespeicherter Inhalt je Broker; geprüft beim Speichern und nach dem Entschlüsseln. */
const SCHEMAS = {
  comdirect: z.object({
    clientId: field("Client-ID"),
    clientSecret: field("Client-Secret"),
    username: field("Zugangsnummer"),
  }),
  wikifolio: z.object({
    clientApiKey: field("Client-API-Key"),
    userApiKey: field("User-API-Key"),
  }),
} satisfies Record<Broker, z.ZodType>;

interface Values {
  comdirect: ComdirectConfig;
  wikifolio: WikifolioCredentials;
}

/** Was schon in der Umgebung stand, bevor es Nutzer gab: übernimmt der erste Nutzer einmal (vermerkt als Einstellung). */
const FROM_ENV: { [B in Broker]: (env: Env) => Values[B] | null } = {
  comdirect: (env) => comdirectConfig(env),
  wikifolio: (env) => wikifolioCredentials(env),
};
const adoptedKey = (broker: Broker) => `zugangsdaten-uebernommen:${broker}`;

const VERSION = "v1";
const IV_BYTES = 12;
const TAG_BYTES = 16;

/** Schlüssel aus `CREDENTIALS_KEY`; `null`, wenn er fehlt oder nicht 32 Byte hat (dann lässt sich nichts speichern). */
export function credentialsKey(env: Env = process.env): Buffer | null {
  const raw = env.CREDENTIALS_KEY?.trim();
  if (!raw) return null;
  const key = Buffer.from(raw, "base64");
  return key.length === 32 ? key : null;
}

const aad = (userId: number, broker: Broker) => Buffer.from(`${userId}:${broker}`);

function seal(key: Buffer, userId: number, broker: Broker, plain: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(aad(userId, broker));
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `${VERSION}.${Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64")}`;
}

/** Entschlüsselt; wirft bei falschem Schlüssel, fremdem Nutzer oder verändertem Inhalt. */
function unseal(key: Buffer, userId: number, broker: Broker, sealed: string): string {
  const [version, data] = sealed.split(".");
  if (version !== VERSION || !data) throw new Error("unbekanntes Format");
  const bytes = Buffer.from(data, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, IV_BYTES));
  decipher.setAAD(aad(userId, broker));
  decipher.setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  return Buffer.concat([decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8");
}

export class CredentialsError extends Error {
  override name = "CredentialsError";
}

/**
 * Stand je Broker für Konto und Nutzer-Seite: gespeichert (mit Zeitpunkt), noch aus der Umgebung (erster Nutzer ohne
 * `CREDENTIALS_KEY`) oder `null`. Werte zeigt die Oberfläche nie.
 */
export type CredentialState = { saved: string } | "umgebung" | null;
export type CredentialStatus = Record<Broker, CredentialState>;

export class Credentials {
  readonly #db: Database;
  readonly #env: Env;
  readonly #key: Buffer | null;

  constructor(db: Database, env: Env = process.env) {
    this.#db = db;
    this.#env = env;
    this.#key = credentialsKey(env);
  }

  /** Lässt sich speichern? Ohne `CREDENTIALS_KEY` nicht. */
  get storable(): boolean {
    return this.#key !== null;
  }

  status(userId: number): CredentialStatus {
    const fromEnv = new Set(BROKERS.filter((broker) => this.#adopt(userId, broker) !== null));
    const dates = this.#db.credentialDates(userId);
    const state = (broker: Broker): CredentialState => {
      const saved = dates.get(broker);
      return saved ? { saved } : fromEnv.has(broker) ? "umgebung" : null;
    };
    return { comdirect: state("comdirect"), wikifolio: state("wikifolio") };
  }

  comdirect(userId: number): ComdirectConfig | null {
    return this.#read(userId, "comdirect");
  }

  wikifolio(userId: number): WikifolioCredentials | null {
    return this.#read(userId, "wikifolio");
  }

  /** Prüft die Felder eines Formulars und speichert sie verschlüsselt. Wirft `CredentialsError` mit einem Grund für den Nutzer. */
  save(userId: number, broker: Broker, input: unknown, now: Date = new Date()): void {
    if (!this.#key) throw new CredentialsError("Zugangsdaten lassen sich nicht speichern: CREDENTIALS_KEY fehlt im Server.");
    const parsed = SCHEMAS[broker].safeParse(input);
    if (!parsed.success) throw new CredentialsError(parsed.error.issues[0]?.message ?? "Ungültige Angaben.");
    this.#db.storeSealedCredentials(userId, broker, seal(this.#key, userId, broker, JSON.stringify(parsed.data)), now.toISOString());
    this.#db.setSetting(adoptedKey(broker), "ja");
  }

  remove(userId: number, broker: Broker): void {
    // Auch beim ersten Nutzer: Entfernt ist entfernt, die Umgebung springt nicht wieder ein.
    if (userId === FIRST_USER_ID) this.#db.setSetting(adoptedKey(broker), "ja");
    this.#db.deleteCredentials(userId, broker);
  }

  #read<B extends Broker>(userId: number, broker: B): Values[B] | null {
    const fromEnv = this.#adopt(userId, broker);
    const row = this.#db.sealedCredentials(userId, broker);
    if (!row) return fromEnv;
    if (!this.#key) return null;
    try {
      return SCHEMAS[broker].parse(JSON.parse(unseal(this.#key, userId, broker, row.sealed))) as Values[B];
    } catch {
      // Kein Inhalt in die Meldung: Er könnte ein Geheimnis sein.
      console.error(`Zugangsdaten ${broker} von Nutzer ${userId} lassen sich nicht entschlüsseln (anderer CREDENTIALS_KEY?).`);
      return null;
    }
  }

  /**
   * Übernimmt einmal, was für den ersten Nutzer noch in der Umgebung steht. Ohne Schlüssel gelten die Werte der Umgebung weiter
   * (Rückgabe), damit nichts ausfällt, bis `CREDENTIALS_KEY` gesetzt ist.
   */
  #adopt<B extends Broker>(userId: number, broker: B): Values[B] | null {
    if (userId !== FIRST_USER_ID || this.#db.setting(adoptedKey(broker)) !== null) return null;
    const values = FROM_ENV[broker](this.#env) as Values[B] | null;
    if (!values) return null;
    if (!this.#key) return values;
    if (!this.#db.sealedCredentials(userId, broker))
      this.#db.storeSealedCredentials(userId, broker, seal(this.#key, userId, broker, JSON.stringify(values)), new Date().toISOString());
    this.#db.setSetting(adoptedKey(broker), "ja");
    return null;
  }
}
