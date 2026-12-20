"use client";

import { useEffect, useState } from "react";
import { useFormStatus } from "react-dom";

/**
 * Absendeknopf, der während der Server-Aktion gesperrt ist und anzeigt, dass gearbeitet wird. Teilen sich mehrere Knöpfe ein
 * Formular (Ausmisten und Einstufen auf der Watchlist), zeigt nur der gedrückte „wird …“; gesperrt sind alle.
 */
export function PendingButton(props: { label: string; pendingLabel: string; className?: string }) {
  const { pending } = useFormStatus();
  const [pressed, setPressed] = useState(false);
  useEffect(() => {
    if (!pending) setPressed(false);
  }, [pending]);
  const busy = pending && pressed;
  return (
    <button type="submit" className={props.className} disabled={pending} aria-busy={busy} onClick={() => setPressed(true)}>
      {busy ? props.pendingLabel : props.label}
    </button>
  );
}
