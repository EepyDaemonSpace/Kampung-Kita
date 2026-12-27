/**
 * Shape for the flat river tiles: grass shores round the water, and what grows on them.
 * Points are given in tile shares (u down-right, v down-left) with z in pixels above the ground.
 */
import type * as Phaser from 'phaser';
import { gridToScreen } from '@/shared/math/isometric';
import { isRoad } from '@/domain/world/surfaces';
import type { TerrainType } from '@/domain/world/types';


const wet = (t: TerrainType | undefined): boolean => t === 'river' || t === 'bridge' || t === 'rail_bridge' || t === 'water';

export interface WaterShape {
  /** Sides with land beside them: nw and ne are seen as walls, sw and se only as an edge. */
  banks: { nw: boolean; ne: boolean; sw: boolean; se: boolean };
  /** Whether the walls run on into the next tile down-left (nw) and down-right (ne). */
  runsOn: { nw: boolean; ne: boolean };
  /** Corners (u, v) where the water turns round a piece of land that only the diagonal touches. */
  notches: Array<[number, number]>;
  /** A bridge's direction, and whether each end comes down to the ground. */
  bridge?: { axis: 'x' | 'y'; rampStart: boolean; rampEnd: boolean };
}

/** What a river or bridge tile looks like, from its four neighbours. */
export function waterShape(terrain: TerrainType[][], x: number, y: number): WaterShape {
  const at = (dx: number, dy: number) => terrain[y + dy]?.[x + dx];
  const banks = { nw: !wet(at(-1, 0)), ne: !wet(at(0, -1)), sw: !wet(at(0, 1)), se: !wet(at(1, 0)) };
  const notches = ([[0, 0], [1, 0], [1, 1], [0, 1]] as Array<[number, number]>).filter(([u, v]) => {
    const [dx, dy] = [u ? 1 : -1, v ? 1 : -1];
    return wet(at(dx, 0)) && wet(at(0, dy)) && !wet(at(dx, dy));
  });
  const shape: WaterShape = { banks, runsOn: { nw: !banks.sw, ne: !banks.se }, notches };
  if (terrain[y][x] !== 'bridge') return shape;
  const axis = isRoad(at(-1, 0)) || isRoad(at(1, 0)) ? 'x' : 'y';
  const [before, after] = axis === 'x' ? [at(-1, 0), at(1, 0)] : [at(0, -1), at(0, 1)];
  return { ...shape, bridge: { axis, rampStart: before !== 'bridge', rampEnd: after !== 'bridge' } };
}

const point = (x: number, y: number, u: number, v: number, z = 0) => {
  const p = gridToScreen(x + u, y + v);
  return { x: p.x, y: p.y - z } as Phaser.Math.Vector2;
};

function fill(g: Phaser.GameObjects.Graphics, colour: number, alpha: number, points: Phaser.Math.Vector2[]): void {
  g.fillStyle(colour, alpha).fillPoints(points, true);
}

function line(g: Phaser.GameObjects.Graphics, width: number, colour: number, alpha: number, points: Phaser.Math.Vector2[]): void {
  g.lineStyle(width, colour, alpha).strokePoints(points, false);
}

/** A side of a tile: nw and ne are the far ones, sw and se the near ones. */
export type Side = keyof WaterShape['banks'];

/** The cells along the Great Bridge's long side that its picture leaves open for the river. */
const ARCH = [2, 3];

interface Plot {
  originX: number;
  originY: number;
  footprint: { width: number; height: number };
  flipped?: boolean;
}

/**
 * The terrain as it is drawn: the river runs right across each Great Bridge, whose picture is see-through there,
 * so the water, banks and movement are the same as the river the player lays.
 */
