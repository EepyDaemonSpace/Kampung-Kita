/** A workshop type gets better with every batch collected from it (GDD §13.6). Pure. */
import { upgradeSlots } from '@/domain/production/upgrade';
import { ECONOMY } from '@/data/balance/economy';
import type { FactoryState } from '@/domain/production/production';
import type { GameState } from '@/domain/world/starterWorld';

const M = ECONOMY.mastery;
export type Speciality = keyof typeof M.specialisations;

export interface Mastery {
  batches: number;
  speciality?: Speciality;
}

export const masteryMatters = (state: GameState): boolean => state.level >= ECONOMY.introducedAtLevel.mastery;

export const masteryOf = (state: GameState, type: string): Mastery => state.mastery[type] ?? { batches: 0 };

export const masteryLevel = (batches: number): 0 | 1 | 2 | 3 => M.batchesForLevel.filter((n) => batches >= n).length as 0 | 1 | 2 | 3;

const levelOf = (state: GameState, type: string) => (masteryMatters(state) ? masteryLevel(masteryOf(state, type).batches) : 0);

/** The speciality in force: chosen, and the workshop type is good enough for it. */
const specialityOf = (state: GameState, type: string) => (levelOf(state, type) >= 2 ? masteryOf(state, type).speciality : undefined);

export function timeFactor(state: GameState, type: string): number {
  const first = levelOf(state, type) >= 1 ? M.level1TimeMultiplier : 1;
  return first * (specialityOf(state, type) === 'cepat' ? M.specialisations.cepat.timeMultiplier : 1);
}

/** Bought slots plus the free one of a mastered workshop type. */
export const slotsOf = (state: GameState, factory: FactoryState): number =>
  Math.min(
    ECONOMY.queue.maxSlots + M.level3BonusSlots + ECONOMY.conveniences.slotMax,
    factory.slots + (levelOf(state, factory.buildingTypeId) >= 3 ? M.level3BonusSlots : 0) + upgradeSlots(state.world.buildings.find((b) => b.instanceId === factory.buildingInstanceId)),
  );

/** What the n-th batch this type ever finishes gets on top. */
export function batchBonus(state: GameState, type: string, n: number): { extra: number; special: boolean } {
  const speciality = specialityOf(state, type);
  return {
    extra: speciality === 'banyak' && n % M.specialisations.banyak.bonusOutputEveryNthBatch === 0 ? 1 : 0,
    special:
      speciality === 'teliti' &&
      state.level >= ECONOMY.introducedAtLevel.quality &&
      n % M.specialisations.teliti.specialEveryNthBatch === 0,
  };
}

export function recordBatches(state: GameState, type: string, count: number): GameState {
  if (!masteryMatters(state) || count <= 0) return state;
  const mastery = masteryOf(state, type);
  return { ...state, mastery: { ...state.mastery, [type]: { ...mastery, batches: mastery.batches + count } } };
}

export function chooseSpeciality(
  state: GameState,
  type: string,
  speciality: Speciality,
): { ok: boolean; state: GameState; error?: 'MASTERY_TOO_LOW' | 'INSUFFICIENT_CURRENCY' } {
  if (levelOf(state, type) < 2) return { ok: false, state, error: 'MASTERY_TOO_LOW' };
  const mastery = masteryOf(state, type);
  if (mastery.speciality === speciality) return { ok: true, state };
  const cost = mastery.speciality ? M.respecCost : 0;
  if (state.currency < cost) return { ok: false, state, error: 'INSUFFICIENT_CURRENCY' };
  return { ok: true, state: { ...state, currency: state.currency - cost, mastery: { ...state.mastery, [type]: { ...mastery, speciality } } } };
}
