import { isoDate } from "../format.ts";
import { database } from "../server.ts";
import { session } from "../session.ts";
import { NEWS, newsSeenSetting, visibleNews } from "./entries.ts";

export const dynamic = "force-dynamic";

/** Was ist neu: Neuerungen der Anwendung, die neueste zuerst; der Besuch gilt als gesehen (Punkt am Menü oben rechts). */
export default async function News() {
  const { viewer, admin, viewing } = await session();
  const entries = visibleNews(admin);
  const db = database();
  const seen = db.setting(newsSeenSetting(viewer.id));
  // Beim Ansehen eines anderen Nutzers ändert der Verwalter nichts, auch nicht, was er gesehen hat.
  const latest = NEWS[0]?.date;
  if (!viewing && latest && seen !== latest) db.setSetting(newsSeenSetting(viewer.id), latest);
  const days = [...new Set(entries.map((entry) => entry.date))];
  return (
    <>
      <div className="title-row">
        <div>
          <h1>Was ist neu</h1>
          <p className="finding">Neuerungen der Anwendung, die neueste zuerst.</p>
        </div>
      </div>
      {days.map((day) => (
        <section className="card" key={day}>
          <div className="card-head">
            <h2>{isoDate(day)}</h2>
          </div>
          <div className="card-body stack">
            {entries
              .filter((entry) => entry.date === day)
              .map((entry) => (
                <div key={entry.title} className={seen !== null && entry.date > seen ? "news-entry news-unread" : "news-entry"}>
                  <h3>
                    {entry.title}
                    {seen !== null && entry.date > seen && <span className="tag ok">neu</span>}
                    {entry.admin && <span className="tag">nur Verwalter</span>}
                  </h3>
                  <p>{entry.text}</p>
                </div>
              ))}
          </div>
        </section>
      ))}
    </>
  );
}
