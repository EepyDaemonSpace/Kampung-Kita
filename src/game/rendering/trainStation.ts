/**
 * The train on the map: a railway along the far edge of the village, filled by tapping the bubble over
 * each wagon. It only shows state and sends commands; the orders themselves live in domain/kereta.
 */
import * as Phaser from 'phaser';
import type { GameController } from '@/application/controllers/gameController';
import metrics from '@/assets/gen/train.json';
import landscape from '@/assets/gen/railway.json';
import { ECONOMY } from '@/data/balance/economy';
import { t } from '@/data/localization/strings';
import { soundEngine } from '@/game/audio/soundEngine';
import { getItemCount } from '@/domain/inventory/inventory';
import type { TrainState } from '@/domain/kereta/kereta';
import { formatTime } from '@/shared/formatTime';
import { gridToScreen } from '@/shared/math/isometric';
import { useGameStore } from '@/ui/stores/useGameStore';

export type TrainPhase = 'none' | 'loading' | 'away' | 'back';

/** Where the trip stands: being filled, out on the line, or home with cargo to unload. */
export const trainPhase = (train: TrainState | null, nowMs: number): TrainPhase =>
  !train ? 'none' : train.returnsAt === null ? 'loading' : nowMs < train.returnsAt ? 'away' : 'back';

/** The track's row, just outside the buildable map, and where the locomotive stops on it. */
const TRACK = -1.5;
const STOP = 7.8;
/** The train comes out of the tunnel at the first and drives in behind the trees at the second, where the rails end. */
const [FROM, TO] = [0, 21];
/** Distance behind the locomotive of each wagon, in tiles. */
const wagonAt = (i: number) => 2.15 + i * 1.85;
/** Far enough along that the last wagon is behind the trees. */
const GONE = TO + 1 - STOP + wagonAt(2);
const RAIL_DEPTH = -4;
const DRIVE_MS = 4200;
/** The top of the locomotive's funnel, from where the picture stands. */
const FUNNEL = { x: 19, y: -39 };
/** Milliseconds between puffs: thick while rolling, lazy while waiting. */
const PUFF = { rolling: 110, waiting: 700 };
/** The mountains and station stand behind the line. */
const DEPTH = { railway: RAIL_DEPTH - 0.5, station: RAIL_DEPTH - 0.4, track: RAIL_DEPTH, platform: RAIL_DEPTH + 0.1, railway_front: RAIL_DEPTH - 0.45, track_trees: RAIL_DEPTH + 2 };
/** Forest tiles that would stand in front of the right-hand tunnel; the forest leaves them bare. */
export const hidesTunnel = (x: number, y: number): boolean => x >= 11 && x <= TO + 2 && y <= 1;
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
  private cars: Phaser.GameObjects.Image[] = [];
  private land: Phaser.GameObjects.Image[] = [];
  private labels: Phaser.GameObjects.GameObject[] = [];
  private hits: Hit[] = [];
  private shown = '';
  private phase: TrainPhase | null = null;
  private moving?: Phaser.Tweens.Tween;
  private puffs?: Phaser.GameObjects.Particles.ParticleEmitter;
  /** How far the locomotive is from its stop. */
  private readonly ride = { offset: 0 };

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly controller: GameController,
  ) {}

  /** Brings the picture up to date; a change of phase drives the train in or out. */
  render(): void {
    const state = this.controller.getState();
    const phase = trainPhase(state.train, state.lastSimAt);
    // the line and its mountains stand from the first day, or a new village has a bare gap there; only the train waits
    this.layLand();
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
    soundEngine.trainRun(to > from && from === 0, DRIVE_MS / 1000);
    if (useGameStore.getState().reducedMotion) {
      this.ride.offset = to;
      return;
    }
    this.moving = this.scene.tweens.add({
      targets: this.ride,
      offset: to,
      duration: DRIVE_MS,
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

  /** The line, its platform, the two mountains and the station, once their pictures have arrived. */
  private layLand(): void {
    if (this.land.length || !this.scene.textures.exists('railway') || !this.scene.textures.exists('railway_front') || !this.scene.textures.exists('station') || !this.scene.textures.exists('track') || !this.scene.textures.exists('platform') || !this.scene.textures.exists('track_trees')) return;
    this.land = (['railway', 'station', 'track', 'platform', 'railway_front', 'track_trees'] as const).map((key) => {
      const m = landscape[key];
      return this.scene.add.image(m.x, m.y, key).setOrigin(0).setDisplaySize(m.width, m.height).setDepth(DEPTH[key]);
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
      // a car is out of sight inside the tunnel; at the other end the trees cover it, so it goes only once under them
      const alpha = Phaser.Math.Clamp(Math.min(gx - FROM + 0.5, (TO + 1 - gx) * 2), 0, 1);
      // the cars rattle on the rails while they roll
      const rattle = this.moving?.isPlaying() ? Math.abs(Math.sin(gx * 9 + i * 2)) * 1.6 : 0;
      car.setPosition(p.x, p.y - rattle).setDepth(RAIL_DEPTH + 1 + gx / 1000).setAlpha(alpha).setVisible(alpha > 0);
    });
    this.puff();
  }

  /** Smoke from the funnel; none with reduced motion, or with the locomotive out of sight. */
  private puff(): void {
    const loco = this.cars[0];
    if (!loco) return;
    // over the cars and under the trees; the emitter is made once and follows whichever locomotive there is
    // bigger and whiter than kitchen smoke, or it is lost against the trees
    this.puffs ??= this.scene.add
      .particles(0, 0, 'kk_puff', { speedY: { min: -38, max: -24 }, speedX: { min: -6, max: 8 }, scale: { start: 0.7, end: 2 }, alpha: { start: 0.9, end: 0 }, lifespan: 1700, tint: 0xf4f1ea })
      .setDepth(RAIL_DEPTH + 1.5);
    this.puffs.startFollow(loco, FUNNEL.x, FUNNEL.y);
    const every = this.moving ? PUFF.rolling : PUFF.waiting;
    if (this.puffs.frequency !== every) this.puffs.frequency = every;
    this.puffs.emitting = loco.visible && !useGameStore.getState().reducedMotion;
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


}
