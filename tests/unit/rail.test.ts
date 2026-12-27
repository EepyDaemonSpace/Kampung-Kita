import { describe, expect, it } from 'vitest';
import { railError, railPath, trainAt } from '@/domain/world/rail';
import type { PlacedBuilding, TerrainType, WorldState } from '@/domain/world/types';

const station = (extra: Partial<PlacedBuilding> = {}): PlacedBuilding =>
  ({ instanceId: 's', definitionId: 'landmark_stasiun', originX: 0, originY: 0, footprint: { width: 2, height: 2 }, placedAt: 0, readyAt: 0, level: 1, ...extra }) as PlacedBuilding;

function world(rails: [number, number][], buildings = [station()]): WorldState {
  const terrain: TerrainType[][] = Array.from({ length: 6 }, () => Array.from({ length: 6 }, (): TerrainType => 'grass'));
  for (const [x, y] of rails) terrain[y][x] = 'rail';
  return { width: 6, height: 6, terrain, buildings, unlockedCells: terrain.map((r) => r.map(() => true)) } as WorldState;
}
const xy = (w: WorldState) => railPath(w).map((c) => [c.x, c.y]);

describe('rail', () => {
  it('needs a station', () => expect(railError(world([], []), 2, 0)).toBe('NO_STATION'));
  it('starts only at the platform side', () => {
    expect(railError(world([]), 2, 0)).toBeNull();
    expect(railError(world([]), 0, 2)).toBe('RAIL_NOT_CONNECTED');
    expect(railError(world([], [station({ flipped: true })]), 0, 2)).toBeNull();
  });
  it('grows from the end, round a corner, in order', () => {
    const w = world([[2, 0], [3, 0]]);
    expect(railError(w, 3, 1)).toBeNull();
    expect(xy(world([[3, 1], [3, 0], [2, 0]]))).toEqual([[2, 0], [3, 0], [3, 1]]);
  });
  it('refuses a branch or a tile away from the line', () => {
    const w = world([[2, 0], [3, 0], [4, 0]]);
    expect(railError(w, 3, 1)).toBe('RAIL_JUNCTION');
    expect(railError(w, 5, 5)).toBe('RAIL_NOT_CONNECTED');
  });
  it('lets a lifted middle tile be laid again', () => {
    const w = world([[2, 0], [4, 0], [5, 0]]);
    expect(xy(w)).toEqual([[2, 0]]);
    expect(railError(w, 3, 0)).toBeNull();
  });
});

describe('railway over the river', () => {
  it('runs on over a trestle', () => {
    const w = world([[2, 0]]);
    w.terrain[0][3] = 'rail_bridge';
    expect(xy(w)).toEqual([[2, 0], [3, 0]]);
    expect(railError(w, 4, 0)).toBeNull();
  });
});

describe('village station', () => {
  const halt = station({ definitionId: 'stasiun_kecil', originY: 3 });
  it('can start the line by itself', () => expect(railError(world([], [halt]), 2, 3)).toBeNull());
  it('gives way to the grand station that has track', () => {
    expect(xy(world([[2, 0], [2, 4]], [halt, station()]))).toEqual([[2, 0]]);
    expect(xy(world([[2, 4]], [halt, station()]))).toEqual([[2, 4]]);
  });
});

describe('trainAt', () => {
  const cfg = { speed: 1, waitMs: 1000 };
  it('waits at the platform, runs out, waits, comes back, facing the way it goes', () => {
    expect(trainAt(4, 500, cfg)).toEqual({ head: 0, back: false });
    expect(trainAt(4, 3000, cfg)).toEqual({ head: 2, back: false });
    expect(trainAt(4, 5500, cfg)).toEqual({ head: 4, back: true });
    expect(trainAt(4, 8000, cfg)).toEqual({ head: 2, back: true });
  });
});