export function bridgeWater(terrain: TerrainType[][], bridges: Plot[]): TerrainType[][] {
  if (!bridges.length) return terrain;
  const shown = terrain.map((row) => [...row]);
  for (const { originX, originY, footprint, flipped } of bridges) {
    // turned, the long side runs down-left instead of down-right
    for (let across = 0; across < (flipped ? footprint.width : footprint.height); across++) {
      for (const along of ARCH) {
        const [x, y] = flipped ? [originX + across, originY + along] : [originX + along, originY + across];
        if (shown[y]?.[x] !== undefined) shown[y][x] = 'river';
      }
    }
  }
  return shown;
}

/** Which way a river tile's water runs: along the longer reach of water through it. */
export function waterFlow(terrain: TerrainType[][], x: number, y: number): 'x' | 'y' {
  const reach = (dx: number, dy: number) => {
    let cells = 0;
    for (const sign of [-1, 1]) {
      for (let i = 1; i <= 3 && wet(terrain[y + dy * i * sign]?.[x + dx * i * sign]); i++) cells++;
    }
    return cells;
  };
  return reach(0, 1) > reach(1, 0) ? 'y' : 'x';
}

/** How long one streak of light takes to drift across its tile. */
const GLINT_MS = 2600;

/** Short streaks of light drifting downstream on one river tile; `time` is the scene clock. */
export function drawGlints(g: Phaser.GameObjects.Graphics, x: number, y: number, axis: 'x' | 'y', time: number): void {
  for (const k of [0, 1]) {
    const age = (time / GLINT_MS + jitter(x + k * 9.3, y)) % 1;
    const along = age * 0.8;
    const across = 0.25 + 0.25 * k + 0.25 * jitter(y, x + k);
    const at = (a: number) => (axis === 'x' ? point(x, y, a, across) : point(x, y, across, a));
    // fades in, drifts, fades out, so no streak pops at a tile's edge
    line(g, 2, 0xf2feff, 0.75 * Math.sin(age * Math.PI), [at(along), at(along + 0.2)]);
    if (k === 0 && age > 0.4 && age < 0.6) {
      const spark = at(along + 0.1);
      g.fillStyle(0xffffff, 0.9).fillCircle(spark.x, spark.y - 3, 1.6);
    }
  }
}

/** Points along a soft curve from `a` to `c`, pulled toward `b`. */
const curve = (a: [number, number], b: [number, number], c: [number, number]): [number, number][] =>
  Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    const mix = (n: 0 | 1) => (1 - t) ** 2 * a[n] + 2 * (1 - t) * t * b[n] + t ** 2 * c[n];
    return [mix(0), mix(1)];
  });

/** A repeatable 0..1 for one spot of the shore, the same from both tiles that meet there. */
const jitter = (a: number, b: number): number => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

/** The map grass, so a bank's lawn is not seen as a patch of its own. */
const LAWN = 0x7dad32;
type Spot = [number, number];
/** A stretch of shore: points on the water's edge, and the tile edge the land behind each reaches to. */
export interface Shore {
  side: Side | 'corner' | 'notch';
  shore: Spot[];
  edge: Spot[];
}

/** How far from a corner two banks leave their sides to round it off. */
const ROUND = 0.4;
/** How wide the land of a bank is, at one spot of the map's grid lines running down-right (x) or down-left (y). */
const depth = (along: number, line: number, axis: 'x' | 'y') => {
  const [whole, side] = [Math.floor(along), axis === 'x' ? line + 0.5 : line];
  const t = along - whole;
  // it swells gently from one tile's corner to the next: a new value at every step would zigzag
  return 0.08 + 0.07 * (jitter(whole, side) + (jitter(whole + 1, side) - jitter(whole, side)) * t * t * (3 - 2 * t));
};
const lerp = (a: Spot, b: Spot, t: number): Spot => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const steps = Array.from({ length: 9 }, (_, i) => i / 8);

