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
  /** Part of the far range: painted hazy, behind the land. */
  far?: true;
}

/**
 * The mountains along the two back edges, placed by hand as overlapping groups, each picture once:
 * [art, how far along the edge (0 to 1), how far back in tiles, size]. world_peak_b reads as a flat
 * triangle and world_peak_g.webp is empty, so neither is used.
 */
type Peak = [art: string, along: number, back: number, scale: number];
/** From the station out: flower and rocky peaks, the big ranges, the crater lake, blue peaks farthest back. */
const TOP_RIGHT: Peak[] = [
  ['world_peak_a', 0.14, 6, 1.05],
  // clear of the railway's own mountain, or its flower trees poke out from underneath
  ['world_peak_m', 0.3, 4.4, 0.85],
  ['world_peak_f', 0.46, 5.4, 1.15],
  ['world_peak_k', 0.66, 4.4, 0.9],
  ['world_peak_n', 0.96, 6.8, 1.1],
];
/** From the corner down, after the waterfall: cliffs and rice terraces, tea hill, a small hill. */
const TOP_LEFT: Peak[] = [
  ['world_peak_j', 0.2, 6.8, 1.05],
  ['world_peak_i', 0.31, 5.6, 0.9],
  ['world_peak_c', 0.62, 7.2, 1.15],
  ['world_peak_l', 0.72, 5.8, 0.95],
  ['world_hill', 0.98, 5.6, 0.9],
];
/** The pictures the far range repeats, in turn. */
const FAR = ['world_peak_a', 'world_peak_f', 'world_peak_n', 'world_peak_c', 'world_peak_l'];

/** Noise that changes smoothly over a few tiles, for groves and glades. */
function drift(x: number, y: number, size: number, salt: number): number {
  const [i, j] = [Math.floor(x / size), Math.floor(y / size)];
  const ease = (t: number) => t * t * (3 - 2 * t);
  const [tx, ty] = [ease(x / size - i), ease(y / size - j)];
  const row = (k: number) => noise(i, k, salt) * (1 - tx) + noise(i + 1, k, salt) * tx;
  return row(j) * (1 - ty) + row(j + 1) * ty;
}

