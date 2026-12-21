"use client";

// Am Telefon: Lupe in der Kopfleiste, die nur das Suchfeld aufklappt. Schließt bei Klick daneben, Escape und Seitenwechsel.

import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef } from "react";

export function SearchToggle({ children }: { children: ReactNode }) {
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
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !box.contains(event.target as Node)) box.removeAttribute("open");
    };
    document.addEventListener("click", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("click", close);
      document.removeEventListener("keydown", close);
    };
  }, []);
  return (
    <details
      className="search-toggle"
      ref={ref}
      onToggle={(event) => {
        if (event.currentTarget.open) event.currentTarget.querySelector("input")?.focus();
      }}
    >
      <summary aria-label="Aktie suchen">
        <svg className="search-glyph" viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="8.5" cy="8.5" r="5.5" />
          <path d="m13 13 4 4" />
        </svg>
      </summary>
      <div className="search-toggle-panel">{children}</div>
    </details>
  );
}
