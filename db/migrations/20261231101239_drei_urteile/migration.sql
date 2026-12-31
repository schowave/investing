-- Strategie Rückflussrendite 1.4: aus sechs Urteilen werden drei. „Prognosen“, „Abhängigkeiten“ und „Situation“ gehen in
-- risk.forecast auf (Summe, höchstens 60 %), „Wettbewerbsvorteile“ entfällt, „Management“ kennt keinen Bonus mehr.
-- Zuerst wandert jeder betroffene Wert, der noch keine Zeile im Verlauf hat, mit seinem Tag dorthin: Nichts geht verloren.
INSERT INTO manual_input_history (stock_id, key, value, note, set_at)
SELECT m.stock_id, m.key, m.value, m.note, m.updated_at FROM manual_inputs m
WHERE m.key IN ('risk.forecast','risk.dependencies','risk.situation','risk.moat','risk.management')
AND NOT EXISTS (SELECT 1 FROM manual_input_history h WHERE h.stock_id = m.stock_id AND h.key = m.key);
--> statement-breakpoint
-- Eigene Werte der Nutzer, solange die gemeinsamen noch die alten sind: Wer einen der drei übersteuert, bekommt die Summe aus
-- seinen Werten und den gemeinsamen, wo er keinen hat. Fehlt einer ganz, bleibt der neue Faktor offen.
INSERT INTO input_overrides (user_id, stock_id, key, value, note, updated_at)
SELECT u.user_id, u.stock_id, 'risk.zusammen', min(0.6, sum(coalesce(o.value, m.value))),
  coalesce(max(CASE WHEN o.key = 'risk.forecast' THEN o.note END), max(o.note), ''), max(o.updated_at)
FROM (SELECT DISTINCT user_id, stock_id FROM input_overrides WHERE key IN ('risk.forecast','risk.dependencies','risk.situation')) u
JOIN (SELECT 'risk.forecast' AS key UNION ALL SELECT 'risk.dependencies' UNION ALL SELECT 'risk.situation') k
LEFT JOIN input_overrides o ON o.user_id = u.user_id AND o.stock_id = u.stock_id AND o.key = k.key
LEFT JOIN manual_inputs m ON m.stock_id = u.stock_id AND m.key = k.key
GROUP BY u.user_id, u.stock_id HAVING count(coalesce(o.value, m.value)) = 3;
--> statement-breakpoint
DELETE FROM input_overrides WHERE key IN ('risk.forecast','risk.dependencies','risk.situation','risk.moat');
--> statement-breakpoint
UPDATE input_overrides SET key = 'risk.forecast' WHERE key = 'risk.zusammen';
--> statement-breakpoint
UPDATE input_overrides SET value = 0 WHERE key = 'risk.management' AND value < 0;
--> statement-breakpoint
-- Gemeinsame Werte: Notiz und Tag bleiben die des Urteils über die Prognosen, damit Herkunft und Alter der Bewertung stimmen.
UPDATE manual_inputs SET value = (SELECT min(0.6, sum(x.value)) FROM manual_inputs x WHERE x.stock_id = manual_inputs.stock_id AND x.key IN ('risk.forecast','risk.dependencies','risk.situation'))
WHERE key = 'risk.forecast'
AND (SELECT count(*) FROM manual_inputs x WHERE x.stock_id = manual_inputs.stock_id AND x.key IN ('risk.forecast','risk.dependencies','risk.situation')) = 3;
--> statement-breakpoint
DELETE FROM manual_inputs WHERE key = 'risk.forecast'
AND (SELECT count(*) FROM manual_inputs x WHERE x.stock_id = manual_inputs.stock_id AND x.key IN ('risk.forecast','risk.dependencies','risk.situation')) < 3;
--> statement-breakpoint
DELETE FROM manual_inputs WHERE key IN ('risk.dependencies','risk.situation','risk.moat');
--> statement-breakpoint
UPDATE manual_inputs SET value = 0 WHERE key = 'risk.management' AND value < 0;
--> statement-breakpoint
-- Der neue Stand im Verlauf, wo er sich vom letzten unterscheidet.
INSERT INTO manual_input_history (stock_id, key, value, note, set_at)
SELECT m.stock_id, m.key, m.value, 'Umgerechnet auf drei Urteile (Strategie 1.4)', strftime('%Y-%m-%dT%H:%M:%fZ', 'now') FROM manual_inputs m
WHERE m.key IN ('risk.forecast','risk.management')
AND m.value <> (SELECT h.value FROM manual_input_history h WHERE h.stock_id = m.stock_id AND h.key = m.key ORDER BY h.id DESC LIMIT 1);
