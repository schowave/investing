/**
 * Kleiner Merker hinter dem Namen eines Titels, wenn er im Bestand eines Portfolios liegt. Ob er auf der Watchlist steht, zeigt
 * der Datenvorrat vorne als Chip (`watchChip.tsx`).
 */
export function StockMarks({ held }: { held: boolean }) {
  if (!held) return null;
  return (
    <span className="marks">
      <span className="mark mark-held">im Bestand</span>
    </span>
  );
}
