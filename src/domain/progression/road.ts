/** What each coming level opens (GDD v4 §7). Pure. */
import { ECONOMY, unlocksAt } from '@/data/balance/economy';

export interface RoadStop {
  level: number;
  unlocks: string[];
}

export const roadAhead = (level: number): RoadStop[] =>
  Array.from({ length: Math.max(0, ECONOMY.maxLevel - level) }, (_, i) => level + 1 + i)
    .map((l) => ({ level: l, unlocks: unlocksAt(l) }))
    .filter((stop) => stop.unlocks.length > 0);
