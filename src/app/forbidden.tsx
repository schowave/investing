import Link from "next/link";

/** „Kein Zugang“ (403): ohne gültige Anmeldung, beim Ansehen für Änderungen und für Nutzer bei Aufgaben des Verwalters. */
export default function Forbidden() {
  return (
    <div className="title-row">
      <div>
        <h1>Kein Zugang</h1>
        <p className="finding">
          Das darf nur der Verwalter, oder du siehst gerade einen anderen Nutzer an und kannst deshalb nichts ändern.{" "}
          <Link href="/">Zur Watchlist</Link>
        </p>
      </div>
    </div>
  );
}
