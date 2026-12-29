"use client";

import { useEffect, useState } from "react";

/** Kopiert einen Wert (ISIN, Stückzahl) in die Zwischenablage und zeigt kurz „kopiert“. */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <button
      type="button"
      className="quiet small"
      aria-label={`${label} kopieren`}
      onClick={() =>
        // Ohne HTTPS oder Erlaubnis gibt es keine Zwischenablage; der Wert steht daneben und lässt sich markieren.
        navigator.clipboard?.writeText(value).then(
          () => setCopied(true),
          () => {},
        )
      }
    >
      <span aria-live="polite">{copied ? "kopiert" : "kopieren"}</span>
    </button>
  );
}
