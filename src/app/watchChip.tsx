// Chip vor dem Namen im Datenvorrat: steht der Titel schon auf der Watchlist, oder gehört er nach vorläufiger Rechnung darauf.

export function WatchChip({ watched, suggested, hint }: { watched: boolean; suggested?: boolean; hint?: string }) {
  if (watched) return <span className="watch-chip">Watchlist</span>;
  if (suggested)
    return (
      <span className="watch-chip suggest" title={hint}>
        Aufnehmen?
      </span>
    );
  return null;
}
