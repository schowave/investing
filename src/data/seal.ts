// Verschlüsselt Geheimnisse für die Datenbank (Zugangsdaten der Nutzer, Schlüssel der Modell-Anbieter): AES-256-GCM unter
// `CREDENTIALS_KEY` (32 Byte, Base64). Der Besitzer ist als zusätzliche Daten gebunden: Ein Datensatz lässt sich nicht einem
// anderen unterschieben.

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export type Env = Record<string, string | undefined>;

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

export function seal(key: Buffer, owner: string, plain: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(owner));
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return `${VERSION}.${Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64")}`;
}

/** Entschlüsselt; wirft bei falschem Schlüssel, fremdem Besitzer oder verändertem Inhalt. */
export function unseal(key: Buffer, owner: string, sealed: string): string {
  const [version, data] = sealed.split(".");
  if (version !== VERSION || !data) throw new Error("unbekanntes Format");
  const bytes = Buffer.from(data, "base64");
  const decipher = createDecipheriv("aes-256-gcm", key, bytes.subarray(0, IV_BYTES));
  decipher.setAAD(Buffer.from(owner));
  decipher.setAuthTag(bytes.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  return Buffer.concat([decipher.update(bytes.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8");
}
