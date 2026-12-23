/** What good placement pays (design/gdd/town-building.md §3.3). Every effect only ever adds. */
import { ECONOMY } from '@/data/balance/economy';
import type { PlacedBuilding, WorldState } from '@/domain/world/types';
import { isBuilt } from './construction';
import { distance } from './needs';

const T = ECONOMY.town;
const noisy = new Set<string>([...Object.keys(ECONOMY.workshops), ...Object.values(ECONOMY.animals).map((a) => a.building)]);

/** Extra residents a house's surroundings are worth now: comfort and appeal, one each. */
export function houseBonus(world: WorldState, house: PlacedBuilding, now: number): number {
  const near = (b: PlacedBuilding, reach: number) => b !== house && distance(house, b) <= reach;
  const comfort =
    world.buildings.some((b) => b.definitionId === 'pos_ronda' && isBuilt(b, now) && near(b, T.reach.pos_ronda)) &&
    !world.buildings.some((b) => noisy.has(b.definitionId) && near(b, T.comfortClearance - 1));
  const appeal = world.buildings.filter((b) => b.definitionId.startsWith('deco_') && near(b, T.appeal.reach)).length >= T.appeal.needed;
  return (comfort ? 1 : 0) + (appeal ? 1 : 0);
}

/** The share added to an order's koin for houses living near the warung. */
export function warungBonus(world: WorldState, now: number): number {
  const warung = world.buildings.find((b) => b.definitionId === 'warung' && isBuilt(b, now));
  if (!warung) return 0;
  const houses = world.buildings.filter((b) => b.definitionId === 'rumah' && isBuilt(b, now) && distance(warung, b) <= T.reach.warung).length;
  const { housesPerStep, step, max } = T.warungBonus;
  return Math.min(max, Math.floor(houses / housesPerStep) * step);
}

/** A field beside a well sometimes gives one more. */
export const isWatered = (world: WorldState, field: PlacedBuilding): boolean =>
  world.buildings.some((b) => b.definitionId === 'sumur' && distance(field, b) <= T.wateredField.reach);

/** What the layout's nearness is worth now, for build mode to show as things are moved. */
export function nearness(world: WorldState, now: number): { warungHomes: number; residents: number; watered: number } {
  const warung = world.buildings.find((b) => b.definitionId === 'warung' && isBuilt(b, now));
  const homes = world.buildings.filter((b) => b.definitionId === 'rumah' && isBuilt(b, now));
  return {
    warungHomes: warung ? homes.filter((b) => distance(warung, b) <= T.reach.warung).length : 0,
    residents: homes.reduce((sum, b) => sum + houseBonus(world, b, now), 0),
    watered: world.buildings.filter((b) => b.definitionId === 'sawah' && isWatered(world, b)).length,
  };
}
