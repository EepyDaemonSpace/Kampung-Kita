/** Town ranks by residents (design/gdd/town-building.md §3.4). Looks only. */
import { ECONOMY } from '@/data/balance/economy';

export type Rank = keyof typeof ECONOMY.town.ranks;
const ORDER = Object.entries(ECONOMY.town.ranks) as Array<[Rank, number]>;

export const rankOf = (population: number): Rank => ORDER.filter(([, needed]) => population >= needed).at(-1)![0];

export const hasRank = (population: number, rank: Rank): boolean => population >= ECONOMY.town.ranks[rank];

export const nextRank = (population: number): { rank: Rank; residents: number } | null => {
  const found = ORDER.find(([, needed]) => population < needed);
  return found ? { rank: found[0], residents: found[1] } : null;
};
