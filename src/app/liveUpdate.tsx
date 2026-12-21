"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";

/**
 * Beobachtet einen Lauf im Hintergrund: Solange er aktiv ist, steht `running` da und die Seite holt alle paar Sekunden neue
 * Daten (`router.refresh()` tauscht die Werte aus, Scrollstand und Eingaben bleiben). Ist er fertig, während die Seite offen
 * war, steht `done` da, bis man es schließt; wer später kommt, sieht einfach die neuen Werte.
 */
export function LiveUpdate({
  active,
  running,
  done,
  failed = false,
  seconds = 4,
}: {
  active: boolean;
  running: ReactNode;
  done: ReactNode;
  /** Der Lauf ist gescheitert: Meldung rot statt grün. */
  failed?: boolean;
  seconds?: number;
}) {
  const router = useRouter();
  const [watched, setWatched] = useState(active);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (active) {
      setWatched(true);
      setDismissed(false);
    }
  }, [active]);

  useEffect(() => {
    if (!active) return;
    // Im Hintergrund (anderer Tab, gesperrtes iPhone) nicht abfragen; beim Zurückkehren sofort.
    const tick = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = setInterval(tick, seconds * 1000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [active, seconds, router]);

  if (active) {
    return (
      <div className="notice live" role="status">
        <span className="spinner" aria-hidden="true" />
        <span>{running}</span>
      </div>
    );
  }
  if (!watched || dismissed || done === null) return null;
  return (
    <div className={`notice live done ${failed ? "error" : "ok"}`} role="status">
      <span>{done}</span>
      <button type="button" className="notice-close" aria-label="Hinweis schließen" onClick={() => setDismissed(true)}>
        ×
      </button>
    </div>
  );
}
