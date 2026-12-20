import { PageSkeleton } from "./skeleton.tsx";

/** Platzhalter für alle Seiten ohne eigenen: Titel, Befund und eine Tabelle (Rangliste, Datenvorrat, Portfolios, Abgleich). */
export default function Loading() {
  return <PageSkeleton shape="table" />;
}
