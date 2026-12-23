/** What a house's residents need nearby (design/gdd/town-building.md §3.2). Pure. */
import { ECONOMY } from '@/data/balance/economy';
import type { PlacedBuilding, WorldState } from '@/domain/world/types';
import { isBuilt } from './construction';

const T = ECONOMY.town;
export type NeedId = keyof typeof T.reach;

/** The larger of the gaps between two footprints, in tiles; touching is 0. */
export function distance(a: PlacedBuilding, b: PlacedBuilding): number {
  const gap = (ao: number, al: number, bo: number, bl: number) => Math.max(0, bo - (ao + al), ao - (bo + bl));
  return Math.max(
    gap(a.originX, a.footprint.width, b.originX, b.footprint.width),
    gap(a.originY, a.footprint.height, b.originY, b.footprint.height),
  );
}

/**
 * The needs a house's next stage asks for that the village has: a finished building of that kind, wherever it
 * stands. Nothing has to be close to the house to count (owner decision 2026-12-22); closeness still decides what a
 * building does for the homes around it (need scores, comfort, appeal, the warung bonus).
 */
export const needsMet = (world: WorldState, _house: PlacedBuilding, now: number): NeedId[] =>
  (Object.keys(T.reach) as NeedId[]).filter((need) => world.buildings.some((b) => b.definitionId === need && isBuilt(b, now)));

/** The stage a house could grow into, or null at the last. */
export const nextStage = (house: PlacedBuilding) => T.stages[house.level] ?? null;

/** Everyone a house holds: its own, its stage's extra and what its surroundings once earned. */
export const residentsOf = (house: PlacedBuilding): number =>
  ECONOMY.house.population + (T.stages[house.level - 1]?.extra ?? 0) + (house.bonus ?? 0);
