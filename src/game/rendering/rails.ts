/** The player's track: drawn from its tiles (straights and corners), and the little train that shuttles on it. */
import type * as Phaser from 'phaser';
import metrics from '@/assets/gen/train.json';
import { ECONOMY } from '@/data/balance/economy';
import { soundEngine } from '@/game/audio/soundEngine';
import { isRail } from '@/domain/world/surfaces';
import { railPath, stationsOf, trainAt, type Cell } from '@/domain/world/rail';
import type { WorldState } from '@/domain/world/types';
import { gridToScreen } from '@/shared/math/isometric';

type Point = [number, number];

/** How long the whistle, chugging and tune last: it starts on leaving a platform, or this long before arriving. */
const CALL_SECONDS = 4.2;
/** Milliseconds between two beats of the wheels on the open line. */
const CHUG_MS = 220;

/** The middle line of one tile's track, in tile coordinates: edge to edge, bent through the middle at a corner. */
function centreLine(world: WorldState, x: number, y: number): Point[] {
  const near = [[1, 0], [0, 1], [-1, 0], [0, -1]].filter(([dx, dy]) => isRail(world.terrain[y + dy]?.[x + dx]));
  // a loose end runs straight on; a lone tile lies along the platform
  const [a, b = [-a[0], -a[1]]] = near.length ? near : [stationsOf(world)[0]?.flipped ? [1, 0] : [0, 1]];
  const centre: Point = [x + 0.5, y + 0.5];
  const from: Point = [centre[0] + a[0] / 2, centre[1] + a[1] / 2];
  const to: Point = [centre[0] + b[0] / 2, centre[1] + b[1] / 2];
  return Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    const mix = (k: 0 | 1) => (1 - t) ** 2 * from[k] + 2 * t * (1 - t) * centre[k] + t ** 2 * to[k];
    return [mix(0), mix(1)];
  });
}

/** The point `d` tiles along the drawn track (0 is the middle of the first tile), and the way it runs there. */
function onTrack(world: WorldState, path: Cell[], d: number): { x: number; y: number; dx: number; dy: number } {
  const k = Math.max(0, Math.min(Math.floor(d + 0.5), path.length - 1));
  const line = centreLine(world, path[k].x, path[k].y);
  // turned so that it runs outwards, from the tile behind towards the tile ahead
  const [other, end] = k > 0 ? [path[k - 1], line[0]] : [path[1], line[line.length - 1]];
  const [far, near] = [end, end === line[0] ? line[line.length - 1] : line[0]].map((p) => Math.hypot(p[0] - other.x - 0.5, p[1] - other.y - 0.5));
  if (far > near) line.reverse();
  const u = Math.max(0, Math.min(d + 0.5 - k, 1)) * (line.length - 1);
  const i = Math.min(Math.floor(u), line.length - 2);
  const [a, b] = [line[i], line[i + 1]];
  return { x: a[0] + (b[0] - a[0]) * (u - i), y: a[1] + (b[1] - a[1]) * (u - i), dx: b[0] - a[0], dy: b[1] - a[1] };
}

/** Gravel, wooden sleepers and two outlined rails over every `rail` tile. */
export function drawRails(g: Phaser.GameObjects.Graphics, world: WorldState): void {
  const tiles = world.terrain.flatMap((row, y) => row.flatMap((t, x) => (isRail(t) ? [{ line: centreLine(world, x, y), wet: t === 'rail_bridge' }] : [])));
  const beside = (line: Point[], i: number, off: number): Phaser.Math.Vector2 => {
    const [p, q] = [line[Math.max(0, i - 1)], line[Math.min(line.length - 1, i + 1)]];
    const n = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const at = gridToScreen(line[i][0] - ((q[1] - p[1]) / n) * off, line[i][1] + ((q[0] - p[0]) / n) * off);
    return at as Phaser.Math.Vector2;
  };
  const stroke = (line: Point[], off: number, width: number, colour: number) => {
    g.lineStyle(width, colour).strokePoints(line.map((_, i) => beside(line, i, off)));
  };
  const lines = tiles.map((tile) => tile.line);
  const deck = (line: Point[]) => [...line.map((_, i) => beside(line, i, 0.42)), ...line.map((_, i) => beside(line, i, -0.42)).reverse()];
  // over the river a wooden trestle: its sides and legs hang below the deck, down to the water
  for (const { line, wet } of tiles) {
    if (!wet) continue;
    for (const off of [0.42, -0.42]) {
      const edge = line.map((_, i) => beside(line, i, off));
      for (const i of [1, 7]) g.lineStyle(5, 0x3a2414).lineBetween(edge[i].x, edge[i].y, edge[i].x, edge[i].y + 11);
      g.fillStyle(0x6b4226).fillPoints([...edge, ...edge.map((p) => ({ x: p.x, y: p.y + 6 }) as Phaser.Math.Vector2).reverse()], true);
    }
  }
  // every layer over all tiles before the next, so the joins do not show
  for (const { line, wet } of tiles) g.fillStyle(wet ? 0x8a5a30 : 0x9a8468).fillPoints(deck(line), true);
  for (const line of lines) {
    for (const i of [1, 3, 5, 7]) {
      const [a, b] = [beside(line, i, 0.35), beside(line, i, -0.35)];
      g.lineStyle(5, 0x3a2414).lineBetween(a.x, a.y, b.x, b.y);
      g.lineStyle(3, 0xa86c3a).lineBetween(a.x, a.y, b.x, b.y);
    }
  }
  for (const off of [0.22, -0.22]) {
    for (const line of lines) stroke(line, off, 4, 0x32221a);
    for (const line of lines) stroke(line, off, 1.6, 0xd5d8de);
  }
}

