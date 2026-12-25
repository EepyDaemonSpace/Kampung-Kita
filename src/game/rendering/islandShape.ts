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
  tree: 'deco_tree' | 'deco_tree_banana' | 'deco_tree_bamboo' | 'deco_bush' | 'world_rock_a' | 'world_jungle_a' | 'world_jungle_b' | 'world_jungle_c' | 'world_oak' | 'world_pine' | 'world_boulders';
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

/** Cells of land around the map: a margin behind (west, north) and in front (east, south). */
const WEST = 10;
const NORTH = 10;
const EAST = 4;
const SOUTH = 7;
/** Extra land behind the waterfall, for its forest: this many tiles more, tapering away before this row ends. */
const [BEHIND_FALL, BEHIND_FALL_END] = [6, 17];
const westAt = (y: number) => WEST + Math.min(BEHIND_FALL, Math.max(0, BEHIND_FALL_END - y));

export function islandShape(width: number, height: number): IslandShape {
  // the two outer rows of the map are water in the rules; visually they are beach
  const lastX = width - 3;
  const lastY = height - 3;

  // a plain rectangle of land (in the isometric view, a square with straight edges), wider behind the waterfall
  const kindAt = (x: number, y: number): CellKind | null => {
    if (x < -westAt(y) || y < -NORTH || x > lastX + EAST || y > lastY + SOUTH) return null;
    if (x > lastX || y > lastY) return 'beach';
    return x < 0 || y < 0 ? 'wild' : 'ground';
  };

  const cells: IslandShape['cells'] = [];
  for (let y = -NORTH; y <= lastY + SOUTH; y++) {
    for (let x = -westAt(y); x <= lastX + EAST; x++) cells.push({ x, y, kind: kindAt(x, y) as CellKind });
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

/**
 * The mountains stand shoulder to shoulder along the two back edges, each picture once.
 * world_peak_b is not used: it read as a flat triangle beside the line.
 */
const TOP_RIGHT = ['world_peak_g', 'world_peak_f', 'world_peak_k', 'world_peak_a', 'world_peak_m', 'world_peak_n'];
// from the corner down: the waterfall first, the river starts at its pool
const TOP_LEFT = ['world_peak_h', 'world_peak_i', 'world_peak_j', 'world_peak_l', 'world_peak_c', 'world_hill'];

/** The big pieces around the map: the volcano in the back corner, the mountains, their trees and the shore. */
export function scenery(shape: IslandShape): Scenery[] {
  const pieces: Scenery[] = [];
  const add = (art: string, x: number, y: number, scale = 1, flip = false) => pieces.push({ art, x, y, scale, flip });
  const lastX = Math.max(...shape.cells.filter((c) => c.kind === 'ground').map((c) => c.x));
  const lastY = Math.max(...shape.cells.filter((c) => c.kind === 'ground').map((c) => c.y));

  add('world_volcano', -8.5, -2.5, 0.9); // far back and off the line: nobody lays a railway into a volcano
  // the line and its station have the top right edge as far as x = 14
  const spread = (names: string[], from: number, to: number, place: (at: number) => [number, number]) => {
    names.forEach((art, i) => {
      const [x, y] = place(from + ((to - from) * i) / (names.length - 1));
      add(art, x, y, art === 'world_hill' ? 1 : 0.95);
    });
  };
  spread(TOP_RIGHT, 19, lastX - 5, (at) => [at, -4.5]);
  // all but the waterfall stand further back, so their feet stay out of the river
  spread(TOP_LEFT, 9, lastY - 5, (at) => [at === 9 ? -5 : -6.2, at]);

  // a solid belt of pines and round trees, the mountains standing in it
  const peaks = pieces.filter((p) => /peak|hill/.test(p.art));
  const tree = (x: number, y: number, scale: number) => {
    // nothing stands where the waterfall's pool runs out into the river
    if (x > -4.8 && x < 0 && y > 8.8 && y < 12.8) return;
    // or on the railway on its way out of the village
    if (x > 11 && x < 22 && y > -2.8 && y < 0) return;
    add(noise(x, y, 46) > 0.5 ? 'world_pine' : 'world_oak', x, y, scale * (0.85 + noise(x, y, 44) * 0.35), noise(x, y, 48) > 0.5);
  };
  const belt = (from: number, to: number, rows: number[], place: (at: number, out: number) => [number, number], along: (p: Scenery) => number, side: (p: Scenery) => boolean) => {
    const here = peaks.filter(side).map(along);
    for (let at = from; at <= to; at += 1.1) {
      const hides = here.some((peak) => Math.abs(peak - at) < 3);
      rows.forEach((out, row) => {
        const [x, y] = place(at + noise(at, out, 42) - 0.5, out + noise(at, out, 43) * 0.6);
        // in front of a mountain only low trees stand: they hide its foot and leave the rest to be seen
        if (hides && row < 2) {
          if (row === 0 || noise(at, out, 45) > 0.6) tree(x, y, 0.55);
        } else tree(x, y, 0.85);
      });
    }
  };
  // the station has the first stretch of the top right edge; its hillside starts behind it
  belt(14, lastX, [1.3, 2.5, 4, 5.4, 7, 8.4], (at, out) => [at, -out], (p) => p.x, (p) => p.y < 0);
  belt(1, 14, [4.9, 5.8, 7, 8.4], (at, out) => [at, -out], (p) => p.x, () => false);
  // on the left the river runs between the trees and the village
  belt(1, lastY, [3.8, 4.7, 5.6, 6.5, 7.6], (at, out) => [-out, at], (p) => p.y, (p) => p.x < 0);
  // above the river's start the forest comes right up to the village, or that corner is bare grass
  belt(0.8, 8.2, [0.9, 1.9, 2.8], (at, out) => [-out, at], (p) => p.y, () => false);

  // trees round the volcano's foot, so it rises out of the forest
  for (let drop = -40; drop <= 56; drop += 24) {
    for (let across = -330; across <= 330; across += 40) {
      const sum = (-176 + drop + (noise(across, drop, 62) - 0.5) * 18) / 16;
      const diff = (-192 + across + (noise(across, drop, 61) - 0.5) * 24) / 32;
      const [x, y] = [(sum + diff) / 2, (sum - diff) / 2];
      // only where there is land to stand on
      if (x > -9.8 && y > -9.8) tree(x, y, 0.75);
    }
  }
  // the rows above stop short of the land's two back edges: close them up, out to the edge
  for (let at = -9.4; at <= 14; at += 1.1) {
    for (const out of [-9.4, -8.3, -7.2]) {
      const [along, back] = [at + noise(at, out, 52) * 0.5 - 0.25, out + noise(at, out, 53) * 0.5 - 0.25];
      tree(along, back, 0.85);
      // down the left edge only as far as the waterfall
      if (at <= 8) tree(back, along, 0.85);
    }
  }
  // the forest behind the waterfall, on the extra land there
  for (let x = -WEST - BEHIND_FALL + 0.6; x < -WEST + 0.4; x += 1.1) {
    for (let y = -9.4; y < BEHIND_FALL_END - 1; y += 1.1) {
      const [bx, by] = [x + noise(x, y, 54) * 0.5 - 0.25, y + noise(x, y, 55) * 0.5 - 0.25];
      if (shape.kindAt(Math.floor(bx), Math.floor(by))) tree(bx, by, 0.85);
    }
  }
  // stones along the river's banks
  for (let at = 13; at <= lastY; at += 3 + noise(at, 1, 66) * 4) {
    // on one bank or the other, following the river's bends (island.ts)
    add('world_boulders', Math.min(-0.1, -1.6 + Math.sin(at * 0.45) * 0.35 + (noise(at, 2, 66) > 0.5 ? 1.4 : -1.4)), at, 0.25 + noise(at, 3, 66) * 0.15, noise(at, 4, 66) > 0.5);
  }

  // trees along the lower right edge
  for (let at = 0; at <= lastY; at += 1.3) add('world_oak', lastX + 1.5 + noise(at, 2, 49) * 1.5, at, 0.7 + noise(at, 3, 49) * 0.35);
  // boulders here and there on the sand
  for (let at = -3; at <= lastX + 2; at += 4 + noise(at, 5, 50) * 4) {
    add('world_boulders', at, lastY + 2.5 + noise(at, 6, 50) * 3, 0.35 + noise(at, 7, 50) * 0.3, noise(at, 8, 50) > 0.5);
  }
  return pieces;
}
