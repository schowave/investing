"use client";

// Suchfelder mit Vorschlägen: Beim Tippen erscheinen bis zu acht Titel (Watchlist zuerst); Enter auf einem Vorschlag oder ein
// Klick öffnet die Aktienseite. Ohne Auswahl, und ohne JavaScript, schickt das Feld sein Formular ab: die Kopfleiste an den
// Datenvorrat, der Datenvorrat an sich selbst (Filter der Liste).

import { useRouter } from "next/navigation";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { stockPath } from "./origin.ts";
import type { Suggestion } from "./suche/route.ts";

/** Ein Suchfeld mit Vorschlagsliste, für jedes Formular; `name` ist der Parameter, den das Formular ohne Auswahl abschickt. */
export function SuggestField(props: {
  name?: string;
  defaultValue?: string;
  placeholder: string;
  label: string;
  /** Nach dem Öffnen eines Vorschlags leeren (Kopfleiste) oder den Begriff stehen lassen (Datenvorrat). */
  clearOnPick?: boolean;
  className?: string;
}) {
  const router = useRouter();
  const listId = useId();
  const [query, setQuery] = useState(props.defaultValue ?? "");
  const [hits, setHits] = useState<Suggestion[]>([]);
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) {
      setHits([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/suche?${new URLSearchParams({ q: term })}`, { signal: controller.signal })
        .then((response) => (response.ok ? response.json() : []))
        .then((found: Suggestion[]) => {
          setHits(found);
          setActive(-1);
        })
        .catch(() => undefined);
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const target = (hit: Suggestion) => stockPath(hit.id, `/vorrat?${new URLSearchParams({ q: query.trim() })}`);
  const go = (hit: Suggestion) => {
    setOpen(false);
    if (props.clearOnPick) setQuery("");
    router.push(target(hit));
  };
  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((index) => (hits.length === 0 ? -1 : (index + step + hits.length) % hits.length));
    } else if (event.key === "Enter" && open && hits[active]) {
      event.preventDefault();
      go(hits[active]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  };
  const shown = open && hits.length > 0;

  return (
    <div ref={box} className={`suggest-field${props.className ? ` ${props.className}` : ""}`}>
      <input
        type="search"
        name={props.name ?? "q"}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        // Zu bleibt die Liste, solange der Fokus in ihr bleibt (Pfeiltasten, Klick auf einen Vorschlag).
        onBlur={(event) => {
          if (!box.current?.contains(event.relatedTarget as Node | null)) setOpen(false);
        }}
        onKeyDown={onKey}
        placeholder={props.placeholder}
        aria-label={props.label}
        role="combobox"
        aria-expanded={shown}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={shown && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
      />
      {shown && (
        <div id={listId} role="listbox" className="suggestions">
          {hits.map((hit, index) => (
            <div key={hit.id} id={`${listId}-${index}`} role="option" tabIndex={-1} aria-selected={index === active}>
              <a
                href={target(hit)}
                onClick={(event) => {
                  event.preventDefault();
                  go(hit);
                }}
                onMouseEnter={() => setActive(index)}
              >
                <span>{hit.name}</span>
                <small>
                  {hit.id}
                  {hit.isin ? ` · ${hit.isin}` : ""}
                  {hit.watched ? " · Watchlist" : ""}
                </small>
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Suche in der Kopfleiste; ohne Auswahl filtert sie den Datenvorrat. */
export function StockSearch() {
  return (
    <form className="stock-search" action="/vorrat">
      <SuggestField placeholder="Aktie suchen" label="Aktie suchen: Name, Symbol oder ISIN" clearOnPick />
    </form>
  );
}
