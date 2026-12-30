"use client";

// Aufklappmenü der Kopfleiste als <details>, damit es ohne JavaScript aufgeht; das Skript schließt es bei Klick daneben, Escape
// und Seitenwechsel. Mit `hover` öffnet es am Rechner schon beim Zeigen; ein Klick hält es dann offen, statt es zu schließen.

import { usePathname, useSearchParams } from "next/navigation";
import { type MouseEvent, type PointerEvent, type ReactNode, useEffect, useRef } from "react";

export function MenuDetails(props: {
  className: string;
  /** Was für Vorleseprogramme am Knopf steht. */
  label: string;
  summary: ReactNode;
  hover?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const hovered = useRef(false);
  const pathname = usePathname();
  // Die Strategiewahl bleibt auf derselben Seite und ändert nur `?strategie=`; auch dann schließt das Menü.
  const query = useSearchParams().toString();
  const close = () => {
    hovered.current = false;
    ref.current?.removeAttribute("open");
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: Schließen bei jedem Seitenwechsel und jeder neuen Wahl.
  useEffect(close, [pathname, query]);
  useEffect(() => {
    const outside = (event: Event) => {
      const menu = ref.current;
      if (!menu?.open) return;
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !menu.contains(event.target as Node)) {
        hovered.current = false;
        menu.removeAttribute("open");
        if (event instanceof KeyboardEvent) menu.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("click", outside);
    document.addEventListener("keydown", outside);
    return () => {
      document.removeEventListener("click", outside);
      document.removeEventListener("keydown", outside);
    };
  }, []);
  const enter = (event: PointerEvent) => {
    if (event.pointerType !== "mouse" || ref.current?.open) return;
    hovered.current = true;
    ref.current?.setAttribute("open", "");
  };
  const leave = (event: PointerEvent) => {
    if (event.pointerType === "mouse" && hovered.current) close();
  };
  /** Ein Link im Menü schließt es, auch wenn er auf die offene Seite zeigt; der Klick auf den Knopf nach dem Zeigen hält es offen. */
  const click = (event: MouseEvent) => {
    const target = event.target as Element;
    if (target.closest("a")) return close();
    if (hovered.current && target.closest("summary")) {
      event.preventDefault();
      hovered.current = false;
    }
  };
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: bedient wird <summary>, das die Tastatur kennt.
    <details
      className={props.className}
      ref={ref}
      onClick={click}
      onPointerEnter={props.hover ? enter : undefined}
      onPointerLeave={props.hover ? leave : undefined}
    >
      <summary aria-label={props.label}>{props.summary}</summary>
      {props.children}
    </details>
  );
}
