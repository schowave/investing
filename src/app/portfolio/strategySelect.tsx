// Auswahl von Strategie und Profil in einem Feld; gesendet wird „strategie:profil“ (siehe `strategyChoice` in actions.ts).

import { STRATEGIES } from "../../strategies/index.ts";

export function StrategySelect({ value }: { value: string }) {
  return (
    <select name="strategie" aria-label="Strategie und Profil" defaultValue={value}>
      {STRATEGIES.map((strategy) => (
        <optgroup key={strategy.id} label={strategy.name}>
          {strategy.profiles.map((profile) => (
            <option key={profile.key} value={`${strategy.id}:${profile.key}`}>
              {strategy.name} · {profile.label}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
