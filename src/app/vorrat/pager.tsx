// Blättern in den Listen des Datenvorrats.

import Link from "next/link";
import { germanNumber } from "../../numbers.ts";

const number = (value: number) => germanNumber(value, 3, 0);

/** Blättern unter einer Liste; nichts, wenn alles auf eine Seite passt. */
export function Pager(props: { page: number; pages: number; count: number; total: number; perPage: number; href(page: number): string }) {
  const { page, pages, count, total, perPage, href } = props;
  if (pages <= 1) return null;
  const first = (page - 1) * perPage + 1;
  return (
    <nav className="pager" aria-label="Seiten">
      <span className="meta">
        Treffer {number(first)}–{number(first + count - 1)} von {number(total)}
      </span>
      {page > 1 ? <Link href={href(page - 1)}>← Vorherige</Link> : <span />}
      {page < pages ? <Link href={href(page + 1)}>Weitere →</Link> : <span />}
    </nav>
  );
}

/** Seite `raw` (aus der Adresse) zwischen 1 und der letzten Seite für `total` Treffer. */
export function pageOf(raw: string | undefined, total: number, perPage: number): { page: number; pages: number } {
  const pages = Math.max(1, Math.ceil(total / perPage));
  const wanted = Number(raw);
  return { page: Number.isInteger(wanted) ? Math.min(Math.max(wanted, 1), pages) : 1, pages };
}
