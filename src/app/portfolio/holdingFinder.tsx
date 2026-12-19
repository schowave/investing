"use client";

// „Bestand pflegen“: Titel finden, statt durch die aufklappbare Watchlist zu scrollen. Beim Tippen erscheinen passende Titel;
// die Auswahl klappt die Liste auf, springt zum Feld der Stückzahl und setzt den Cursor hinein. Das Feld selbst schickt nichts ab.

import { type KeyboardEvent, useId, useRef, useState } from "react";

const SUGGESTIONS = 8;

/** Titel, deren Name oder Symbol den Begriff enthält; Groß- und Kleinschreibung zählt nicht. */
export function matchHoldings<T extends { id: string; name: string }>(options: readonly T[], term: string, limit = SUGGESTIONS): T[] {
  const needle = term.trim().toLocaleLowerCase("de");
  if (needle.length < 2) return [];
  return options
    .filter((o) => o.name.toLocaleLowerCase("de").includes(needle) || o.id.toLocaleLowerCase("de").includes(needle))
    .slice(0, limit);
}

export function HoldingFinder({ options }: { options: { id: string; name: string }[] }) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const hits = matchHoldings(options, query);

  const pick = (id: string) => {
    const field = document.getElementById(`shares:${id}`);
    if (!(field instanceof HTMLInputElement)) return;
    const details = field.closest("details");
    if (details) details.open = true;
    field.scrollIntoView({ block: "center" });
    field.focus();
    setOpen(false);
    setQuery("");
  };
  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((index) => (hits.length === 0 ? -1 : (index + step + hits.length) % hits.length));
    } else if (event.key === "Enter") {
      // Enter speichert hier nicht den Bestand, sondern nimmt den markierten oder einzigen Treffer.
      event.preventDefault();
      const hit = hits[active] ?? (hits.length === 1 ? hits[0] : undefined);
      if (hit) pick(hit.id);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  };
  const shown = open && hits.length > 0;

  return (
    <div ref={box} className="suggest-field holding-finder">
      <input
        id={`${listId}-feld`}
        type="search"
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(-1);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        // Zu bleibt die Liste, solange der Fokus in ihr bleibt (Pfeiltasten, Klick auf einen Vorschlag).
        onBlur={(event) => {
          if (!box.current?.contains(event.relatedTarget as Node | null)) setOpen(false);
        }}
        onKeyDown={onKey}
        placeholder="Titel suchen, um die Stückzahl einzutragen"
        aria-label="Titel im Bestand suchen"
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
                href={`#shares:${hit.id}`}
                onClick={(event) => {
                  event.preventDefault();
                  pick(hit.id);
                }}
                onMouseEnter={() => setActive(index)}
              >
                <span>{hit.name}</span>
                <small>{hit.id}</small>
              </a>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
