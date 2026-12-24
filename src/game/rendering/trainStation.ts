/**
 * The train on the map: a railway along the far edge of the village, filled by tapping the bubble over
 * each wagon. It only shows state and sends commands; the orders themselves live in domain/kereta.
 */
import * as Phaser from 'phaser';
import type { GameController } from '@/application/controllers/gameController';
import metrics from '@/assets/gen/train.json';
import { ECONOMY } from '@/data/balance/economy';
import { t } from '@/data/localization/strings';
import { getItemCount } from '@/domain/inventory/inventory';
import type { TrainState } from '@/domain/kereta/kereta';
import { formatTime } from '@/shared/formatTime';
import { gridToScreen } from '@/shared/math/isometric';
import { noise } from './islandShape';
import { useGameStore } from '@/ui/stores/useGameStore';

export type TrainPhase = 'none' | 'loading' | 'away' | 'back';

/** Where the trip stands: being filled, out on the line, or home with cargo to unload. */
export const trainPhase = (train: TrainState | null, nowMs: number): TrainPhase =>
  !train ? 'none' : train.returnsAt === null ? 'loading' : nowMs < train.returnsAt ? 'away' : 'back';

/** The track's row, just outside the buildable map, and where the locomotive stops on it. */
const TRACK = -1.5;
const STOP = 7.8;
/** The two tunnel mouths the line runs between. */
const [FROM, TO] = [-1, 13];
/** Distance behind the locomotive of each wagon, in tiles. */
const wagonAt = (i: number) => 2.15 + i * 1.85;
/** Far enough along that the last wagon is inside the right-hand tunnel. */
const GONE = TO + 1 - STOP + wagonAt(2);
const RAIL_DEPTH = -4;
/** Pictures the land under the line is made of; the jungle ones come last so they can be picked by number. */
const LAND = ['world_peak_a', 'world_peak_b', 'world_jungle_a', 'world_jungle_b', 'world_jungle_c', 'world_rock_a', 'ground_grass_a', 'ground_grass_b'];
/** The near tunnel hides what has gone in, so it lies over the cars; the far one lies under them. */
const [FAR_TUNNEL, NEAR_TUNNEL] = [RAIL_DEPTH + 0.5, RAIL_DEPTH + 2];
const BUBBLE_DEPTH = 1_000_000;

interface Hit {
  x: number;
  y: number;
  radius: number;
  run: () => void;
}

const at = (gx: number, gy: number, z = 0) => {
  const p = gridToScreen(gx, gy);
  return { x: p.x, y: p.y - z } as Phaser.Math.Vector2;
};