/** A locomotive and a coach going out along the track and home again, always facing the way they go. Decoration only. */
export class LocalTrain {
  private path: Cell[] = [];
  private world?: WorldState;
  private cars: Phaser.GameObjects.Image[] = [];
  private puffs?: Phaser.GameObjects.Particles.ParticleEmitter;
  private steam?: Phaser.GameObjects.Particles.ParticleEmitter;
  private call: 'out' | 'in' | null = null;
  private callEnds = 0;
  private beat = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly depth: number,
  ) {}

  setWorld(world: WorldState): void {
    this.world = world;
    this.path = railPath(world);
    this.update(0);
  }

  update(timeMs: number): void {
    const cfg = ECONOMY.localTrain;
    const run = this.path.length - 1 - cfg.gap;
    const keys = ['veh_station_loco', 'veh_station_loco_back', 'veh_station_coach'] as const;
    const ready = run > 0 && keys.every((key) => this.scene.textures.exists(key));
    if (ready && !this.cars.length) {
      this.cars = [this.scene.add.image(0, 0, keys[0]), this.scene.add.image(0, 0, keys[2])];
      this.puffs = this.scene.add.particles(0, 0, 'kk_puff', { speedY: { min: -30, max: -18 }, speedX: { min: -5, max: 6 }, scale: { start: 0.5, end: 1.4 }, alpha: { start: 0.85, end: 0 }, lifespan: 1500, frequency: 260, tint: 0xf4f1ea });
      this.steam = this.scene.add.particles(0, 0, 'kk_puff', { speedX: { min: -46, max: 46 }, speedY: { min: -18, max: 8 }, scale: { start: 0.5, end: 1.5 }, alpha: { start: 0.8, end: 0 }, lifespan: 800, emitting: false });
    }
    for (const car of this.cars) car.setVisible(ready);
    if (this.puffs) this.puffs.emitting = ready && timeMs > 0;
    if (!ready) return;

    const { head, back } = trainAt(run, timeMs, cfg);
    // the locomotive leads: the far end on the way out, the platform end on the way home
    const places = [head + cfg.gap, head].map((d) => {
      const at = onTrack(this.world!, this.path, d);
      // on a corner the art takes whichever axis the track leans to
      const alongY = Math.abs(at.dy) > Math.abs(at.dx);
      const way = back ? -1 : 1;
      return { x: at.x, y: at.y, dx: alongY ? 0 : Math.sign(at.dx) * way, dy: alongY ? Math.sign(at.dy) * way : 0 };
    });
    if (back) places.reverse();
    const moving = timeMs > 0 && head > 0 && head < run;
    this.cars.forEach((car, n) => {
      const { x, y, dx, dy } = places[n];
      // up the screen shows the rear; the art runs along x, mirrored for y. The coach is the same both ways
      const key = n ? keys[2] : dx + dy < 0 ? keys[1] : keys[0];
      const m = metrics[key];
      const at = gridToScreen(x, y);
      car.setTexture(key).setOrigin(m.originX, m.originY).setDisplaySize(m.width * cfg.scale, m.height * cfg.scale);
      // the cars rattle on the rails while they roll
      const rattle = moving ? Math.abs(Math.sin((head + n) * 9)) * 1.4 : 0;
      car.setPosition(at.x, at.y - rattle).setFlipX(dy !== 0).setDepth(this.depth + x + y);
    });
    const loco = this.cars[0];
    const rear = loco.texture.key === 'veh_station_loco_back';
    this.puffs!.setPosition(loco.x + (loco.flipX ? -1 : 1) * (rear ? -32 : 29) * cfg.scale, loco.y - (rear ? 66 : 40) * cfg.scale).setDepth(loco.depth + 0.5);
    this.puffs!.frequency = moving ? 110 : 700;

    // a redraw (time 0) says nothing about the trip, so it leaves the call as it was
    if (!timeMs) return;
    const call = !moving ? null : !back ? 'out' : head <= CALL_SECONDS * cfg.speed ? 'in' : null;
    // heard only when the train can be seen
    const seen = this.scene.cameras.main.worldView.contains(loco.x, loco.y);
    if (call && call !== this.call && seen) {
      soundEngine.trainRun(call === 'out', CALL_SECONDS);
      this.callEnds = timeMs + CALL_SECONDS * 1000;
      if (call === 'out') this.steam!.setDepth(loco.depth + 0.6).setPosition(loco.x, loco.y - 8).explode(16);
    }
    this.call = call;
    // the call has its own chugging; between calls the wheels carry on by themselves
    const beat = Math.floor(timeMs / CHUG_MS);
    if (moving && seen && timeMs >= this.callEnds && beat !== this.beat) soundEngine.trainChug(beat);
    this.beat = beat;
  }
}
