/** A house stage asks for buildings the village has, wherever they stand (design/gdd/town-building.md §3.2). */
import { describe, expect, it } from 'vitest';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { needsMet } from '@/domain/town/needs';
import type { PlacedBuilding } from '@/domain/world/types';
import { townState } from '../fixtures/town';

const NOW = 1_000_000;
const stand = (id: string, x: number, y: number, readyAt = 0): PlacedBuilding => ({
  instanceId: `t_${id}_${x}_${y}`,
  definitionId: id,
  originX: x,
  originY: y,
  footprint: STARTER_BUILDINGS[id].footprint,
  level: 1,
  placedAt: 0,
  readyAt,
});
const village = (...extra: PlacedBuilding[]) => {
  const base = townState(NOW);
  const house = stand('rumah', 0, 0);
  const without = base.world.buildings.filter((b) => !['sumur', 'warung', 'sekolah', 'posyandu', 'rumah'].includes(b.definitionId));
  return { world: { ...base.world, buildings: [...without, house, ...extra] }, house };
};

describe('the needs of a house stage', () => {
  it('are met by a building anywhere in the village, near the house or far from it', () => {
    const { world, house } = village(stand('sumur', 15, 15), stand('warung', 14, 2));
    expect(needsMet(world, house, NOW)).toEqual(['sumur', 'warung']);
  });

  it('are still missing when the building is not there at all', () => {
    const { world, house } = village(stand('sumur', 15, 15));
    expect(needsMet(world, house, NOW)).toEqual(['sumur']);
  });

  it('do not count a building that is still going up', () => {
    const { world, house } = village(stand('sumur', 3, 0, NOW + 60_000));
    expect(needsMet(world, house, NOW)).toEqual([]);
  });
});
