import Link from "next/link";
import { notFound } from "next/navigation";
import { PROPOSAL_KIND, parseStoredProposal, parseStoredRun, RUN_KIND, runStatus } from "../../../../data/annualReport.ts";
import { compareYears, costEstimate } from "../../../../data/annualReportView.ts";
import { CSV_HEADER } from "../../../../data/fundamentalsCsv.ts";
import { chosenModel, modelLabel } from "../../../../data/models.ts";
import { germanNumber } from "../../../../numbers.ts";
import { amount, isoDate } from "../../../format.ts";
import { discardProposal, proposeFundamentals, saveProposedFundamentals } from "../../../fundamentalsActions.ts";
import { Help } from "../../../help.tsx";
import { LiveUpdate } from "../../../liveUpdate.tsx";
import { stockPath } from "../../../origin.ts";
import { PendingButton } from "../../../pendingButton.tsx";
import { database } from "../../../server.ts";
import { session } from "../../../session.ts";

export const dynamic = "force-dynamic";

/**
 * Abschlüsse aus dem Geschäftsbericht (nur Verwalter, Spezifikation 4): Gemini liest einen Bericht und schlägt Jahreszeilen vor;
 * der Verwalter prüft sie als CSV neben den gespeicherten Jahren und speichert sie mit der Quelle „bericht“.
 */
