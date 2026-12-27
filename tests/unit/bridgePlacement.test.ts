import { describe, expect, it } from 'vitest';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { validatePlacement } from '@/domain/world/placement';
import type { TerrainType, WorldState } from '@/domain/world/types';

const bridge = STARTER_BUILDINGS.landmark_jembatan;
const turned = { ...bridge, footprint: { width: 3, height: 6 } };

/** Open grass with a river running down the map over columns `from`..`to`. */
const world = (from: number, to: number): WorldState => ({
  width: 14,
  height: 14,
  terrain: Array.from({ length: 14 }, () => Array.from({ length: 14 }, (_, x): TerrainType => (x >= from && x <= to ? 'river' : 'grass'))),
  unlockedCells: Array.from({ length: 14 }, () => Array<boolean>(14).fill(true)),
  parcels: [],
  buildings: [],
});

const at = (w: WorldState, def = bridge) => validatePlacement(w, def, 3, 3, 0, 99);

describe('the Great Bridge over a river', () => {
  it('spans a river narrower than the bridge', () => {
    expect(at(world(5, 6))).toEqual({ valid: true });
  });

  it('spans a river exactly as wide as the bridge', () => {
    expect(at(world(3, 8))).toEqual({ valid: true });
  });

  it('rejects a river wider than the bridge', () => {
    expect(at(world(3, 9))).toEqual({ valid: false, error: 'INVALID_TERRAIN' });
  });

  it('rejects an end that stops in the middle of the river', () => {
    expect(at(world(7, 10))).toEqual({ valid: false, error: 'INVALID_TERRAIN' });
    expect(at(world(1, 4))).toEqual({ valid: false, error: 'INVALID_TERRAIN' });
  });

  it('measures a turned bridge along its own length', () => {
    // the river runs down the map, so a turned bridge lies along it and ends in it
    expect(at(world(3, 5), turned)).toEqual({ valid: false, error: 'INVALID_TERRAIN' });
  });

  it('leaves other buildings off the river', () => {
    expect(at(world(4, 4), STARTER_BUILDINGS.landmark_candi)).toEqual({ valid: false, error: 'INVALID_TERRAIN' });
  });
});
