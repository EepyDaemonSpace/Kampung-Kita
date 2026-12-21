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

  it('is the same every time and ends in open sea', () => {
    expect(islandShape(world.width, world.height).cells).toEqual(shape.cells);
    expect(shape.kindAt(-20, -20)).toBeNull();
  });

  it('is a clean rectangle, wider than deep: every side of the land runs straight', () => {
    const reach = (step: [number, number], from: [number, number]) => {
      let n = 0;
      while (shape.kindAt(from[0] + step[0] * n, from[1] + step[1] * n)) n++;
      return n;
    };
    const lastX = world.width - 3;
    const lastY = world.height - 3;
    expect(lastX).toBeGreaterThan(lastY);
    for (const [length, side] of [
      [lastY, (i: number) => reach([-1, 0], [0, i])],
      [lastX, (i: number) => reach([0, -1], [i, 0])],
      [lastY, (i: number) => reach([1, 0], [lastX, i])],
      [lastX, (i: number) => reach([0, 1], [i, lastY])],
    ] as const) {
      expect(new Set(Array.from({ length: length + 1 }, (_, i) => side(i))).size).toBe(1);
    }
  });

  it('has highland behind, beach in front, and a row of mountains along both top sides', () => {
    expect(shape.kindAt(-3, 20)).toBe('wild');
    expect(shape.kindAt(20, -3)).toBe('wild');
    expect(shape.kindAt(world.width, 20)).toBe('beach');
    expect(shape.kindAt(20, world.height)).toBe('beach');
    const peaks = scenery(shape).filter((p) => p.art.startsWith('world_peak'));
    expect(peaks.filter((p) => p.x < 0 && p.y > 0).length).toBeGreaterThanOrEqual(10); // top left
    expect(peaks.filter((p) => p.y < 0 && p.x > 0).length).toBeGreaterThanOrEqual(10); // top right
    expect(scenery(shape).some((p) => p.art.startsWith('world_cliff'))).toBe(false);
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

  it('stands one volcano, rocks and palms on the shore, and boats out at sea', () => {
    const pieces = scenery(shape);
    expect(pieces.filter((p) => p.art === 'world_volcano')).toHaveLength(1);
    expect(pieces.filter((p) => p.art === 'world_jukung')).toHaveLength(2);
    expect(pieces.filter((p) => p.art.startsWith('world_rock')).length).toBeGreaterThan(10);
    expect(pieces.filter((p) => p.art === 'world_palm_beach').length).toBeGreaterThan(10);
    for (const p of pieces) {
      const under = shape.kindAt(Math.floor(p.x), Math.floor(p.y));
      if (p.art === 'world_jukung') expect(under).toBeNull();
      // sea rocks stand in the water; everything else is on the land around the map
      else if (p.art !== 'world_volcano' && !p.art.startsWith('world_rock')) expect(under === 'beach' || under === 'wild').toBe(true);
    }
    expect(scenery(shape)).toEqual(pieces);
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