export class TrainStation {
  private readonly track: Phaser.GameObjects.Graphics;
  private cars: Phaser.GameObjects.Image[] = [];
  private tunnels: Phaser.GameObjects.Image[] = [];
  private ground: Phaser.GameObjects.Image[] = [];
  private labels: Phaser.GameObjects.GameObject[] = [];
  private hits: Hit[] = [];
  private shown = '';
  private phase: TrainPhase | null = null;
  private moving?: Phaser.Tweens.Tween;
  /** How far the locomotive is from its stop. */
  private readonly ride = { offset: 0 };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly controller: GameController,
  ) {
    this.track = scene.add.graphics().setDepth(RAIL_DEPTH);
    this.drawTrack();
  }

  /** Brings the picture up to date; a change of phase drives the train in or out. */
  render(): void {
    const state = this.controller.getState();
    const phase = trainPhase(state.train, state.lastSimAt);
    this.track.setVisible(phase !== 'none');
    // the pictures of the land arrive after the scene is built
    if (!this.ground.length && LAND.every((key) => this.scene.textures.exists(key))) this.ground = this.layGround();
    for (const piece of this.ground) piece.setVisible(phase !== 'none');
    this.makeTunnels();
    for (const tunnel of this.tunnels) tunnel.setVisible(phase !== 'none');
    this.makeCars(state.train?.wagons.length ?? 0);
    if (phase !== this.phase) {
      const before = this.phase;
      this.phase = phase;
      // the first look shows things as they are; only a change seen happening is animated
      if (before === 'loading' && phase === 'away') this.drive(0, GONE, 'Sine.easeIn');
      else if (before === 'away' && phase !== 'away') this.drive(FROM - 1 - STOP, 0, 'Sine.easeOut');
      else {
        this.moving?.stop();
        this.moving = undefined;
        this.ride.offset = phase === 'away' ? GONE : 0;
      }
    }
    this.place();
    this.label();
  }

  /** A tap on a bubble; true when it was one. */
  tap(point: { x: number; y: number }): boolean {
    const hit = this.hits.find((h) => Math.hypot(point.x - h.x, point.y - h.y) <= h.radius);
    hit?.run();
    return Boolean(hit);
  }

  private drive(from: number, to: number, ease: string): void {
    this.moving?.stop();
    this.ride.offset = from;
    if (useGameStore.getState().reducedMotion) {
      this.ride.offset = to;
      return;
    }
    this.moving = this.scene.tweens.add({
      targets: this.ride,
      offset: to,
      duration: 4200,
      ease,
      onUpdate: () => this.place(),
      onComplete: () => {
        this.moving = undefined;
        this.place();
        this.label();
      },
    });
  }

  private makeCars(wagons: number): void {
    const want = wagons === 0 ? 0 : wagons + 1;
    // both pictures, or a wagon made too early keeps Phaser's black "missing" box for good
    if (this.cars.length === want || !this.scene.textures.exists('veh_iso_loco') || !this.scene.textures.exists('veh_iso_wagon')) return;
    for (const car of this.cars) car.destroy();
    this.cars = Array.from({ length: want }, (_, i) => {
      const key = i === 0 ? 'veh_iso_loco' : 'veh_iso_wagon';
      const m = metrics[key];
      return this.scene.add.image(0, 0, this.skinned(key)).setOrigin(m.originX, m.originY).setDisplaySize(m.width, m.height);
    });
  }

  private makeTunnels(): void {
    if (this.tunnels.length || !this.scene.textures.exists('tunnel_in') || !this.scene.textures.exists('tunnel_out')) return;
    this.tunnels = (['tunnel_in', 'tunnel_out'] as const).map((key, i) => {
      const m = metrics[key];
      const p = at(i === 0 ? FROM : TO, TRACK);
      return this.scene.add.image(p.x, p.y, key).setOrigin(m.originX, m.originY).setDisplaySize(m.width, m.height).setDepth(i === 0 ? FAR_TUNNEL : NEAR_TUNNEL);
    });
  }

  /** The train skin bought in the shop turns the colours. */
  private skinned(key: string): string {
    const worn = this.controller.getState().worn.train ?? '';
    const hue = (ECONOMY.store.items as Record<string, { hue?: number }>)[worn]?.hue;
    if (!hue) return key;
    const name = `${key}_${hue}`;
    if (!this.scene.textures.exists(name)) {
      const source = this.scene.textures.get(key).getSourceImage() as HTMLImageElement;
      const canvas = this.scene.textures.createCanvas(name, source.width, source.height)!;
      canvas.context.filter = `hue-rotate(${hue}deg)`;
      canvas.context.drawImage(source, 0, 0);
      canvas.refresh();
    }
    return name;
  }

  private place(): void {
    this.cars.forEach((car, i) => {
      const gx = STOP + this.ride.offset - (i === 0 ? 0 : wagonAt(i - 1));
      const p = at(gx, TRACK);
      // a car is out of sight once it is inside a tunnel
      const alpha = Phaser.Math.Clamp(Math.min(gx - FROM + 0.5, TO + 1 - gx), 0, 1);
      car.setPosition(p.x, p.y).setDepth(RAIL_DEPTH + 1 + gx / 1000).setAlpha(alpha).setVisible(alpha > 0);
    });
  }

  /** The bubbles over the train, or the time until it is back. */
  private label(): void {
    const state = this.controller.getState();
    const { train } = state;
    const ui = useGameStore.getState();
    // state changes often; the signs are only redrawn when something on them would differ
    const shown = JSON.stringify([
      this.phase, Boolean(this.moving), Boolean(ui.build), ui.locale, train,
      train?.wagons.map((w) => [getItemCount(state.inventory, w.itemId), this.scene.textures.exists(`item_${w.itemId}`)]),
      this.phase === 'away' ? formatTime(train!.returnsAt! - state.lastSimAt) : '',
    ]);
    if (shown === this.shown) return;
    this.shown = shown;
    for (const label of this.labels) label.destroy();
    this.labels = [];
    this.hits = [];
    // nothing to tap while it is rolling, or while the village is being rearranged
    if (!train || this.moving || ui.build) return;
    const send = (command: () => Parameters<GameController['dispatch']>[0]) => () => {
      const result = this.controller.dispatch(command());
      useGameStore.getState().setLastError(result.ok ? null : (result.error ?? null));
    };
    const home = at(STOP - wagonAt(1), TRACK, 56);

    if (this.phase === 'away') {
      this.sign(home.x, home.y + 20, `${t(ui.locale, 'feature.kereta')}  ${formatTime(train.returnsAt! - state.lastSimAt)}`);
    } else if (this.phase === 'back') {
      const p = at(STOP, TRACK, 72);
      this.sign(p.x, p.y, t(ui.locale, 'action.unload'), '#3F7A3A', '#FFF9EA');
      this.hits.push({ x: p.x, y: p.y, radius: 34, run: send(() => ({ type: 'UNLOAD_TRAIN' })) });
    } else if (this.phase === 'loading') {
      train.wagons.forEach((wagon, index) => {
        const p = at(STOP - wagonAt(index), TRACK, 46);
        const have = getItemCount(state.inventory, wagon.itemId);
        const ready = !wagon.loaded && have >= wagon.quantity;
        this.bubble(p.x, p.y, wagon.itemId, wagon.loaded ? '✓' : `${have}/${wagon.quantity}`, wagon.loaded || ready);
        if (wagon.loaded) return;
        this.hits.push({ x: p.x, y: p.y, radius: 21, run: send(() => ({ type: 'LOAD_WAGON', index, timestampMs: Date.now() })) });
        if (train.swapped) return;
        // one change of request per trip
        const swap = { x: p.x + 17, y: p.y - 21 };
        this.sign(swap.x, swap.y, '⇆');
        this.hits.unshift({ ...swap, radius: 11, run: send(() => ({ type: 'SWAP_WAGON', index })) });
      });
    }
  }

  private sign(x: number, y: number, words: string, fill = '#FFF9EA', colour = '#2E1E14'): void {
    this.labels.push(
      this.scene.add
        .text(x, y, words, { fontFamily: 'system-ui', fontSize: '12px', fontStyle: 'bold', color: colour, backgroundColor: fill, padding: { x: 6, y: 3 } })
        .setOrigin(0.5)
        .setResolution(3)
        .setDepth(BUBBLE_DEPTH + 1),
    );
  }

  private bubble(x: number, y: number, itemId: string, words: string, ready: boolean): void {
    const back = this.scene.add.graphics().setDepth(BUBBLE_DEPTH);
    back.fillStyle(0xfff9ea, 1).fillRoundedRect(x - 19, y - 21, 38, 42, 10);
    back.lineStyle(2.5, ready ? 0x4c8c3a : 0xa4452f, 1).strokeRoundedRect(x - 19, y - 21, 38, 42, 10);
    this.labels.push(back);
    const icon = `item_${itemId}`;
    if (this.scene.textures.exists(icon)) this.labels.push(this.scene.add.image(x, y - 6, icon).setDisplaySize(26, 26).setDepth(BUBBLE_DEPTH));
    this.sign(x, y + 13, words, ready ? '#4C8C3A' : '#A4452F', '#FFF9EA');
  }

  /**
   * The land the line lies on: village grass with a ragged far edge hidden under jungle, and a mountain at
   * each end for the tunnels to be cut into.
   */
  private layGround(): Phaser.GameObjects.Image[] {
    const pieces: Phaser.GameObjects.Image[] = [];
    const put = (key: string, gx: number, gy: number, depth: number, width: number, originY: number, tint = 0xffffff) => {
      const p = at(gx, gy);
      const image = this.scene.add.image(p.x, p.y, key).setOrigin(0.5, originY).setDepth(depth).setTint(tint);
      pieces.push(image.setDisplaySize(width, (width * image.height) / image.width));
    };
    for (let y = -4; y < 0; y++) {
      for (let x = FROM - 2; x < TO + 3; x++) {
        if (y === -4 && noise(x, y, 60) > 0.5) continue;
        put(noise(x, y, 61) > 0.5 ? 'ground_grass_a' : 'ground_grass_b', x + 0.5, y + 0.5, RAIL_DEPTH - 0.5, 66, 0.5, y < -2 ? 0xb4ca9e : 0xffffff);
      }
    }
    // jungle and rocks along the back, nearer ones drawn over farther ones
    for (let x = FROM - 2; x < TO + 3; x += 0.9) {
      const roll = noise(Math.round(x * 10), 1, 62);
      const gy = -3.1 - noise(Math.round(x * 10), 2, 63) * 0.9;
      const key = roll > 0.82 ? 'world_rock_a' : LAND[2 + Math.floor(roll * 3.6)];
      put(key, x, gy, RAIL_DEPTH - 0.4 + (x + gy) / 1000, roll > 0.82 ? 46 : 70 + noise(Math.round(x * 10), 3, 64) * 26, 0.85, 0xc4d9b4);
    }
    // the far mountain stands behind its tunnel mouth; the near one swallows the train going in
    put('world_peak_a', FROM - 1.6, TRACK - 0.6, RAIL_DEPTH - 0.2, 250, 0.84);
    put('world_peak_b', TO + 2.4, TRACK - 1.2, NEAR_TUNNEL - 0.1, 210, 0.84);
    for (const [gx, gy] of [[FROM - 1.4, TRACK + 1], [FROM - 2.6, TRACK + 1.2], [TO + 2.6, TRACK + 0.7], [TO + 1.6, TRACK + 1.3], [TO + 3.6, TRACK + 0.2]]) {
      put('world_jungle_b', gx, gy, NEAR_TUNNEL + (gx + gy) / 1000, 78, 0.85, 0xc4d9b4);
    }
    // undergrowth over the near tunnel's bare sides, leaving its arch and the line clear
    for (const [gx, gy, key, width] of [[TO + 0.7, TRACK + 1.1, 'world_jungle_c', 66], [TO + 2, TRACK + 0.9, 'world_jungle_a', 70], [TO + 1.3, TRACK + 1.7, 'world_rock_a', 50], [TO + 3, TRACK - 0.2, 'world_jungle_c', 72]] as const) {
      put(key, gx, gy, NEAR_TUNNEL + (gx + gy) / 1000, width, 0.85, 0xc4d9b4);
    }
    return pieces;
  }

  /** Gravel, sleepers, two rails and a plank platform on the village side. */
  private drawTrack(): void {
    const g = this.track;
    const strip = (x0: number, x1: number, y0: number, y1: number, z: number, colour: number) =>
      g.fillStyle(colour, 1).fillPoints([at(x0, y0, z), at(x1, y0, z), at(x1, y1, z), at(x0, y1, z)], true);
    strip(FROM, TO, TRACK - 0.55, TRACK + 0.55, 0, 0x8d8172);
    for (let x = FROM + 0.2; x < TO; x += 0.45) strip(x, x + 0.18, TRACK - 0.42, TRACK + 0.42, 1, 0x6a4527);
    for (const rail of [-0.26, 0.26]) {
      g.lineStyle(2.5, 0x3d3a3c, 1).strokePoints([at(FROM, TRACK + rail, 3), at(TO, TRACK + rail, 3)], false);
      g.lineStyle(1, 0xd9d6cf, 1).strokePoints([at(FROM, TRACK + rail, 4), at(TO, TRACK + rail, 4)], false);
    }
    const [a, b] = [STOP - wagonAt(2) - 0.9, STOP + 1.4];
    const [far, near] = [TRACK + 0.62, TRACK + 1.3];
    g.fillStyle(0x7a4a24, 1).fillPoints([at(a, near, 6), at(b, near, 6), at(b, near), at(a, near)], true);
    g.fillStyle(0x66391a, 1).fillPoints([at(b, far, 6), at(b, near, 6), at(b, near), at(b, far)], true);
    strip(a, b, far, near, 6, 0xc98a4b);
    for (let x = a + 0.4; x < b; x += 0.4) g.lineStyle(1, 0x8a5a2c, 1).strokePoints([at(x, far, 6), at(x, near, 6)], false);
    g.lineStyle(2, 0xf2d27a, 1).strokePoints([at(a, far, 6), at(b, far, 6)], false);
  }
}
