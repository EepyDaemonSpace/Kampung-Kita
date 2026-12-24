/**
 * The island's outline and forest, worked out from the map size alone. Presentation only:
 * placement and save data still use the flat grid. Pure and deterministic.
 */
import { isRoad } from '@/domain/world/surfaces';
import { patchType, type PatchType } from '@/domain/forest/logging';
import type { WorldState } from '@/domain/world/types';

/** `ground` is the buildable map, `wild` decorative jungle around it, `beach` the shore. */
export type CellKind = 'ground' | 'wild' | 'beach';

export interface IslandShape {
  cells: Array<{ x: number; y: number; kind: CellKind }>;
  kindAt: (x: number, y: number) => CellKind | null;
}

export interface ForestSpot {
  x: number;
  y: number;
  tree: 'deco_tree' | 'deco_tree_banana' | 'deco_tree_bamboo' | 'deco_bush' | 'world_rock_a' | 'world_jungle_a' | 'world_jungle_b' | 'world_jungle_c';
  /** Offset within the tile, in tiles. */
  dx: number;
  dy: number;
  scale: number;
}

/** A repeatable value in [0, 1) for a coordinate. */
export function noise(x: number, y: number, salt = 0): number {
  const v = Math.sin(x * 127.1 + y * 311.7 + salt * 74.7) * 43758.5453;
  return v - Math.floor(v);
}

/** Noise that changes gently along a coastline. */
function ripple(along: number, salt: number): number {
  const i = Math.floor(along / 3);
  const f = along / 3 - i;
  return noise(i, salt) * (1 - f) + noise(i + 1, salt) * f;
}

/** Cells of scenery around the map: highland behind (west, north), shore in front (east, south). */
const WEST = 8;
const NORTH = 8;
const EAST = 4;
const SOUTH = 7;

export function islandShape(width: number, height: number): IslandShape {
  // the two outer rows of the map are water in the rules; visually they are beach
  const lastX = width - 3;
  const lastY = height - 3;

  // a plain rectangle of land: in the isometric view, a square with straight edges
  const kindAt = (x: number, y: number): CellKind | null => {
    if (x < -WEST || y < -NORTH || x > lastX + EAST || y > lastY + SOUTH) return null;
    if (x > lastX || y > lastY) return 'beach';
    return x < 0 || y < 0 ? 'wild' : 'ground';
  };

  const cells: IslandShape['cells'] = [];
  for (let y = -NORTH; y <= lastY + SOUTH; y++) {
    for (let x = -WEST; x <= lastX + EAST; x++) cells.push({ x, y, kind: kindAt(x, y) as CellKind });
  }
  return { cells, kindAt };
}

const TREES: ForestSpot['tree'][] = ['deco_tree_banana', 'deco_tree', 'deco_tree', 'deco_bush'];
const CLUMPS = ['world_jungle_a', 'world_jungle_b', 'world_jungle_c'] as const;

function spot(x: number, y: number): ForestSpot {
  return {
    x,
    y,
    tree: TREES[Math.floor(noise(x, y, 6) * TREES.length)],
    dx: (noise(x, y, 7) - 0.5) * 0.5,
    dy: (noise(x, y, 8) - 0.5) * 0.5,
    scale: 0.75 + noise(x, y, 9) * 0.55,
  };
}

/** Two tiles or more from any open land, so tall growth never leans over the town. */
function deep(world: WorldState, x: number, y: number): boolean {
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) if (world.unlockedCells[y + dy]?.[x + dx]) return false;
  }
  return true;
}

/** Whether a patch lies within a few tiles of open land. Worked out once per patch. */
function nearLand(world: WorldState): (px: number, py: number) => boolean {
  const seen = new Map<number, boolean>();
  return (px, py) => {
    const key = py * 1000 + px;
    let near = seen.get(key);
    if (near === undefined) {
      near = false;
      for (let y = py * 2 - 5; y <= py * 2 + 6 && !near; y++) {
        for (let x = px * 2 - 5; x <= px * 2 + 6 && !near; x++) near = Boolean(world.unlockedCells[y]?.[x]);
      }
      seen.set(key, near);
    }
    return near;
  };
}

/** What stands on one tile of a patch of this kind; some tiles stay bare. */
function patchSpot(type: PatchType, x: number, y: number): ForestSpot | null {
  const corner = x % 2 === 0 && y % 2 === 0;
  const at = { ...spot(x, y), dx: 0, dy: 0 };
  if (type === 'pohon_tua') return corner ? { ...at, tree: 'world_jungle_a', dx: 0.5, dy: 0.5, scale: 1.1 } : null;
  if (type === 'batu') return (x + y) % 2 === 0 ? { ...at, tree: 'world_rock_a', scale: 0.8 } : null;
  if (x % 2 === 1 && y % 2 === 1) return null;
  if (type === 'bambu') return { ...at, tree: 'deco_tree_bamboo', scale: 0.95 };
  if (type === 'semak') return { ...at, tree: 'deco_bush', scale: 1 };
  return { ...at, tree: noise(x, y, 6) > 0.5 ? 'deco_tree' : 'deco_tree_banana', scale: 1 };
}

