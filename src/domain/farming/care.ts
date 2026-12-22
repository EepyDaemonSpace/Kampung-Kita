/**
 * Fields have no limit, but a town only has so many hands: harvest XP is full up to the
 * number the residents can tend and spread thinner beyond it (GDD v4 §4.1). Pure.
 */
import { fieldCareBonus } from '@/domain/world/perks';
import { ECONOMY } from '@/data/balance/economy';
import { random } from '@/domain/orders/orders';
import type { GameState } from '@/domain/world/starterWorld';

const C = ECONOMY.fieldCare;

export const tendedFields = (state: Pick<GameState, 'population' | 'districtsDone'>): number =>
  C.base + fieldCareBonus(state) + Math.floor(Math.max(0, state.population - ECONOMY.start.population) / C.residentsPerField);

export const fieldCount = (state: Pick<GameState, 'world'>): number => state.world.buildings.filter((b) => b.definitionId === 'sawah').length;

/** `full` XP scaled to the farm's size; the fraction is a chance fixed by `seed`, so none is lost to rounding. */
export function harvestCareXp(state: GameState, full: number, seed: number): number {
  const exact = full * Math.min(1, tendedFields(state) / Math.max(1, fieldCount(state)));
  return Math.floor(exact) + (random(seed)() < exact % 1 ? 1 : 0);
}
