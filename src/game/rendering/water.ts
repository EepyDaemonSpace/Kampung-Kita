/**
 * Height for the flat river tiles: soil banks dropping to the water, and a bridge raised over it on piles.
 * Points are given in tile shares (u down-right, v down-left) with z in pixels above the ground.
 */
import type * as Phaser from 'phaser';
import { gridToScreen } from '@/shared/math/isometric';
import { isRoad } from '@/domain/world/surfaces';
import type { TerrainType } from '@/domain/world/types';

/** How far the water lies below the ground. */
const DEPTH_PX = 9;
/** The same drop as a step along both tile axes. */
const DROP = DEPTH_PX / 32;
/** How high a bridge deck stands, and the two sides of the deck across its tile. */
const DECK_PX = 7;
const [FAR, NEAR] = [0.16, 0.84];

const wet = (t: TerrainType | undefined): boolean => t === 'river' || t === 'bridge' || t === 'water';

export interface WaterShape {
  /** Sides with land beside them: nw and ne are seen as walls, sw and se only as an edge. */
  banks: { nw: boolean; ne: boolean; sw: boolean; se: boolean };
  /** Whether the walls run on into the next tile down-left (nw) and down-right (ne). */
  runsOn: { nw: boolean; ne: boolean };
  /** A bridge's direction, and whether each end comes down to the ground. */
  bridge?: { axis: 'x' | 'y'; rampStart: boolean; rampEnd: boolean };
}

/** What a river or bridge tile looks like, from its four neighbours. */
export function waterShape(terrain: TerrainType[][], x: number, y: number): WaterShape {
  const at = (dx: number, dy: number) => terrain[y + dy]?.[x + dx];
  const banks = { nw: !wet(at(-1, 0)), ne: !wet(at(0, -1)), sw: !wet(at(0, 1)), se: !wet(at(1, 0)) };
  const shape: WaterShape = { banks, runsOn: { nw: !banks.sw, ne: !banks.se } };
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

/** The banks of one water tile. */
export function drawBanks(g: Phaser.GameObjects.Graphics, x: number, y: number, { banks, runsOn }: WaterShape): void {
  const p = (u: number, v: number) => point(x, y, u, v);
  for (const side of ['nw', 'ne'] as const) {
    if (!banks[side]) continue;
    const flip = (u: number, v: number) => (side === 'nw' ? p(u, v) : p(v, u));
    const reach = runsOn[side] ? 1 + DROP : 1;
    const [top0, top1] = [flip(0, 0), flip(0, 1)];
    // the water darkens under the bank, then the soil wall with its grass lip and a line of foam at the foot
    fill(g, 0x06384a, 0.3, [flip(DROP, DROP), flip(DROP, reach), flip(DROP * 2.1, reach), flip(DROP * 2.1, DROP * 2.1)]);
    fill(g, side === 'nw' ? 0x9a6432 : 0x7f5028, 1, [top0, top1, flip(DROP, reach), flip(DROP, DROP)]);
    fill(g, 0x4e2f16, 0.55, [flip(DROP * 0.6, DROP * 0.6), flip(DROP * 0.6, runsOn[side] ? 1 + DROP * 0.6 : 1), flip(DROP, reach), flip(DROP, DROP)]);
    line(g, 1.2, 0xe8fbff, 0.8, [flip(DROP, DROP), flip(DROP, reach)]);
    line(g, 2.5, 0x5f8f22, 1, [top0, top1]);
  }
  for (const side of ['sw', 'se'] as const) {
    if (!banks[side]) continue;
    const flip = (u: number, v: number) => (side === 'se' ? p(u, v) : p(v, u));
    line(g, 1.2, 0xe8fbff, 0.7, [flip(0.9, 0.06), flip(0.9, 0.94)]);
    line(g, 2.5, 0x6b4220, 1, [flip(0.97, 0.02), flip(0.97, 0.98)]);
    line(g, 2, 0x9ccf45, 1, [flip(1, 0), flip(1, 1)]);
  }
}

/** One tile of bridge: the deck and its far rail go on `deck`, the near rail on `front`, above whoever crosses. */
export function drawBridge(deck: Phaser.GameObjects.Graphics, front: Phaser.GameObjects.Graphics, x: number, y: number, bridge: NonNullable<WaterShape['bridge']>): void {
  const { axis, rampStart, rampEnd } = bridge;
  const p = (along: number, across: number, z: number) => (axis === 'x' ? point(x, y, along, across, z) : point(x, y, across, along, z));
  const height = (a: number) => DECK_PX * Math.min(1, rampStart ? a / 0.3 : 1, rampEnd ? (1 - a) / 0.3 : 1);
  const profile = [0, 0.3, 0.7, 1];
  const edge = (across: number, lift = 0) => profile.map((a) => p(a, across, height(a) + lift));

  // shadow on the water, and the piles that carry the deck
  fill(deck, 0x06384a, 0.35, [p(0, FAR, -DEPTH_PX), p(1, FAR, -DEPTH_PX), p(1, NEAR + 0.12, -DEPTH_PX), p(0, NEAR + 0.12, -DEPTH_PX)]);
  for (const a of [0.3, 0.7]) line(deck, 4, 0x4a2a12, 1, [p(a, NEAR - 0.04, height(a)), p(a, NEAR - 0.04, -DEPTH_PX)]);
  fill(deck, 0x7a4a24, 1, [...edge(NEAR), ...edge(NEAR, -4).reverse()]);
  fill(deck, 0xd98a3d, 1, [...edge(FAR), ...edge(NEAR).reverse()]);
  for (let a = 0.125; a < 1; a += 0.125) line(deck, 1, 0x8a4f22, 0.9, [p(a, FAR, height(a)), p(a, NEAR, height(a))]);
  line(deck, 1.2, 0x3a2412, 1, [...edge(NEAR, -4)]);
  line(deck, 1.2, 0x3a2412, 1, [...edge(NEAR)]);

  for (const [g, across] of [[deck, FAR], [front, NEAR]] as const) {
    for (const a of [0.08, 0.5, 0.92]) {
      line(g, 3.5, 0x3a2412, 1, [p(a, across, height(a)), p(a, across, height(a) + 10)]);
      line(g, 1.8, 0xb5732f, 1, [p(a, across, height(a)), p(a, across, height(a) + 9)]);
    }
    line(g, 3.5, 0x3a2412, 1, edge(across, 9));
    line(g, 1.8, 0xe2a052, 1, edge(across, 9));
  }
}
