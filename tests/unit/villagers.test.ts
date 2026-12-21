import { describe, expect, it } from 'vitest';
import { findPath, isWalkable, stepVillager, walkFrame, type Villager } from '@/domain/npc/villagers';
import type { PlacedBuilding, TerrainType, WorldState } from '@/domain/world/types';

/** 6x6 open grass; `map` rows mark roads (=), water (~) and buildings (#). */
function world(map: string[]): WorldState {
  const buildings: PlacedBuilding[] = [];
  const terrain: TerrainType[][] = map.map((row, y) =>
    [...row].map((c, x) => {
      if (c === '#') {
        buildings.push({
          instanceId: `b${x}-${y}`, definitionId: 'sawah', originX: x, originY: y,
          footprint: { width: 1, height: 1 }, placedAt: 0, readyAt: 0, level: 1,
        });
      }
      return c === '=' ? 'road' : c === '~' ? 'water' : 'grass';
    }),
  );
  const unlockedCells = map.map((row) => [...row].map((c) => c !== 'x'));
  return { width: map[0].length, height: map.length, terrain, unlockedCells, buildings, parcels: [] };
}

const at = (x: number, y: number) => ({ x, y });
const walker = (patch: Partial<Villager>): Villager => ({ x: 0, y: 0, path: [], wait: 0, ...patch });

describe('villagers', () => {
  it('never walks on buildings, water or locked land', () => {
    const w = world(['.#~x']);
    expect([0, 1, 2, 3].map((x) => isWalkable(w, x, 0))).toEqual([true, false, false, false]);
    expect(isWalkable(w, -1, 0)).toBe(false);
  });

  it('goes around a building, one tile at a time', () => {
    const w = world(['.#.', '.#.', '...']);
    const path = findPath(w, at(0, 0), at(2, 0))!;
    expect(path.at(-1)).toEqual(at(2, 0));
    expect(path).toHaveLength(6);
    for (const tile of path) expect(isWalkable(w, tile.x, tile.y)).toBe(true);
  });

  it('takes the road even when the grass is shorter', () => {
    const w = world(['...', '===']);
    const path = findPath(w, at(0, 0), at(2, 0))!;
    expect(path).toContainEqual(at(1, 1));
  });

  it('has no path into a walled-off corner', () => {
    expect(findPath(world(['.#.']), at(0, 0), at(2, 0))).toBeNull();
  });

  it('walks its path, then rests before choosing again', () => {
    const w = world(['...']);
    const half = stepVillager(walker({ path: [at(1, 0)] }), w, 0.5, 1, () => 0);
    expect(half.x).toBeCloseTo(0.5);
    const there = stepVillager(half, w, 0.6, 1, () => 0);
    expect(there).toMatchObject({ x: 1, y: 0, path: [] });
    expect(there.wait).toBeGreaterThan(0);
  });

  it('picks somewhere new once rested', () => {
    const next = stepVillager(walker({}), world(['...']), 0.1, 1, () => 0.9);
    expect(next.path.length).toBeGreaterThan(0);
  });

  it('steps aside when a building lands on it, and drops a blocked path', () => {
    const w = world(['#..']);
    expect(stepVillager(walker({}), w, 0.1, 1, () => 0)).toMatchObject({ x: 1, y: 0 });
    const blocked = stepVillager(walker({ x: 2, path: [at(1, 0), at(0, 0)] }), w, 5, 1, () => 0);
    expect(blocked.x).toBeGreaterThanOrEqual(1);
  });

  it('steps through the walk frames with distance, and stands with legs together', () => {
    const frames = [0, 0.2, 0.4, 0.6, 0.8].map((tiles) => walkFrame(tiles, true, 5, 4));
    expect(frames).toEqual([0, 1, 2, 3, 0]);
    expect(walkFrame(0.4, false, 5, 4)).toBe(4); // the standing cell after the cycle
  });
});
