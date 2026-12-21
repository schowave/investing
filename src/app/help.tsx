"use client";

// Fragezeichen neben einer Überschrift: Die Erklärung einer Seite oder eines Abschnitts steht dahinter statt als Text darüber,
// damit oben nur steht, was sich ändert (Zahlen, Stand). Ein <details>, damit es ohne JavaScript aufgeht; das Skript schließt
// es bei Klick daneben, Escape und Seitenwechsel. Das Feld liegt über dem Inhalt, am Anfang der Zeile (`.title-line`).

import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef } from "react";

export function Help({ label = "Erklärung", children }: { label?: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  const pathname = usePathname();
  // biome-ignore lint/correctness/useExhaustiveDependencies: Schließen bei jedem Seitenwechsel.
  useEffect(() => {
    ref.current?.removeAttribute("open");
  }, [pathname]);
  useEffect(() => {
    const close = (event: Event) => {
      const box = ref.current;
      if (!box?.open) return;
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !box.contains(event.target as Node)) {
        box.removeAttribute("open");
        if (event instanceof KeyboardEvent) box.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  return (
    <details className="help" ref={ref}>
      <summary aria-label={label} title={label}>
        <span aria-hidden="true">?</span>
      </summary>
      <div className="help-body">{children}</div>
    </details>
  );
}