/** The big pieces around the map: the volcano in the back corner, the mountains, their forest and the shore. */
export function scenery(shape: IslandShape): Scenery[] {
  const pieces: Scenery[] = [];
  const add = (art: string, x: number, y: number, scale = 1, flip = false) => pieces.push({ art, x, y, scale, flip });
  const lastX = Math.max(...shape.cells.filter((c) => c.kind === 'ground').map((c) => c.x));
  const lastY = Math.max(...shape.cells.filter((c) => c.kind === 'ground').map((c) => c.y));

  add('world_volcano', -8.5, -2.5, 0.9); // far back and off the line: nobody lays a railway into a volcano
  // the line and its station have the top right edge as far as x = 14
  for (const [art, along, back, scale] of TOP_RIGHT) add(art, 19 + (lastX - 24) * along, -back, scale);
  add('world_peak_h', -5, 9, 0.95); // the river starts at its pool
  for (const [art, along, back, scale] of TOP_LEFT) add(art, -back, 9 + (lastY - 14) * along, scale);

  const peaks = pieces.filter((p) => /peak|hill/.test(p.art));
  const tree = (art: string, x: number, y: number, scale: number) => {
    // nothing stands where the waterfall's pool runs out into the river
    if (x > -4.8 && x < 0 && y > 8.8 && y < 12.8) return;
    // or under the mountain at the far end of the line (trainStation.ts draws it over them), in screen pixels
    if (((x - y) * 32 - 727) ** 2 / 210 ** 2 + ((x + y) * 16 - 160) ** 2 / 90 ** 2 < 1) return;
    // or on the railway on its way out of the village
    if (x > 11 && x < 22 && y > -2.8 && y < 0) return;
    // by the station and its hill only the plain trees: the jungle clumps' square flower beds look pasted on there
    const plain = y < 0 && x >= 9 && x < 28 && art.startsWith('world_jungle');
    const kind = plain ? (noise(x, y, 70) > 0.5 ? 'world_pine' : 'world_oak') : art;
    // a big tree here would stand over the station
    if (/oak|pine/.test(kind) && y < 0 && y > -4.5 && x > 1 && x < 13) return;
    add(kind, x, y, scale, noise(x, y, 48) > 0.5);
  };

  // the forest: thin and low by the village, then groves with glades, then deep stands of one kind
  const STEP = 1.55;
  for (let gy = -9.4; gy <= lastY; gy += STEP) {
    for (let gx = -WEST - BEHIND_FALL + 0.6; gx <= lastX; gx += STEP) {
      const x = gx + (noise(gx, gy, 42) - 0.5) * 0.9;
      const y = gy + (noise(gx, gy, 43) - 0.5) * 0.9;
      if ((x >= 0 && y >= 0) || !shape.kindAt(Math.floor(x), Math.floor(y))) continue;
      // tiles out from the village
      const out = Math.max(-x, -y);
      // the station and the river keep their room
      const beyond = y < 0 && x >= 10; // the top right past the station, wooded more thickly
      const edge = y < 0 && x >= 0 ? (beyond ? (x >= 14 ? 0.6 : 2.6) : x >= 1 ? 4.9 : 0.9) : y >= 8.2 ? 3.8 : 0.9;
      if (out < edge) continue;
      // the volcano's face stays in the open (screen offsets from its foot, island.ts)
      const across = (x - y) * 32 + 192;
      const down = (x + y) * 16 + 176;
      if (Math.abs(across) < 250 && down > -250 && down < 90) continue;

      const depth = out - edge + (drift(x, y, 4, 57) - 0.5) * 3;
      const grove = drift(x, y, 3, 58) + (beyond ? 0.28 : 0);
      const size = 0.65 + drift(x, y, 5, 59) * 0.45 + noise(x, y, 44) * 0.3;
      // only low growth in front of a mountain, so its face is seen
      const hides = peaks.some((p) => Math.hypot(p.x - x, p.y - y) < 3.2 && x + y > p.x + p.y);
      if (hides) {
        if (grove > 0.55) tree(CLUMPS[Math.floor(noise(x, y, 13) * CLUMPS.length)], x, y, 0.75);
      } else if (depth < 1.2) {
        if (grove > 0.64) tree(CLUMPS[Math.floor(noise(x, y, 13) * CLUMPS.length)], x, y, 0.8 + noise(x, y, 44) * 0.3);
        else if (noise(x, y, 60) > 0.93) add('world_rock_a', x, y, 0.45);
      } else if (depth < 3.5) {
        if (grove > 0.48) tree(drift(x, y, 3.5, 63) > 0.55 ? CLUMPS[Math.floor(noise(x, y, 13) * CLUMPS.length)] : 'world_oak', x, y, size);
      } else if (grove > 0.3) {
        // the gaps are glades
        tree(drift(x, y, 6, 64) + out * 0.03 > 0.68 ? 'world_pine' : 'world_oak', x, y, size);
      }
    }
  }

  // a ragged fringe along each mountain's foot, or its picture ends in a ruled line on the grass
  for (const peak of peaks) {
    if (peak.art === 'world_peak_h') continue; // the pool opens at its foot
    for (let across = -150; across <= 150; across += 50) {
      const a = across * peak.scale + (noise(across, peak.x, 67) - 0.5) * 30;
      const down = 34 - Math.abs(across) * 0.12 + noise(across, peak.y, 68) * 18;
      const [x, y] = [peak.x + down / 32 + a / 64, peak.y + down / 32 - a / 64];
      tree(noise(x, y, 46) > 0.6 ? CLUMPS[Math.floor(noise(x, y, 13) * CLUMPS.length)] : 'world_oak', x, y, 0.55 + noise(x, y, 44) * 0.3);
    }
  }

  // trees round the volcano's foot, so it rises out of the forest
  for (let drop = -40; drop <= 56; drop += 24) {
    for (let across = -330; across <= 330; across += 60) {
      const sum = (-176 + drop + (noise(across, drop, 62) - 0.5) * 18) / 16;
      const diff = (-192 + across + (noise(across, drop, 61) - 0.5) * 24) / 32;
      const [x, y] = [(sum + diff) / 2, (sum - diff) / 2];
      // only where there is land to stand on
      if (x > -9.8 && y > -9.8) tree(noise(x, y, 46) > 0.5 ? 'world_pine' : 'world_oak', x, y, 0.65 + noise(x, y, 44) * 0.2);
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

  // the far range, just inside the back edges so the land hides its foot; unevenly spaced and sized
  // (the ends of both edges are left bare, or a picture overhangs the land and floats in the sky)
  const range = (from: number, to: number, side: number, place: (at: number) => [number, number]) => {
    for (let at = from, i = side * 2; at <= to; at += 3.5 + noise(i, side, 91) * 3.5, i++) {
      const [x, y] = place(at);
      pieces.push({ art: FAR[i % FAR.length], x, y, scale: 0.75 + noise(i, side, 92) * 0.55, flip: noise(i, side, 93) > 0.5, far: true });
    }
  };
  // three tiles in from the edge: a picture's foot is wide and the edge falls away under it
  range(1, lastX - 6, 0, (at) => [at, -6.8]);
  range(1, lastY - 6, 1, (at) => [3 - westAt(at + 5), at]);
  return pieces;
}
