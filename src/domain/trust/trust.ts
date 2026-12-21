/** How much each neighbour trusts the player (GDD §13.5). Trust never falls. Pure. */
import { ECONOMY } from '@/data/balance/economy';
import type { GameState } from '@/domain/world/starterWorld';

const T = ECONOMY.trust;

export const trustMatters = (state: GameState): boolean => state.level >= ECONOMY.introducedAtLevel.trust;

export const trustLevel = (points: number): number => Math.min(T.maxLevel, Math.floor(points / T.pointsPerLevel));

export const preferred = (resident: string): string[] => (T.preferences as Record<string, string[]>)[resident] ?? [];

export function addTrust(state: GameState, resident: string, points: number): GameState {
  if (!trustMatters(state)) return state;
  const max = T.maxLevel * T.pointsPerLevel;
  return { ...state, trust: { ...state.trust, [resident]: Math.min(max, (state.trust[resident] ?? 0) + points) } };
}

/** Points for filling a neighbour's order: one more for something they like. */
export const orderTrust = (resident: string, goods: string[]): number =>
  T.perOrder + (goods.some((g) => preferred(resident).includes(g)) ? 1 : 0);

export const orderTrustBonus = (state: GameState, resident: string): number =>
  trustMatters(state) && trustLevel(state.trust[resident] ?? 0) >= 1 ? T.orderBonusAtLevel1 : 0;

/** Each neighbour at the helping level looks after one workshop. */
export const helperSlots = (state: GameState): number =>
  Object.values(state.trust).filter((points) => trustLevel(points) >= T.helperAtLevel).length;

/** Turns help for a workshop on or off. */
export function setHelper(state: GameState, buildingInstanceId: string): { ok: boolean; state: GameState; error?: 'NO_HELPER' | 'FACTORY_NOT_FOUND' } {
  if (state.helped.includes(buildingInstanceId)) {
    return { ok: true, state: { ...state, helped: state.helped.filter((id) => id !== buildingInstanceId) } };
  }
  if (!state.factories.some((f) => f.buildingInstanceId === buildingInstanceId)) return { ok: false, state, error: 'FACTORY_NOT_FOUND' };
  if (state.helped.length >= helperSlots(state)) return { ok: false, state, error: 'NO_HELPER' };
  return { ok: true, state: { ...state, helped: [...state.helped, buildingInstanceId] } };
}
