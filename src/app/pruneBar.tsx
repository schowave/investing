"use client";

import { useEffect, useRef, useState } from "react";
import { PendingButton } from "./pendingButton.tsx";

interface Group {
  key: string;
  label: string;
  hint: string;
  count: number;
}

/**
 * Leiste über der Watchlist zum Ausmisten (Szenario R7): wählt eine Gruppe auf einmal aus (Kästchen mit `data-gruppe`),
 * zeigt, wie viele gewählt sind und wie viele davon im Bestand liegen (`data-bestand`), und nimmt sie aus der Watchlist.
 * Klebt oben, sobald etwas gewählt ist, damit der Knopf auch nach langem Scrollen erreichbar bleibt.
 */
export function PruneBar({ name, groups }: { name: string; groups: Group[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState({ count: 0, held: 0, groups: new Set<string>() });

  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const sync = () => {
      const all = boxes(form, name);
      const checked = all.filter((box) => box.checked);
      const full = new Set<string>();
      for (const group of groups) {
        const members = all.filter((box) => box.dataset.gruppe === group.key);
        if (members.length > 0 && members.every((box) => box.checked)) full.add(group.key);
      }
      setChosen({ count: checked.length, held: checked.filter((box) => box.dataset.bestand === "1").length, groups: full });
    };
    document.addEventListener("change", sync);
    sync();
    return () => document.removeEventListener("change", sync);
  }, [name, groups]);

  const toggle = (key: string, on: boolean) => {
    const form = ref.current?.closest("form");
    if (!form) return;
    for (const box of boxes(form, name)) if (box.dataset.gruppe === key) box.checked = on;
    // Kopfkästchen und Zähler hören auf `change` am Dokument; das Setzen von `checked` löst es nicht aus.
    document.dispatchEvent(new Event("change"));
  };
  const clear = () => {
    const form = ref.current?.closest("form");
    if (!form) return;
    for (const box of boxes(form, name)) box.checked = false;
    document.dispatchEvent(new Event("change"));
  };

  const offered = groups.filter((group) => group.count > 0);
  return (
    <div ref={ref} className={`prune-bar${chosen.count > 0 ? " active" : ""}`}>
      {offered.length > 0 && (
        <fieldset className="prune-groups">
          <legend>Ausmisten</legend>
          {offered.map((group) => {
            const on = chosen.groups.has(group.key);
            return (
              <button
                key={group.key}
                type="button"
                className="chip"
                aria-pressed={on}
                title={group.hint}
                onClick={() => toggle(group.key, !on)}
              >
                {group.label} <span className="chip-count">{group.count}</span>
              </button>
            );
          })}
        </fieldset>
      )}
      {chosen.count > 0 && (
        <div className="prune-actions" role="status">
          <span>
            <strong>{chosen.count}</strong> ausgewählt
            {chosen.held > 0 && <span className="meta">, {chosen.held} davon im Bestand; dort bleiben sie Kandidat</span>}
          </span>
          <PendingButton label="Aus der Watchlist nehmen" pendingLabel="Wird entfernt …" />
          <button type="button" className="quiet prune-clear" onClick={clear} aria-label="Auswahl aufheben" title="Auswahl aufheben">
            ×
          </button>
        </div>
      )}
    </div>
  );
}

function boxes(form: HTMLFormElement, name: string): HTMLInputElement[] {
  return [...form.elements].filter(
    (element): element is HTMLInputElement => element instanceof HTMLInputElement && element.type === "checkbox" && element.name === name,
  );
}
