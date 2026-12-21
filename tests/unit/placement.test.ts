import { describe, expect, it } from 'vitest';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { validatePlacement } from '@/domain/world/placement';
import type { TerrainType, WorldState } from '@/domain/world/types';

function createTestWorld(width = 10, height = 10): WorldState {
  const terrain: TerrainType[][] = Array.from({ length: height }, () =>
    Array.from({ length: width }, () => 'grass' as TerrainType),
  );
  // Road along y = 4
  for (let x = 0; x < width; x++) {
    terrain[4][x] = 'road';
  }
  // Water at (9, 9)
  terrain[9][9] = 'water';

  const unlockedCells: boolean[][] = Array.from({ length: height }, (_, y) =>
    Array.from({ length: width }, (__, x) => x < 8 && y < 8),
  );

  return {
    width,
    height,
    terrain,
    unlockedCells,
    buildings: [],
    parcels: [],
  };
}

// No shipped building needs a road; the rule itself is still supported.
const roadside = { ...STARTER_BUILDINGS.rumah, requiresRoadAccess: true };

describe('validatePlacement (GDD §7.5)', () => {
  it('accepts valid placement next to road', () => {
    const world = createTestWorld();
    const result = validatePlacement(
      world,
      roadside,
      1,
      2, // occupies (1,2)..(2,3), adjacent to road at y=4
      500,
      1,
    );
    expect(result).toEqual({ valid: true });
  });

  it('rejects missing definition', () => {
    const world = createTestWorld();
    expect(validatePlacement(world, undefined, 0, 0, 500, 1)).toEqual({
      valid: false,
      error: 'DEFINITION_NOT_FOUND',
    });
  });

  it('rejects locked building level', () => {
    const world = createTestWorld();
    const lockedDef = { ...STARTER_BUILDINGS.warung, unlockLevel: 5 };
    expect(validatePlacement(world, lockedDef, 1, 3, 500, 1)).toEqual({
      valid: false,
      error: 'LOCKED',
    });
  });

  it('rejects insufficient currency', () => {
    const world = createTestWorld();
    expect(
      validatePlacement(world, STARTER_BUILDINGS.rumah, 1, 2, 10, 1),
    ).toEqual({
      valid: false,
      error: 'INSUFFICIENT_CURRENCY',
    });
  });

  it('rejects out of bounds footprint', () => {
    const world = createTestWorld();
    expect(
      validatePlacement(world, STARTER_BUILDINGS.rumah, 9, 0, 500, 1),
    ).toEqual({
      valid: false,
      error: 'OUT_OF_BOUNDS',
    });
  });

  it('rejects locked land parcel', () => {
    const world = createTestWorld();
    expect(
      validatePlacement(world, STARTER_BUILDINGS.rumah, 7, 0, 500, 1),
    ).toEqual({
      valid: false,
      error: 'LAND_LOCKED',
    });
  });

  it('rejects collision with existing building', () => {
    const world = createTestWorld();
    world.buildings.push({
      instanceId: 'b1',
      definitionId: 'rumah',
      originX: 1,
      originY: 0,
      footprint: { width: 2, height: 2 },
      placedAt: 0,
      readyAt: 0,
      level: 1,
    });
    expect(
      validatePlacement(world, STARTER_BUILDINGS.rumah, 2, 1, 500, 1),
    ).toEqual({
      valid: false,
      error: 'COLLISION',
    });
  });

  it('rejects building requiring road when not adjacent to road', () => {
    const world = createTestWorld();
    expect(
      validatePlacement(world, roadside, 1, 0, 500, 1),
    ).toEqual({
      valid: false,
      error: 'NO_ROAD_ACCESS',
    });
  });

  it('rejects invalid terrain (water)', () => {
    const world = createTestWorld();
    world.unlockedCells[8][8] = true;
    world.unlockedCells[9][9] = true;
    world.unlockedCells[8][9] = true;
    world.unlockedCells[9][8] = true;
    expect(
      validatePlacement(world, STARTER_BUILDINGS.rumah, 8, 8, 500, 1),
    ).toEqual({
      valid: false,
      error: 'INVALID_TERRAIN',
    });
  });

  it('rejects a workshop the town has too few people for', () => {
    const world = createTestWorld();
    expect(
      validatePlacement(world, STARTER_BUILDINGS.dapur_keripik, 1, 1, 500, 4, 10),
    ).toEqual({ valid: false, error: 'NOT_ENOUGH_PEOPLE' });
    expect(
      validatePlacement(world, STARTER_BUILDINGS.dapur_keripik, 1, 1, 500, 4, 20),
    ).toEqual({ valid: true });
  });
});
