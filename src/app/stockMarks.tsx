/**
 * Kleine Merker hinter dem Namen eines Titels: steht er auf der Watchlist, liegt er im Bestand eines Portfolios. Der Datenvorrat
 * zeigt beide, die Watchlist nur „im Bestand“ (dort steht jeder Titel auf der Watchlist).
 */
export function StockMarks({ watched, held }: { watched?: boolean; held: boolean }) {
  if (!watched && !held) return null;
  return (
    <span className="marks">
      {watched && <span className="mark">Watchlist</span>}
      {held && <span className="mark mark-held">im Bestand</span>}
    </span>
  );
}
