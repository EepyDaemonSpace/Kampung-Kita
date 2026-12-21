/** Selling a lot of one good lowers what it pays for a while (GDD §13.8). Pure. */
import { ECONOMY } from '@/data/balance/economy';
import { hasProject } from '@/domain/projects/projects';
import type { GameState } from '@/domain/world/starterWorld';

const P = ECONOMY.prices;
const DAY = 86_400_000;

export interface PriceDrop {
  /** Part of the price lost, as it stood at `at`. */
  drop: number;
  at: number;
}

export const pricesMatter = (state: GameState): boolean => state.level >= ECONOMY.introducedAtLevel.prices;

/** How much of a good's price is lost at `now`; the Great Market makes it recover twice as fast. */
export function dropOf(state: GameState, good: string, now: number): number {
  const entry = state.prices[good];
  if (!entry) return 0;
  const rate = P.recoveryPerDay * (hasProject(state, 'pasar_besar') ? ECONOMY.projects.pasar_besar.recoverySpeed : 1);
  return Math.max(0, entry.drop - (rate * Math.max(0, now - entry.at)) / DAY);
}

/**
 * The share of the price a sale of `quantity` pays: each unit sells a little cheaper than the one
 * before, so a whole pile at once earns no more than the same goods sold in small lots.
 */
export function priceFactor(state: GameState, good: string, quantity = 1): number {
  if (!pricesMatter(state) || quantity <= 0) return 1;
  const start = dropOf(state, good, state.lastSimAt);
  let lost = 0;
  for (let i = 0; i < quantity; i++) lost += Math.min(P.maxDrop, start + P.perUnitSold * i);
  return 1 - lost / quantity;
}

export function recordSale(state: GameState, good: string, quantity: number): GameState {
  if (!pricesMatter(state)) return state;
  const drop = Math.min(P.maxDrop, dropOf(state, good, state.lastSimAt) + P.perUnitSold * quantity);
  return { ...state, prices: { ...state.prices, [good]: { drop, at: state.lastSimAt } } };
}