/** Trees over every locked tile but paths and water, so new land is won from the forest. */
export function forestSpots(world: WorldState, seed?: number): ForestSpot[] {
  const spots: ForestSpot[] = [];
  const near = seed === undefined ? () => false : nearLand(world);
  for (let y = 0; y < world.height; y++) {
    for (let x = 0; x < world.width; x++) {
      const terrain = world.terrain[y][x];
      if (world.unlockedCells[y][x] || terrain === 'water' || terrain === 'river' || isRoad(terrain)) continue;
      // beside the town every patch shows its kind, so the player can choose what to log
      if (seed !== undefined && near(x >> 1, y >> 1)) {
        const shown = patchSpot(patchType(seed, x >> 1, y >> 1), x, y);
        if (shown) spots.push(shown);
        continue;
      }
      // thick groves and open glades, so the canopy is not one flat carpet
      // deep in the forest one big clump per other tile reads better than a carpet of small trees
      if (deep(world, x, y)) {
        // one per 2x2 block, in a random corner of it, so no rows show
        const bx = x >> 1;
        const by = y >> 1;
        if ((x & 1) !== Math.floor(noise(bx, by, 17) * 2) || (y & 1) !== Math.floor(noise(bx, by, 18) * 2)) continue;
        spots.push({ ...spot(x, y), tree: CLUMPS[Math.floor(noise(x, y, 13) * CLUMPS.length)], scale: 0.8 + noise(x, y, 9) * 0.35 });
      } else if (noise(x, y, 5) <= 0.3 + ripple(x + y * 0.7, 12) * 0.5) {
        spots.push(spot(x, y));
      }
    }
  }
  return spots;
}

export interface Scenery {
  art: string;
  /** Position in tiles; the art's foot stands here. */
  x: number;
  y: number;
  scale: number;
  flip: boolean;
}

// neighbours are never the same picture, and the two edges start at different ones
const NEAR_PEAKS = ['world_peak_c', 'world_peak_b', 'world_peak_d', 'world_peak_a', 'world_peak_e'];

/** The big pieces around the map: mountains, volcano, shore rocks and palms, a hut and two boats. */
export function scenery(shape: IslandShape): Scenery[] {
  const pieces: Scenery[] = [];
  const add = (art: string, x: number, y: number, scale = 1, flip = false) => pieces.push({ art, x, y, scale, flip });
  const lastX = Math.max(...shape.cells.filter((c) => c.kind === 'ground').map((c) => c.x));
  const lastY = Math.max(...shape.cells.filter((c) => c.kind === 'ground').map((c) => c.y));

  // the far sides: two ranges behind each top edge, a distant one and a nearer one of different mountains
  for (const [length, place, start] of [
    [lastX, (at: number, back: number) => [at, back], 0],
    [lastY, (at: number, back: number) => [back, at], 3],
  ] as const) {
    for (let at = 1, i = 0; at <= length; at += 6, i++) {
      const [x, y] = place(at + 2, -6);
      add(i % 2 ? 'world_peak_f' : 'world_peak_a', x, y, 1.25 + noise(x, y, 30) * 0.3, noise(x, y, 31) > 0.5);
    }
    for (let at = 3, i = start; at <= length + 2; i++) {
      const [x, y] = place(at, -2.5 - noise(at, start, 37));
      add(NEAR_PEAKS[i % NEAR_PEAKS.length], x, y, 0.85 + noise(x, y, 30) * 0.3, noise(x, y, 31) > 0.5);
      at += 4 + noise(at, start, 38) * 2;
    }
  }

  add('world_volcano', -4.5, -4.5);
  // the near side: palms and rocks on the sand, rocks in the surf, a fisher's hut and two boats
  for (const c of shape.cells.filter((cell) => cell.kind === 'beach')) {
    const roll = noise(c.x, c.y, 32);
    const flip = noise(c.x, c.y, 33) > 0.5;
    if (roll > 0.95) add(flip ? 'world_rock_a' : 'world_rock_b', c.x + 0.5, c.y + 0.5, 0.6 + noise(c.x, c.y, 34) * 0.6, flip);
    else if (roll < 0.05) add('world_palm_beach', c.x + 0.5, c.y + 0.5, 0.8 + noise(c.x, c.y, 34) * 0.4, flip);
  }
  for (let at = 4; at <= lastY; at += 9) add('world_rock_b', lastX + EAST + 2.5, at, 0.9 + noise(at, 3, 35) * 0.5, noise(at, 4, 36) > 0.5);
  add('world_hut', lastX + 2.5, Math.round(lastY * 0.4));
  add('world_jukung', lastX + EAST + 10, Math.round(lastY * 0.25));
  add('world_jukung', Math.round(lastX * 0.3), lastY + SOUTH + 9, 0.85, true);
  return pieces;
}
