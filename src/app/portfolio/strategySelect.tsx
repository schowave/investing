// Auswahl von Strategie und Profil in einem Feld; gesendet wird „strategie:profil“ (siehe `strategyChoice` in actions.ts).

import { allChoices, choiceKey, choiceLabel, STRATEGIES } from "../../strategies/index.ts";

export function StrategySelect({ value }: { value: string }) {
  return (
    <select name="strategie" aria-label="Strategie und Profil" defaultValue={value}>
      {STRATEGIES.map((strategy) => (
        <optgroup key={strategy.id} label={strategy.name}>
          {allChoices()
            .filter((choice) => choice.strategy.id === strategy.id)
            .map((choice) => (
              <option key={choiceKey(choice)} value={choiceKey(choice)}>
                {choiceLabel(choice)}
              </option>
            ))}
        </optgroup>
      ))}
    </select>
  );
}
