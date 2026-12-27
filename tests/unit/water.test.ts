/** A river tile takes its banks, and a bridge its direction and ramps, from its neighbours. */
import { describe, expect, it } from 'vitest';
import { accessories, bridgeRuns, bridgeWater, shoreline, waterFlow, waterShape } from '@/game/rendering/water';
import type { TerrainType } from '@/domain/world/types';

/** `~` river, `=` bridge, `#` road, `.` grass. */
const map = (rows: string[]): TerrainType[][] =>
  rows.map((row) => [...row].map((c) => (c === '~' ? 'river' : c === '=' ? 'bridge' : c === '#' ? 'road' : 'grass')));

describe('river shape', () => {
  it('has a bank only where land is beside it', () => {
    const shape = waterShape(map(['...', '~~~', '...']), 1, 1);
    expect(shape.banks).toEqual({ nw: false, ne: true, sw: true, se: false });
    expect(shape.runsOn.ne).toBe(true);
    expect(shape.bridge).toBeUndefined();
  });

  it('ramps a bridge down only at the ends that meet land', () => {
    const terrain = map(['.~~.', '#==#', '.~~.']);
    expect(waterShape(terrain, 1, 1).bridge).toEqual({ axis: 'x', rampStart: true, rampEnd: false });
    expect(waterShape(terrain, 2, 1).bridge).toEqual({ axis: 'x', rampStart: false, rampEnd: true });
    expect(waterShape(map(['.#.', '~=~', '.#.']), 1, 1).bridge?.axis).toBe('y');
  });
});

describe('the river across the Great Bridge', () => {
  type Terrain = Parameters<typeof bridgeWater>[0];
  const grass = (): Terrain => Array.from({ length: 10 }, () => Array.from({ length: 10 }, () => 'grass' as const));
  const bridge = { originX: 2, originY: 3, footprint: { width: 6, height: 3 } };
  const wetCells = (t: Terrain) => t.flatMap((row, y) => row.flatMap((c, x) => (c === 'river' ? [`${x},${y}`] : [])));

  it('leaves the terrain alone without a bridge', () => {
    const terrain = grass();
    expect(bridgeWater(terrain, [])).toBe(terrain);
  });

  it('runs across the two middle columns without changing the world', () => {
    const terrain = grass();
    expect(wetCells(bridgeWater(terrain, [bridge]))).toEqual(['4,3', '5,3', '4,4', '5,4', '4,5', '5,5']);
    expect(wetCells(terrain)).toEqual([]);
  });

  it('turns with the bridge', () => {
    const turned = { originX: 2, originY: 3, footprint: { width: 3, height: 6 }, flipped: true };
    expect(wetCells(bridgeWater(grass(), [turned]))).toEqual(['2,5', '3,5', '4,5', '2,6', '3,6', '4,6']);
  });

  it('has no bank where it meets a laid river, and flows the same way', () => {
    const terrain = grass();
    for (const y of [6, 7, 8]) terrain[y][4] = terrain[y][5] = 'river';
    const shown = bridgeWater(terrain, [bridge]);
    expect(waterShape(shown, 4, 6).banks.ne).toBe(false);
    expect(waterShape(shown, 4, 5).banks.sw).toBe(false);
    expect(waterFlow(shown, 4, 4)).toBe('y');
    expect(waterFlow(shown, 4, 7)).toBe('y');
  });
});

describe('the shore of a laid river', () => {
  // an L of water, so the shore has an outer corner, an inner one and straight runs across tiles
  const terrain = map(['~..', '~~~', '...']);
  const runs = (x: number, y: number) =>
    shoreline(x, y, waterShape(terrain, x, y)).map((r) => r.shore.map(([u, v]) => [x + u, y + v].map((n) => n.toFixed(3)).join()));

  it('is one unbroken line from tile to tile', () => {
    const ends = [...runs(0, 0), ...runs(0, 1), ...runs(1, 1), ...runs(2, 1)].flatMap((r) => [r[0], r[r.length - 1]]);
    // every end is met by another stretch, apart from where the river leaves this map
    const loose = ends.filter((end) => ends.filter((other) => other === end).length !== 2);
    expect(loose).toEqual([]);
  });

  it('rounds the land inside a bend', () => {
    expect(waterShape(terrain, 0, 1).notches).toEqual([[1, 0]]);
  });
});

describe('the plants along a river', () => {
  const terrain = map(['.......', '~~~~~~~', '.......']);
  // the two end tiles have a bank across the river too, so only the middle ones are looked at
  const found = () => [1, 2, 3, 4, 5].flatMap((x) => accessories(x, 1, waterShape(terrain, x, 1)));

  it('grow on the banks, the same every time', () => {
    expect(found().length).toBeGreaterThan(4);
    expect(found()).toEqual(found());
    // on the tile, and every land one close to a bank
    for (const a of found().filter((f) => f.kind !== 'lily')) expect(Math.min(a.v, 1 - a.v)).toBeLessThan(0.1);
  });

  it('do not grow in open water', () => {
    const lake = map(['~~~', '~~~', '~~~']);
    expect(accessories(1, 1, waterShape(lake, 1, 1))).toEqual([]);
  });
});

describe('a bridge across the river', () => {
  it('is one span over the whole crossing', () => {
    expect(bridgeRuns(map(['.~~.', '#==#', '.~~.']))).toEqual([{ x: 1, y: 1, axis: 'x', length: 2 }]);
    expect(bridgeRuns(map(['.#.', '~=~', '~=~', '.#.']))).toEqual([{ x: 1, y: 1, axis: 'y', length: 2 }]);
  });

  it('is built from several spans when the crossing is very wide', () => {
    expect(bridgeRuns(map(['#======#'])).map((r) => [r.x, r.length])).toEqual([[1, 4], [5, 2]]);
  });
});
