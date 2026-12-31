"use server";

// Server Actions der Seite „Einstellungen“ (nur Verwalter, Spezifikation 3 und 6): Modell je Aufgabe und die Schlüssel der
// Anbieter. Ein Schlüssel erscheint nie in einer Meldung oder Adresse.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { claudeKeyWorks, providerReady } from "../data/claude.ts";
import { geminiKeyWorks } from "../data/gemini.ts";
import {
  chosenModel,
  KEY_PROVIDERS,
  type KeyProvider,
  MODEL_TASKS,
  MODELS,
  PROVIDER_NAME,
  providerOf,
  removeKey,
  saveKey,
  selectedModel,
  selectModel,
} from "../data/models.ts";
import { database } from "./server.ts";
import { administrator } from "./session.ts";

const PAGE = "/einstellungen";
const fail = (reason: string): never => redirect(`${PAGE}?fehler=${encodeURIComponent(reason)}`);

const Choice = z.enum(["", ...MODELS.map((m) => m.id)]);
const Provider = z.enum(KEY_PROVIDERS);
const KEY_FORM: Record<KeyProvider, { pattern: RegExp; hint: string }> = {
  // Admin-Schlüssel (sk-ant-admin…) verwalten die Organisation und rufen keine Modelle auf.
  claude: { pattern: /^sk-ant-(?!admin)[\w-]{20,}$/, hint: "Ein Schlüssel von Anthropic beginnt mit „sk-ant-“ (kein Admin-Schlüssel)." },
  gemini: { pattern: /^[\w.-]{20,}$/, hint: "Das sieht nicht nach einem Schlüssel aus Google AI Studio aus." },
};
const KEY_WORKS: Record<KeyProvider, (key: string) => Promise<boolean>> = { claude: claudeKeyWorks, gemini: geminiKeyWorks };

/** Speichert die Modelle aller Aufgaben; ein Modell ohne Schlüssel lehnt sie ab, sonst scheiterte erst der nächste Lauf. */
export async function saveModels(form: FormData): Promise<void> {
  await administrator();
  const db = database();
  const choices = MODEL_TASKS.map((task) => {
    const choice = Choice.safeParse(form.get(task));
    const model = choice.success ? MODELS.find((m) => m.id === choice.data) : undefined;
    if (!choice.success || (model && !model.tasks.includes(task))) return fail("Dieses Modell steht dafür nicht zur Wahl.");
    const provider = model && providerOf(model.id);
    if (provider && !providerReady(provider)) return fail(`Für ${PROVIDER_NAME[provider]} fehlt noch der Schlüssel; erst ihn hinterlegen.`);
    return { task, model: model?.id ?? null };
  });
  for (const { task, model } of choices) selectModel(db, task, model);
  revalidatePath("/", "layout");
  redirect(`${PAGE}?gespeichert=modelle`);
}

/** Hinterlegt den Schlüssel eines Anbieters, wenn der ihn annimmt (kostenlose Abfrage der Modelle). */
export async function saveProviderKey(provider: string, form: FormData): Promise<void> {
  await administrator();
  const which = Provider.safeParse(provider);
  if (!which.success) redirect(PAGE);
  const { pattern, hint } = KEY_FORM[which.data];
  const key = z.string().trim().max(500).regex(pattern).safeParse(form.get("schluessel"));
  if (!key.success) return fail(hint);
  if (!(await KEY_WORKS[which.data](key.data))) return fail(`${PROVIDER_NAME[which.data]} nimmt diesen Schlüssel nicht an.`);
  if (!saveKey(database(), which.data, key.data)) return fail("Speichern nicht möglich: CREDENTIALS_KEY fehlt im Server.");
  revalidatePath("/", "layout");
  redirect(`${PAGE}?gespeichert=${which.data}`);
}

/** Entfernt einen hinterlegten Schlüssel; Aufgaben, die ihn brauchten, fallen auf die Vorgabe zurück. */
export async function removeProviderKey(provider: string): Promise<void> {
  await administrator();
  const which = Provider.safeParse(provider);
  if (!which.success) redirect(PAGE);
  const db = database();
  removeKey(db, which.data);
  for (const task of MODEL_TASKS) {
    if (selectedModel(task, db) !== null && !providerReady(providerOf(chosenModel(task)))) selectModel(db, task, null);
  }
  revalidatePath("/", "layout");
  redirect(`${PAGE}?entfernt=${which.data}`);
}
