/** Buildings placed before their plot was made bigger grow into the new one when there is room (GDD v3 §7). Pure. */
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import type { GameState } from '@/domain/world/starterWorld';
import type { PlacedBuilding } from '@/domain/world/types';

const cellsOf = (b: { originX: number; originY: number }, width: number, height: number): Array<[number, number]> =>
  Array.from({ length: width * height }, (_, i) => [b.originX + (i % width), b.originY + Math.floor(i / width)]);

/** Each building the definition now gives a bigger plot than it stands on takes it, if the extra tiles are open and empty. */
export function growPlots(state: GameState): GameState {
  const { world } = state;
  let buildings = world.buildings;
  for (const b of world.buildings) {
    const want = STARTER_BUILDINGS[b.definitionId]?.footprint;
    // only a square plot grows, and only a building smaller than it in both ways: a long building turned on its side is not small
    if (!want || want.width !== want.height || Math.max(b.footprint.width, b.footprint.height) >= want.width) continue;
    const taken = new Set<string>();
    for (const other of buildings) if (other.instanceId !== b.instanceId) for (const [x, y] of cellsOf(other, other.footprint.width, other.footprint.height)) taken.add(`${x},${y}`);
    // the whole plot if it is free, else the biggest square between what it has and what it wants
    for (let size = want.width; size > b.footprint.width; size--) {
      const free = cellsOf(b, size, size).every(([x, y]) => x < world.width && y < world.height && world.unlockedCells[y]?.[x] && world.terrain[y]?.[x] !== 'water' && !taken.has(`${x},${y}`));
      if (!free) continue;
      buildings = buildings.map((o): PlacedBuilding => (o.instanceId === b.instanceId ? { ...o, footprint: { width: size, height: size } } : o));
      break;
    }
  }
  return buildings === world.buildings ? state : { ...state, world: { ...world, buildings } };
}
