// Was die Rückflussrendite der gemeinsamen Watchlist hinzufügt (`watchlistView.tsx`): Bandbreite, Kurs mit KGV, Rückfluss,
// Wachstum, Risiko mit Klasse, Limit, Stand der Bewertung mit „prüfen“, Einstufen per KI mit Spinner und Kostenschätzung.

import Link from "next/link";
import { runQuota } from "../data/runQuota.ts";
import { JUDGE_MAX, judgeEstimates, judgeStates, withoutProposals } from "../jobs/judge.ts";
import { EXCLUSION_SCORE, positionLimit } from "../portfolio/target.ts";
import { PROFILE_FOCUSED } from "../strategies/rueckflussrendite/calc/index.ts";
import { valuationCache } from "../strategies/rueckflussrendite/index.ts";
import { LEVELS_VERSION } from "../strategies/rueckflussrendite/judgement/factors.ts";
import { needsReview } from "../strategies/rueckflussrendite/valuation/review.ts";
import { priceToEarnings } from "../strategies/rueckflussrendite/valuation/valuation.ts";
import { AutoRefresh } from "./autoRefresh.tsx";
import { amount, isoDate, percent } from "./format.ts";
import { JudgeControls } from "./judgeControls.tsx";
import { JudgeMark } from "./judgeMark.tsx";
import { stockPath } from "./origin.ts";
import { RangeLegend, ReturnRange, scaleFor } from "./parts.tsx";
import { database, today, watchlistRanking } from "./server.ts";
import { session } from "./session.ts";
import type { WatchlistExtension } from "./watchlistView.tsx";

export async function rueckflussWatchlist(): Promise<WatchlistExtension> {
  const db = database();
  const { admin, user } = await session();
  const ranking = await watchlistRanking();
  const { hurdle, rows } = ranking;
  const byId = new Map(rows.map((row) => [row.stock.id, row]));
  const ids = rows.map((row) => row.stock.id);
  // Einstufen mehrerer Titel (Szenario R6): offene ohne Vorschlag zählen, „Vorschlag liegt vor“ je Zeile.
  const openIds = withoutProposals(
    db,
    ranking.incomplete.map((row) => row.stock.id),
  ).slice(0, JUDGE_MAX);
  const estimate = judgeEstimates(db, openIds, today());
  const judged = db.judgedIds(ids, LEVELS_VERSION);
  const judging = judgeStates(db, ids);
  const scaleMax = scaleFor(
    rows.filter((r) => !r.doubtful).map((r) => r.valuation.returns?.optimistic ?? null),
    hurdle,
  );

  return {
    cache: valuationCache(rows),
    openCount: ranking.open,
    todo({ stock }) {
      const row = byId.get(stock.id);
      if (!row) return null;
      const v = row.valuation;
      if (v.riskFloor >= EXCLUSION_SCORE) return null;
      if (!v.complete) return "Bewertung offen";
      return needsReview(row.review) ? "Bewertung prüfen" : null;
    },
    legend: <RangeLegend />,
    controls: (
      <>
        <JudgeControls returnTo="/" open={openIds.length} estimate={estimate} quota={admin ? null : runQuota(db, user.id)} />
        {/* Solange ein Lauf Titel dieser Seite einstuft, lädt sie sich neu: Spinner weg, Funkeln da. */}
        <AutoRefresh active={[...judging.values()].includes("läuft")} seconds={5} />
      </>
    ),
    nameMark: ({ stock }) => <JudgeMark state={judging.get(stock.id)} />,
    metricNote({ stock }) {
      const gap = byId.get(stock.id)?.valuation.inflationGap ?? 0;
      return Math.abs(gap) >= 0.005 ? (
        <small>
          <span className="wide-only">nach {percent(gap)} Währungsabzug</span>
          <span className="narrow-only">
            Währung {gap > 0 ? "−" : "+"}
            {percent(Math.abs(gap))}
          </span>
        </small>
      ) : null;
    },
    openSub: `Urteil zu Branche, Management und weiteren Faktoren fehlt${ranking.toReview.length > 0 ? `; ${ranking.toReview.length} ältere zu prüfen` : ""}`,
    columns: {
      count: 7,
      head: (
        <>
          <th className="wide-only">Bandbreite, 0 bis {percent(scaleMax, 0)}</th>
          <th className="num wide-only">Kurs</th>
          <th className="num roomy-only">Rückfluss</th>
          <th className="num roomy-only">Wachstum</th>
          <th className="num">Risiko</th>
          <th className="num wide-only">Limit</th>
          <th>Stand</th>
        </>
      ),
      cells({ stock }) {
        const row = byId.get(stock.id);
        if (!row) return <td colSpan={7} />;
        const { valuation: v, review } = row;
        const excluded = v.riskFloor >= EXCLUSION_SCORE;
        const form = stockPath(stock.id, "/", { ansicht: "bewertung" }, "#urteil");
        const kgv = priceToEarnings(v.price, row.proposals.details.earningsLevel);
        return (
          <>
            <td className="wide-only">
              {row.doubtful ? (
                <span className="meta">nicht belastbar</span>
              ) : (
                <ReturnRange
                  cautious={v.returns?.cautious ?? null}
                  base={v.returns?.base ?? null}
                  optimistic={v.returns?.optimistic ?? null}
                  hurdle={hurdle}
                  scaleMax={scaleMax}
                />
              )}
            </td>
            <td className="num wide-only">
              {amount(v.price)}
              <small>
                {stock.reportingCurrency}
                {kgv !== null && ` · KGV ${amount(kgv, 1)}`}
              </small>
            </td>
            <td className="num roomy-only">{amount(v.inputs.payoutLevel)}</td>
            <td className="num roomy-only">{percent(v.inputs.growth)}</td>
            <td className="num">
              {percent(v.riskScore, 0)}
              <small>{v.riskClass}</small>
            </td>
            <td className="num wide-only">{excluded ? "–" : percent(positionLimit(PROFILE_FOCUSED.baseLimit, v.riskScore))}</td>
            <td>
              {excluded ? (
                <span className="tag bad">ausgeschlossen</span>
              ) : v.complete ? (
                row.clears && !row.doubtful ? (
                  <span className="tag ok">Kandidat</span>
                ) : (
                  <span className="tag">unter der Anleiherendite</span>
                )
              ) : (
                <Link className="tag warn" href={form}>
                  {v.missing.length > 0 ? `${v.missing.length} offen, bewerten` : "Kurs fehlt"}
                </Link>
              )}
              {!v.complete && judged.has(stock.id) && <small>Vorschlag liegt vor</small>}
              {v.complete && needsReview(review) && (
                <Link className="tag warn" href={form} title={review.overdue ? "Bewertung älter als ein Jahr" : review.changes.join("; ")}>
                  prüfen
                </Link>
              )}
              {v.complete && review.assessedOn && (
                <small className="nowrap">
                  <span className="wide-only">bewertet am </span>
                  {isoDate(review.assessedOn)}
                </small>
              )}
            </td>
          </>
        );
      },
    },
    footnote: (
      <>
        Limit: höchstes Gewicht im fokussierten Profil. Solange Eingaben offen sind, ist die Rendite vorläufig und der Risikowert eine
        Untergrenze; bei Finanzwerten enthält er für offene Faktoren 2, 8, 9 einen Ersatzabzug.
      </>
    ),
  };
}
