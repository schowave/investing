/**
 * Platzhalter in der Form der Seite, solange der Server sie rechnet (`loading.tsx`). Die Seiten rechnen bei jedem Aufruf aus der
 * Datenbank; ohne Platzhalter bliebe nach dem Tippen die alte Seite stehen, und am Telefon wirkte der Tipp verloren.
 * Erscheint erst nach einer kurzen Verzögerung (CSS), damit schnelle Wechsel nicht flackern.
 */

function Bar({ width, tall = false }: { width: string; tall?: boolean }) {
  return <span className={`sk-bar${tall ? " tall" : ""}`} style={{ width }} />;
}

function Title({ actions = true }: { actions?: boolean }) {
  return (
    <div className="title-row">
      <div className="sk-lines">
        <Bar width="11rem" tall />
        <Bar width="min(34rem, 90%)" />
        <Bar width="min(22rem, 70%)" />
      </div>
      {actions && (
        <div className="title-actions">
          <span className="sk-block sk-button" />
        </div>
      )}
    </div>
  );
}

function TableCard({ rows }: { rows: number }) {
  return (
    <section className="card sk-card">
      <div className="card-head">
        <Bar width="9rem" />
      </div>
      <div className="sk-rows">
        {Array.from({ length: rows }, (_, i) => (
          // Die Zeilen sind gleich und ändern sich nie; der Index ist der Schlüssel.
          // biome-ignore lint/suspicious/noArrayIndexKey: feste Platzhalterzeilen
          <div className="sk-row" key={i}>
            <Bar width={i % 3 === 0 ? "42%" : i % 3 === 1 ? "34%" : "38%"} />
            <Bar width="12%" />
            <Bar width="10%" />
          </div>
        ))}
      </div>
    </section>
  );
}

export type SkeletonShape = "table" | "stock" | "text";

export function PageSkeleton({ shape = "table" }: { shape?: SkeletonShape }) {
  return (
    <div className="skeleton" role="status" aria-live="polite">
      <span className="sr-only">Seite wird geladen</span>
      {shape === "table" && (
        <>
          <Title />
          <TableCard rows={8} />
        </>
      )}
      {shape === "stock" && (
        <>
          <Title />
          <div className="sk-tabs">
            <Bar width="6rem" />
            <Bar width="6rem" />
            <Bar width="6rem" />
          </div>
          <div className="sk-figures">
            <span className="sk-block" />
            <span className="sk-block" />
            <span className="sk-block" />
          </div>
          <section className="card sk-card">
            <span className="sk-block sk-chart" />
          </section>
        </>
      )}
      {shape === "text" && (
        <>
          <Title actions={false} />
          <section className="card sk-card sk-text">
            {["96%", "88%", "92%", "70%", "94%", "84%", "60%"].map((w) => (
              <Bar key={w} width={w} />
            ))}
          </section>
        </>
      )}
    </div>
  );
}