/** The unbroken outline of a water tile's banks, in tile shares; neighbouring tiles meet on the same points. */
export function shoreline(x: number, y: number, { banks, notches }: WaterShape): Shore[] {
  // each side as (along 0..1, how far in) → (u, v), and the sides it meets at its start and end
  const sides: Record<Side, { at: (t: number, d: number) => Spot; axis: 'x' | 'y'; meets: [Side, Side] }> = {
    nw: { at: (t, d) => [d, t], axis: 'y', meets: ['ne', 'sw'] },
    ne: { at: (t, d) => [t, d], axis: 'x', meets: ['nw', 'se'] },
    sw: { at: (t, d) => [t, 1 - d], axis: 'x', meets: ['nw', 'se'] },
    se: { at: (t, d) => [1 - d, t], axis: 'y', meets: ['ne', 'sw'] },
  };
  const inset = (side: Side, t: number): Spot => {
    const { at, axis } = sides[side];
    const [along, line] = axis === 'x' ? [x + t, y + (side === 'sw' ? 1 : 0)] : [y + t, x + (side === 'se' ? 1 : 0)];
    return at(t, depth(along, line, axis));
  };
  const out: Shore[] = [];
  for (const side of ['nw', 'ne', 'sw', 'se'] as const) {
    if (!banks[side]) continue;
    const { at, meets } = sides[side];
    const [from, to] = [banks[meets[0]] ? ROUND : 0, banks[meets[1]] ? 1 - ROUND : 1];
    const along = steps.map((s) => from + (to - from) * s);
    out.push({ side, shore: along.map((t) => inset(side, t)), edge: along.map((t) => at(t, 0)) });
  }
  // two banks that meet: one curve from the first side's end to the second's
  const corners: Array<[Side, number, Side, number, Spot]> = [
    ['nw', ROUND, 'ne', ROUND, [0, 0]],
    ['ne', 1 - ROUND, 'se', ROUND, [1, 0]],
    ['se', 1 - ROUND, 'sw', 1 - ROUND, [1, 1]],
    ['sw', ROUND, 'nw', 1 - ROUND, [0, 1]],
  ];
  for (const [first, a, second, b, corner] of corners) {
    if (!banks[first] || !banks[second]) continue;
    const [start, end] = [inset(first, a), inset(second, b)];
    const upright = first === 'nw' || first === 'se';
    const control: Spot = upright ? [start[0], end[1]] : [end[0], start[1]];
    const [edgeStart, edgeEnd] = [sides[first].at(a, 0), sides[second].at(b, 0)];
    out.push({
      side: 'corner',
      shore: curve(start, control, end),
      edge: steps.map((s) => (s < 0.5 ? lerp(edgeStart, corner, s * 2) : lerp(corner, edgeEnd, s * 2 - 1))),
    });
  }
  for (const [u, v] of notches) {
    const du = depth(y + v, x + u, 'y') * (u ? -1 : 1);
    const dv = depth(x + u, y + v, 'x') * (v ? -1 : 1);
    out.push({ side: 'notch', shore: curve([u, v + dv], [u + du, v + dv], [u + du, v]), edge: steps.map(() => [u, v]) });
  }
  return out;
}

