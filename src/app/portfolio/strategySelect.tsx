// Auswahl von Strategie und Profil in einem Feld; gesendet wird „strategie:profil“ (siehe `strategyChoice` in actions.ts).

import { allChoices, choiceKey, choiceLabel, STRATEGIES } from "../../strategies/index.ts";

/** Mit `label` steht die Beschriftung sichtbar über dem Feld (Formular „Neues Portfolio“), sonst nur für Vorleser. */
export function StrategySelect({ value, label = false }: { value: string; label?: boolean }) {
  const options = STRATEGIES.map((strategy) => (
    <optgroup key={strategy.id} label={strategy.name}>
      {allChoices()
        .filter((choice) => choice.strategy.id === strategy.id)
        .map((choice) => (
          <option key={choiceKey(choice)} value={choiceKey(choice)}>
            {choiceLabel(choice)}
          </option>
        ))}
    </optgroup>
  ));
  return label ? (
    <label className="field-label">
      <span className="meta">Strategie und Profil</span>
      <select name="strategie" defaultValue={value}>
        {options}
      </select>
    </label>
  ) : (
    <select name="strategie" aria-label="Strategie und Profil" defaultValue={value}>
      {options}
    </select>
  );
}
