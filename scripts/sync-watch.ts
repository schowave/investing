// Warnt den Verwalter über ntfy, wenn der nächtliche Abgleich ausgeblieben ist (Spezifikation 6.6). Läuft im LXC als eigener
// Container über investing-watch.timer, damit auch ein stehender Worker auffällt.
// Aufruf: node scripts/sync-watch.ts

import { Database } from "../src/data/db.ts";
import { alarmIfOverdue } from "../src/notify/nightly.ts";

const db = new Database(process.env.INVESTING_DB ?? "data/investing.sqlite");
const sent = await alarmIfOverdue(db, new Date());
db.close();
console.log(sent ? "Abgleich überfällig, Verwalter benachrichtigt" : "Nichts zu melden");
