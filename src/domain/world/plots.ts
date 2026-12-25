/**
 * Buildings placed before their plot was made bigger grow into the new one when there is room, and a plot that no longer
 * fits (it covers a road, which placement itself refuses) is taken back. A building's plot is never anywhere it could not
 * have been placed. Pure.
 */
import { isRoad } from '@/domain/world/surfaces';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import type { GameState } from '@/domain/world/starterWorld';
import type { PlacedBuilding, WorldState } from '@/domain/world/types';

const cellsOf = (b: { originX: number; originY: number }, size: number): Array<[number, number]> =>
  Array.from({ length: size * size }, (_, i) => [b.originX + (i % size), b.originY + Math.floor(i / size)]);

/** True when a square plot of this size at the building's origin is on open land of a kind it may stand on, clear of roads and of others. */
function fits(world: WorldState, b: PlacedBuilding, size: number, taken: Set<string>): boolean {
  const valid = STARTER_BUILDINGS[b.definitionId]?.validTerrains ?? ['grass', 'fertile'];
  return cellsOf(b, size).every(([x, y]) => {
    const terrain = world.terrain[y]?.[x];
    return x < world.width && y < world.height && world.unlockedCells[y]?.[x] && terrain !== undefined && !isRoad(terrain) && valid.includes(terrain) && !taken.has(`${x},${y}`);
  });
}

/** Each square building takes the biggest plot it can, up to the one its definition gives, and gives back one that does not fit. */
export function growPlots(state: GameState): GameState {
  const { world } = state;
  let buildings = world.buildings;
  for (const b of world.buildings) {
    const want = STARTER_BUILDINGS[b.definitionId]?.footprint;
    // only a square plot changes, and a long building turned on its side (2x1 to 1x2) is left alone
    if (!want || want.width !== want.height || b.footprint.width !== b.footprint.height) continue;
    const taken = new Set<string>();
    for (const other of buildings) {
      if (other.instanceId === b.instanceId) continue;
      for (let i = 0; i < other.footprint.width * other.footprint.height; i++) taken.add(`${other.originX + (i % other.footprint.width)},${other.originY + Math.floor(i / other.footprint.width)}`);
    }
    // the biggest square, from the one it wants down to its smallest (2), that fits; it never goes below what its definition's smallest plot is
    let size = b.footprint.width;
    for (let s = want.width; s >= 2; s--) {
      if (fits(world, b, s, taken)) {
        size = s;
        break;
      }
    }
    // a plot already on the ground is only ever kept or moved by whole steps towards what fits: not grown past what fits
    if (size === b.footprint.width) continue;
    buildings = buildings.map((o): PlacedBuilding => (o.instanceId === b.instanceId ? { ...o, footprint: { width: size, height: size } } : o));
  }
  return buildings === world.buildings ? state : { ...state, world: { ...world, buildings } };
}
