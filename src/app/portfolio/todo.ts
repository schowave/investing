// „Zu tun“ auf der Portfolio-Seite: die Vorschläge als Arbeitsliste.

interface Row {
  action: "kaufen" | "verkaufen" | "halten" | "bewerten" | "prüfen" | null;
  changeEur: number;
  shares: number;
}

/**
 * Verkäufe zuerst (sie machen das Geld für die Käufe frei), dann Käufe, jeweils der größte Betrag oben; danach gehaltene
 * Titel, die erst bewertet oder geprüft werden müssen, bevor die Strategie über sie entscheidet.
 */
export function todoRows<T extends Row>(rows: readonly T[]): T[] {
  const bySize = (a: T, b: T) => Math.abs(b.changeEur) - Math.abs(a.changeEur);
  return [
    ...rows.filter((r) => r.action === "verkaufen").toSorted(bySize),
    ...rows.filter((r) => r.action === "kaufen").toSorted(bySize),
    ...rows.filter((r) => (r.action === "bewerten" || r.action === "prüfen") && r.shares > 0),
  ];
}
