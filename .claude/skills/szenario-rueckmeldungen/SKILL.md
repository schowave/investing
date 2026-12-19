---

name: szenario-rueckmeldungen
description: Rückmeldungen zu den Szenarien der Strategien einarbeiten und beantworten, die Leser auf der Seite „Szenarien“ (/strategie/szenarien) abgegeben haben. Use when offene Rückmeldungen abgearbeitet werden sollen („Rückmeldungen einarbeiten“, „Feedback zu den Szenarien“, „was sagt der Kollege zur Strategie“).
---

# Rückmeldungen zu Szenarien einarbeiten

Ein Leser (oft der Kollege, der die Strategie fachlich verantwortet) urteilt auf der Seite „Szenarien“ je Szenario
„passt“ oder „passt nicht“ oder meldet ein fehlendes Szenario. Jede Rückmeldung bekommt eine **Antwort**, die er auf derselben
Seite liest. Maßgeblich ist die Datenbank im LXC (AGENTS.md, Betrieb); `scripts/feedback.ts` liest und beantwortet.

## Schritte

1. **Holen.** `mise run lxc:exec node scripts/feedback.ts` listet die offenen Rückmeldungen mit dem Szenario, wie es heute in
   der Datei steht. Fertig, wenn die Liste vorliegt; ist sie leer, endet der Skill hier.
2. **Einordnen**, jede Rückmeldung in genau eine Art:
   - **Zustimmung** („passt“ ohne Frage): nichts zu ändern.
   - **Beispiel**: Das Szenario ist unklar, falsch formuliert oder fehlt, die Regel im Strategie-Dokument gibt die Antwort aber
     schon her. Das Ergebnis der Strategie ändert sich nicht.
   - **Regel**: Der Leser erwartet ein anderes Ergebnis, als die Regel liefert, oder einen Fall, den keine Regel abdeckt. Das
     Zielportfolio würde sich ändern.
   - **Rückfrage**: Die Rückmeldung lässt offen, was gemeint ist.

   Fertig, wenn jede offene Rückmeldung eine Art hat; im Zweifel zwischen Beispiel und Regel gilt Regel.
3. **Einarbeiten** je Art:
   - **Beispiel:** `.feature` in `docs/strategien/<id>/szenarien/` anpassen oder ergänzen, fehlende Schritte in
     `src/strategies/<id>/szenarien.test.ts`, mit realen Zahlen, die die Funktionen der Anwendung nachrechnen. Commit mit
     `Strategie: ohne Wirkung`.
   - **Regel:** der Kreislauf aus AGENTS.md: Vermutung unter „Offene Fragen“ des Strategie-Dokuments, Rückblick gegen `main`,
     Ergebnis ins Änderungsprotokoll. Das gewünschte Ergebnis wird ein Szenario, das vor der Änderung _rot_ ist. Annehmen oder
     verwerfen entscheidet der Nutzer nach den Kennzahlen; bis dahin bleibt die Rückmeldung offen.
   - **Zustimmung** und **Rückfrage:** keine Änderung im Repo.

   Fertig, wenn `mise run check` grün ist und jede Änderung committet ist (Commit-Regeln aus AGENTS.md; ein Push auf `main` nur
   auf Ansage des Nutzers).
4. **Antworten.** Vorher `mise run lxc:snapshot vor-rueckmeldungen`, dann je Rückmeldung eine Zeile im Stapel:

   ```sh
   mise run lxc:exec sh -s <<'SH'
   node scripts/feedback.ts antwort 3 uebernommen "Szenario „Genau 15 % gilt noch“ um 12 % ergänzt (Commit abc1234)."
   node scripts/feedback.ts antwort 4 beantwortet "Danke. Meinst du die Rendite vor oder nach Quellensteuer?"
   SH
   ```

   Status: **uebernommen** (Beispiel oder angenommene Regel, mit Commit; sichtbar nach dem Deployment), **abgelehnt** (verworfene
   Regel, mit den Kennzahlen aus dem Änderungsprotokoll als Begründung), **beantwortet** (Zustimmung, Rückfrage). Die Antwort
   ist an den Leser gerichtet, in seiner Sprache, ohne Pfade. Fertig, wenn `node scripts/feedback.ts` im LXC nur noch die
   Rückmeldungen zeigt, die auf eine Entscheidung des Nutzers warten.
5. **Bericht** an den Nutzer: je Rückmeldung Art, was geändert wurde, und die Regeln, die auf seine Entscheidung warten, mit
   Kennzahlen.