export default async function AnnualReport(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ fehler?: string; gespeichert?: string }>;
}) {
  const { id } = await props.params;
  const query = await props.searchParams;
  const { admin, viewing } = await session();
  if (!admin || viewing) notFound();
  const db = database();
  const stock = db.stock(decodeURIComponent(id));
  if (!stock) notFound();
  const stored = db.fundamentals(stock.id);
  const proposal = parseStoredProposal(db.rawDocument(stock.id, PROPOSAL_KIND)?.body);
  const comparison = proposal ? compareYears(proposal.csv, stored) : null;
  const cost = proposal ? costEstimate(proposal) : null;
  const run = parseStoredRun(db.rawDocument(stock.id, RUN_KIND)?.body);
  const state = runStatus(run, new Date());
  const startedAt = run
    ? new Date(run.startedAt).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" })
    : "";
  const back = stockPath(stock.id, "/");
  return (
    <>
      <div className="crumbs">
        <Link className="crumb" href={back}>
          ← {stock.name}
        </Link>
      </div>
      <div className="title-row">
        <div>
          <h1>Abschlüsse aus dem Geschäftsbericht</h1>
          <p className="meta">
            {stock.name} · {stock.id} · berichtet in {stock.reportingCurrency} ·{" "}
            {stored.length === 0
              ? "noch keine Abschlüsse"
              : `${stored.length} Jahre gespeichert (${stored[0]!.fiscalYear} bis ${stored.at(-1)!.fiscalYear})`}
          </p>
        </div>
      </div>
      {query.fehler && <div className="notice error">Nicht gelungen: {query.fehler}</div>}
      <LiveUpdate
        active={state?.status === "läuft"}
        running={`Gemini liest „${run?.source ?? ""}“ seit ${startedAt} Uhr (meist zwei bis vier Minuten).`}
        done={
          state?.status === "gescheitert"
            ? `Nicht gelungen: ${state.reason}`
            : proposal
              ? "Der Vorschlag ist da; prüfe die Zeilen unten."
              : null
        }
        failed={state?.status === "gescheitert"}
        seconds={5}
      />
      {state?.status === "gescheitert" && (
        <div className="notice error">
          „{run!.source}“ ({startedAt} Uhr) nicht gelungen: {state.reason}
        </div>
      )}
      {query.gespeichert && (
        <div className="notice ok" role="status">
          {query.gespeichert === "1" ? "Ein Geschäftsjahr" : `${query.gespeichert} Geschäftsjahre`} gespeichert, Bewertung neu gerechnet.
        </div>
      )}

      <section className="card">
        <div className="card-head">
          <div className="title-line">
            <h2>Bericht angeben</h2>
            <Help label="Wie funktioniert der Vorschlag?">
              <p>
                {modelLabel(chosenModel("bericht"))} liest den Bericht und schlägt die Jahreszeilen vor; gespeichert wird erst, was du
                geprüft hast. Ein Aufruf kostet je nach Länge meist wenige Cent und dauert bis zu ein paar Minuten. Du kannst die Seite
                verlassen; der Vorschlag erscheint von selbst.
              </p>
            </Help>
          </div>
        </div>
        <form className="card-body stack" action={proposeFundamentals.bind(null, stock.id)}>
          <label className="row">
            <span>Adresse (Seite oder PDF)</span>
            <input
              name="url"
              type="url"
              inputMode="url"
              placeholder="https://…"
              autoComplete="off"
              style={{ flex: "1 1 20rem", maxWidth: "40rem" }}
            />
          </label>
          <label className="row">
            <span>oder PDF hochladen</span>
            <input name="datei" type="file" accept="application/pdf,.pdf" />
          </label>
          <p className="meta">Höchstens 20 MB. Ein neuer Vorschlag ersetzt den bisherigen.</p>
          <div>
            {state?.status === "läuft" ? (
              <button type="submit" disabled>
                Vorschlag läuft …
              </button>
            ) : (
              <PendingButton label="Vorschlag holen" pendingLabel="Wird gestartet …" />
            )}
          </div>
        </form>
      </section>

      {proposal && comparison && (
        <section className="card">
          <div className="card-head">
            <div className="title-line">
              <h2>Vorschlag prüfen</h2>
              <Help label="Was heißt Abweichung?">
                <p>Abweichung: mehr als 1 % anders als der gespeicherte Wert, oder einer der beiden fehlt.</p>
              </Help>
            </div>
            <span className="meta">
              {isoDate(proposal.createdAt.slice(0, 10))} · {proposal.model} · {germanNumber(proposal.usage.inputTokens, 3, 0)} +{" "}
              {germanNumber(proposal.usage.outputTokens, 3, 0)} Tokens{cost === null ? "" : `, etwa ${amount(cost)} $`}
              {proposal.savedAt ? ` · gespeichert am ${isoDate(proposal.savedAt.slice(0, 10))}` : ""}
            </span>
          </div>
          <div className="card-body stack">
            <p className="meta">Aus: {proposal.source}</p>
            {proposal.remarks && <div className="notice">{proposal.remarks}</div>}
            {comparison.error ? (
              <div className="notice error">Die Zeilen lassen sich nicht lesen: {comparison.error}</div>
            ) : (
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Jahr</th>
                      <th>Fundstelle</th>
                      <th className="num">Abweichungen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparison.years.map((year) => (
                      <tr key={year.fiscalYear}>
                        <td>
                          {year.fiscalYear}
                          {year.isNew && <span className="tag ok">neu</span>}
                        </td>
                        <td className="meta wrap">{proposal.notes[String(year.fiscalYear)] ?? "–"}</td>
                        <td className="num">
                          {year.isNew
                            ? "–"
                            : year.deviations.length === 0
                              ? "keine"
                              : year.deviations.map((d) => (
                                  <span
                                    key={d.column}
                                    className="tag warn"
                                    title={`gespeichert ${d.stored ?? "leer"}, Vorschlag ${d.proposed ?? "leer"}`}
                                  >
                                    {d.column}
                                  </span>
                                ))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="meta">
              Spalten: <code>{CSV_HEADER}</code>
            </p>
            <form className="stack" action={saveProposedFundamentals.bind(null, stock.id)}>
              <label htmlFor="csv" className="section-label">
                Zeilen (CSV, Komma, Dezimalpunkt; leere Zelle = kein Wert)
              </label>
              <textarea
                id="csv"
                name="csv"
                rows={Math.min(20, proposal.csv.split("\n").length + 1)}
                defaultValue={proposal.csv}
                spellCheck={false}
              />
              <div className="row">
                <PendingButton label="Geprüft, speichern" pendingLabel="Wird gespeichert …" />
              </div>
            </form>
            <form action={discardProposal.bind(null, stock.id)}>
              <button type="submit" className="quiet">
                Vorschlag verwerfen
              </button>
            </form>
          </div>
        </section>
      )}
    </>
  );
}
