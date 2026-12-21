"use client";

import { useEffect, useRef } from "react";

/**
 * Kästchen im Tabellenkopf, das alle Kästchen mit demselben Namen im Formular an- oder abwählt. Es folgt auch der Auswahl
 * einzelner Zeilen: angehakt, wenn alle gewählt sind, „teilweise“, wenn nur manche. Mit `form` gehören Kästchen und Kopf zu
 * einem Formular außerhalb der Tabelle (Attribut `form`), etwa wenn die Zeilen eigene Formulare haben.
 */
export function SelectAll({ name, label, form: formId }: { name: string; label: string; form?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const own = ref.current;
    const form = own?.form;
    if (!own || !form) return;
    const sync = () => {
      const all = boxes(form, name);
      const chosen = all.filter((box) => box.checked).length;
      own.checked = chosen > 0 && chosen === all.length;
      own.indeterminate = chosen > 0 && chosen < all.length;
    };
    // Kästchen mit Attribut `form` stehen nicht im Formular; ihre Änderung kommt nur am Dokument an.
    document.addEventListener("change", sync);
    sync();
    return () => document.removeEventListener("change", sync);
  }, [name]);
  return (
    // Die Fläche um das Kästchen gehört dazu: am Telefon 44 px hoch (globals.css, .hit).
    <label className="hit">
      <input
        ref={ref}
        type="checkbox"
        form={formId}
        aria-label={label}
        onChange={(event) => {
          const { form, checked } = event.currentTarget;
          if (form) for (const box of boxes(form, name)) box.checked = checked;
        }}
      />
    </label>
  );
}

/** Kästchen eines Formulars mit diesem Namen, auch solche, die über das Attribut `form` dazugehören. */
function boxes(form: HTMLFormElement, name: string): HTMLInputElement[] {
  return [...form.elements].filter(
    (element): element is HTMLInputElement => element instanceof HTMLInputElement && element.type === "checkbox" && element.name === name,
  );
}
