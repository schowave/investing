"use client";

// Fragezeichen neben einer Überschrift: Die Erklärung einer Seite oder eines Abschnitts steht dahinter statt als Text darüber,
// damit oben nur steht, was sich ändert (Zahlen, Stand). Ein <details>, damit es ohne JavaScript aufgeht; das Skript schließt
// es bei Klick daneben, Escape und Seitenwechsel. Das Feld liegt über dem Inhalt, unter dem Zeichen.

import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef } from "react";

/** Abstand der Erklärung zum Bildschirmrand. */
const EDGE = 16;

/** Hängt die Erklärung ans „?“, rückt sie nach links, wo sie über den rechten Rand ragte, und holt sie ganz ins Bild. */
function place(box: HTMLDetailsElement) {
  const body = box.querySelector<HTMLElement>(".help-body");
  if (!box.open || !body) return;
  const right = box.getBoundingClientRect().left + body.offsetWidth;
  body.style.left = `${Math.min(0, document.documentElement.clientWidth - EDGE - right)}px`;
  body.scrollIntoView({ block: "nearest" });
}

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
    <details className="help" ref={ref} onToggle={(event) => place(event.currentTarget)}>
      <summary aria-label={label} title={label}>
        <span aria-hidden="true">?</span>
      </summary>
      <div className="help-body">{children}</div>
    </details>
  );
}