/** The banks of one water tile: lawn up to one smooth earth edge, with a thin line of foam, rounded at corners. */
export function drawBanks(g: Phaser.GameObjects.Graphics, x: number, y: number, shape: WaterShape): void {
  const p = ([u, v]: Spot) => point(x, y, u, v);
  const runs = shoreline(x, y, shape).map((run) => ({
    ...run,
    // a line part of the way from the tile edge (0) to the water (1), or past it
    at: (share: number) => run.shore.map((spot, i) => p(lerp(run.edge[i], spot, share))),
  }));
  const stroke = (points: Phaser.Math.Vector2[], width: number, colour: number) => {
    line(g, width, colour, 1, points);
    // round ends, so one stretch runs into the next without a nick
    g.fillStyle(colour, 1);
    for (const end of [points[0], points[points.length - 1]]) g.fillCircle(end.x, end.y, width / 2);
  };
  // one layer at a time across the whole tile, so no stretch is drawn over another's
  for (const run of runs) fill(g, LAWN, 1, [...run.at(-0.05), ...run.at(1).reverse()]);
  // the far banks show their earth wall going down into the water; the near ones only their edge
  for (const run of runs) {
    const edge = run.at(1);
    const far = run.edge.map(([u, v]) => u === 0 || v === 0);
    const wall = edge.map((spot, i) => ({ x: spot.x, y: spot.y + (far[i] ? 5 : 0) }) as Phaser.Math.Vector2);
    fill(g, 0x8a6232, 1, [...edge, ...wall.slice().reverse()]);
    // foam only along a far wall: under a near edge it would fall on the lawn
    const foot = wall.filter((_, i) => far[i]).map((spot) => ({ x: spot.x, y: spot.y + 2 }) as Phaser.Math.Vector2);
    if (foot.length > 1) line(g, 1.2, 0xe8fbff, 0.55, foot);
  }
  for (const run of runs) stroke(run.at(1), 3.5, 0x8a6232);
  for (const run of runs) stroke(run.at(0.82), 1.6, 0xb8d65a);
}

export interface Accessory {
  kind: 'reeds' | 'rocks' | 'flowers' | 'shrub' | 'blossom' | 'lily';
  u: number;
  v: number;
  /** A repeatable 0..1 that varies one from the next. */
  roll: number;
}

/** What grows along one water tile's banks: the same every time, and most stretches carry something. */
export function accessories(x: number, y: number, shape: WaterShape): Accessory[] {
  return shoreline(x, y, shape).flatMap((run): Accessory[] => {
    if (run.side === 'corner' || run.side === 'notch') return [];
    const n = ['nw', 'ne', 'sw', 'se'].indexOf(run.side);
    const roll = jitter(x * 3.1 + n, y * 5.7 + n);
    // somewhere along the stretch, on the lawn just behind the earth edge
    const i = 2 + Math.floor(jitter(x + n * 1.3, y) * 5);
    const [u, v] = lerp(run.edge[i], run.shore[i], 0.35);
    const kind = (['reeds', 'rocks', 'flowers', 'shrub', 'blossom'] as const)[Math.floor(roll * 6.5)];
    const found: Accessory[] = kind ? [{ kind, u, v, roll: jitter(y + n, x) }] : [];
    if (jitter(y * 2.3 + n, x * 4.1) > 0.8) {
      const [lu, lv] = lerp(run.edge[4], run.shore[4], 2.6);
      found.push({ kind: 'lily', u: lu, v: lv, roll });
    }
    return found;
  });
}

/** The longest bridge there is one picture for; a longer crossing is built from several. */
const SPAN = 4;

export interface BridgeRun {
  x: number;
  y: number;
  axis: 'x' | 'y';
  length: number;
}

/** Each river crossing as whole spans, from its first tile, so one picture is laid across it. */
export function bridgeRuns(terrain: TerrainType[][]): BridgeRun[] {
  const axisAt = (x: number, y: number) => (terrain[y]?.[x] === 'bridge' ? waterShape(terrain, x, y).bridge?.axis : undefined);
  return terrain.flatMap((row, y) =>
    row.flatMap((_, x) => {
      const axis = axisAt(x, y);
      if (!axis) return [];
      const [dx, dy] = axis === 'x' ? [1, 0] : [0, 1];
      // only the first tile of a crossing lays it
      if (axisAt(x - dx, y - dy) === axis) return [];
      let tiles = 1;
      while (axisAt(x + dx * tiles, y + dy * tiles) === axis) tiles++;
      return Array.from({ length: Math.ceil(tiles / SPAN) }, (_, i) => ({ x: x + dx * i * SPAN, y: y + dy * i * SPAN, axis, length: Math.min(SPAN, tiles - i * SPAN) }));
    }),
  );
}
