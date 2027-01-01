import { createStarterWorld } from '@/domain/world/starterWorld';
import { describe, expect, it } from 'vitest';
import { forestSpots, islandShape, scenery } from '@/game/rendering/islandShape';
import { townState as createInitialGameState } from '../fixtures/town';

const world = createInitialGameState(1000).world;
const shape = islandShape(world.width, world.height);

describe('island shape', () => {
  it('holds every buildable tile and has land beyond all four sides', () => {
    const landX = world.width - 2;
    const landY = world.height - 2;
    for (let y = 0; y < landY; y++) for (let x = 0; x < landX; x++) expect(shape.kindAt(x, y)).toBe('ground');
    for (let i = 0; i < landX; i++) for (const y of [-1, world.height]) expect(shape.kindAt(i, y)).not.toBeNull();
    for (let i = 0; i < landY; i++) for (const x of [-1, world.width]) expect(shape.kindAt(x, i)).not.toBeNull();
  });

  it('is the same every time and ends in open sky', () => {
    expect(islandShape(world.width, world.height).cells).toEqual(shape.cells);
    expect(shape.kindAt(-20, -20)).toBeNull();
  });

  it('is a clean rectangle, wider than deep, except for the extra land behind the waterfall', () => {
    const reach = (step: [number, number], from: [number, number]) => {
      let n = 0;
      while (shape.kindAt(from[0] + step[0] * n, from[1] + step[1] * n)) n++;
      return n;
    };
    const lastX = world.width - 3;
    const lastY = world.height - 3;
    expect(lastX).toBeGreaterThan(lastY);
    for (const [length, side] of [
      [lastY - 17, (i: number) => reach([-1, 0], [0, i + 17])], // the back-left edge, past the waterfall's land
      [lastX, (i: number) => reach([0, -1], [i, 0])],
      [lastY, (i: number) => reach([1, 0], [lastX, i])],
      [lastX, (i: number) => reach([0, 1], [i, lastY])],
    ] as const) {
      expect(new Set(Array.from({ length: length + 1 }, (_, i) => side(i))).size).toBe(1);
    }
    expect(reach([-1, 0], [0, 6])).toBe(reach([-1, 0], [0, 17]) + 6);
  });

  it('lines both back edges with mountains, none of them twice', () => {
    const peaks = scenery(shape).filter((p) => !p.far && /peak|hill|volcano/.test(p.art));
    expect(new Set(peaks.map((p) => p.art)).size).toBe(peaks.length);
    expect(peaks.map((p) => p.art)).not.toContain('world_peak_b');
    expect(peaks.filter((p) => p.y < 0 && p.x > 0).length).toBeGreaterThanOrEqual(5);
    expect(peaks.filter((p) => p.x < 0 && p.y > 0).length).toBeGreaterThanOrEqual(5);
    for (const p of peaks) expect(shape.kindAt(Math.floor(p.x), Math.floor(p.y))).not.toBeNull();
    expect(scenery(shape)).toEqual(scenery(shape));
  });

  it('keeps trees off the station, and boulders on the sand or the river bank', () => {
    const pieces = scenery(shape);
    expect(pieces.filter((p) => /oak|pine/.test(p.art) && p.y < 0 && p.y > -4.5 && p.x > 1 && p.x < 13)).toHaveLength(0);
    for (const rock of pieces.filter((p) => p.art === 'world_boulders')) expect(rock.x < 0 || rock.y > world.height - 3).toBe(true);
  });

  it('grows forest only on locked ground', () => {
    const spots = forestSpots(world);
    expect(spots.length).toBeGreaterThan(300);
    for (const s of spots) {
      expect(world.unlockedCells[s.y][s.x]).toBe(false);
      expect(world.terrain[s.y][s.x]).not.toBe('water');
    }
    expect(forestSpots(world)).toEqual(spots);
  });

  it('fills the deep forest with big jungle clumps, keeping open land clear of them', () => {
    const locked = createStarterWorld();
    const spots = forestSpots(locked);
    const clumps = spots.filter((s) => s.tree.startsWith('world_jungle'));
    expect(clumps.length).toBeGreaterThan(200);
    for (const c of clumps) {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) expect(locked.unlockedCells[c.y + dy]?.[c.x + dx] ?? false).toBe(false);
      }
    }
  });
});
