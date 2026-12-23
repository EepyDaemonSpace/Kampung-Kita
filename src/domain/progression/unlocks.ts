/** The systems the player has reached and not yet read about (GDD §13.1). Pure. */
import { ECONOMY } from '@/data/balance/economy';

export type SystemId = keyof typeof ECONOMY.introducedAtLevel | 'arrange';

/** Compost waits for an animal: without one the card would be about nothing. */
export function unlockCards(level: number, seen: readonly string[], hasAnimal: boolean): SystemId[] {
  // build mode's level is its own tuning knob
  return (Object.entries({ ...ECONOMY.introducedAtLevel, arrange: ECONOMY.buildMode.level }) as Array<[SystemId, number]>)
    .filter(([id, at]) => at <= level && !seen.includes(id) && (id !== 'compost' || hasAnimal))
    .sort((a, b) => a[1] - b[1])
    .map(([id]) => id);
}
