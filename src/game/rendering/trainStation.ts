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
const FUNNEL = { x: 29, y: -32 };
/** Milliseconds between puffs: thick while rolling, lazy while waiting. */
const PUFF = { rolling: 110, waiting: 700 };
/** The mountains and station stand behind the line. */
const DEPTH = { railway: RAIL_DEPTH - 0.5, station: RAIL_DEPTH - 0.4, track: RAIL_DEPTH, platform: RAIL_DEPTH + 0.1, railway_front: RAIL_DEPTH - 0.45, track_trees: RAIL_DEPTH + 2 };
/** Forest tiles that would stand in front of the right-hand tunnel; the forest leaves them bare. */
export const hidesTunnel = (x: number, y: number): boolean => x >= 11 && x <= TO + 2 && y <= 1;
const BUBBLE_DEPTH = 1_000_000;
/** The bubbles' own colours: warm cream and wood, with leaf green for "go". */
const UI = { cream: 0xfff9ea, wood: 0x6b4226, leaf: 0x4c8c3a, mint: 0xe9f6d9, shade: 0x1f140c, short: '#A4452F', ink: '#4A2C17', white: '#FFF9EA', leafText: '#3F7A3A' };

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

  /** True while a full train is still driving off. */
  private leaving = false;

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
      const back = () => this.drive(FROM - 1 - STOP, 0, 'Sine.easeOut');
      if (before === 'loading' && (phase === 'away' || phase === 'back')) {
        // a trip can be over at once (a jamu, the dev server's instant timers): it still drives all the way out first
        this.leaving = true;
        this.drive(0, GONE, 'Sine.easeIn', () => {
          this.leaving = false;
          if (this.phase !== 'away') back();
        });
      } else if (before === 'away' && phase !== 'away') {
        if (!this.leaving) back();
      }
      else {
        this.leaving = false;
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

  private drive(from: number, to: number, ease: string, then?: () => void): void {
    this.moving?.stop();
    this.ride.offset = from;
    soundEngine.trainRun(to > from && from === 0, DRIVE_MS / 1000);
    if (useGameStore.getState().reducedMotion) {
      this.ride.offset = to;
      then?.();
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
        then?.();
        this.place();
        this.label();
      },
    });
  }

  private makeCars(wagons: number): void {
    const want = wagons === 0 ? 0 : wagons + 1;
    // both pictures, or a wagon made too early keeps Phaser's black "missing" box for good
    if (!this.scene.textures.exists('veh_iso_loco') || !this.scene.textures.exists('veh_iso_wagon')) return;
    // as many cars as before, still in the colour worn now
    if (this.cars.length === want && (!want || this.cars[0].texture.key === this.skinned('veh_iso_loco'))) return;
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
      this.phase, Boolean(this.moving), Boolean(ui.build), ui.locale, ui.reducedMotion, train,
      train?.wagons.map((w) => [getItemCount(state.inventory, w.itemId), this.scene.textures.exists(`item_${w.itemId}`)]),
      this.phase === 'away' ? formatTime(train!.returnsAt! - state.lastSimAt) : '',
    ]);
    if (shown === this.shown) return;
    this.shown = shown;
    for (const label of this.labels) {
      this.scene.tweens.killTweensOf(label);
      label.destroy();
    }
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
      this.pill(home.x, home.y + 20, `${t(ui.locale, 'feature.kereta')}  ${formatTime(train.returnsAt! - state.lastSimAt)}`);
    } else if (this.phase === 'back') {
      const p = at(STOP, TRACK, 72);
      this.pill(p.x, p.y, t(ui.locale, 'action.unload'), UI.leaf, UI.white, 14);
      this.hits.push({ x: p.x, y: p.y, radius: 34, run: send(() => ({ type: 'UNLOAD_TRAIN' })) });
    } else if (this.phase === 'loading') {
      train.wagons.forEach((wagon, index) => {
        const p = at(STOP - wagonAt(index), TRACK, 52);
        const have = getItemCount(state.inventory, wagon.itemId);
        const ready = !wagon.loaded && have >= wagon.quantity;
        // one change of request per trip
        const canSwap = !wagon.loaded && !train.swapped;
        this.bubble(p.x, p.y, wagon.itemId, wagon.loaded ? null : `${have}/${wagon.quantity}`, ready, canSwap);
        if (wagon.loaded) return;
        this.hits.push({ x: p.x, y: p.y, radius: 24, run: send(() => ({ type: 'LOAD_WAGON', index, timestampMs: Date.now() })) });
        if (canSwap) this.hits.unshift({ x: p.x + 20, y: p.y - 22, radius: 12, run: send(() => ({ type: 'SWAP_WAGON', index })) });
      });
    }
  }

  private words(x: number, y: number, text: string, colour: string, size: number): Phaser.GameObjects.Text {
    return this.scene.add.text(x, y, text, { fontFamily: "'Baloo 2 Variable', 'Trebuchet MS', system-ui, sans-serif", fontSize: `${size}px`, fontStyle: 'bold', color: colour }).setOrigin(0.5).setResolution(3);
  }

  /** A rounded tag with a soft shadow: the time until the train is back, or the button that unloads it. */
  private pill(x: number, y: number, text: string, fill: number = UI.cream, colour: string = UI.ink, size = 12): void {
    const label = this.words(0, 0, text, colour, size);
    const [w, h] = [label.width + 20, label.height + 10];
    const back = this.scene.add.graphics();
    back.fillStyle(UI.shade, 0.25).fillRoundedRect(-w / 2, -h / 2 + 3, w, h, h / 2);
    back.fillStyle(fill, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    back.lineStyle(2, UI.wood, 1).strokeRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    this.labels.push(this.scene.add.container(x, y, [back, label]).setDepth(BUBBLE_DEPTH + 1));
  }

  /**
   * What a wagon asks for: the good, how much of it is in the store, and the swap button.
   * One ready to load turns green and bobs; a loaded one (`count` null) is ticked off.
   */
  private bubble(x: number, y: number, itemId: string, count: string | null, ready: boolean, canSwap: boolean): void {
    const done = count === null;
    const edge = ready || done ? UI.leaf : UI.wood;
    const fill = ready || done ? UI.mint : UI.cream;
    const back = this.scene.add.graphics();
    back.fillStyle(UI.shade, 0.25).fillRoundedRect(-21, -20, 42, 44, 14);
    // the card, with a point down to its wagon
    back.fillStyle(edge, 1).fillTriangle(-9, 20, 9, 20, 0, 31);
    back.fillStyle(fill, 1).fillRoundedRect(-21, -23, 42, 44, 14);
    back.lineStyle(2.5, edge, 1).strokeRoundedRect(-21, -23, 42, 44, 14);
    const parts: Phaser.GameObjects.GameObject[] = [back];
    const icon = `item_${itemId}`;
    if (this.scene.textures.exists(icon)) parts.push(this.scene.add.image(0, -7, icon).setDisplaySize(28, 28).setAlpha(done ? 0.45 : 1));
    const chip = this.scene.add.graphics();
    parts.push(chip);
    if (done) {
      chip.fillStyle(UI.leaf, 1).fillCircle(0, 8, 10);
      parts.push(this.words(0, 8, '✓', UI.white, 14));
    } else {
      chip.fillStyle(ready ? UI.leaf : 0xffffff, 1).fillRoundedRect(-17, 6, 34, 14, 7);
      parts.push(this.words(0, 13, count, ready ? UI.white : UI.short, 11));
    }
    if (canSwap) {
      const button = this.scene.add.graphics();
      button.fillStyle(UI.shade, 0.25).fillCircle(20, -20, 10);
      button.fillStyle(UI.cream, 1).fillCircle(20, -22, 10);
      button.lineStyle(2, UI.wood, 1).strokeCircle(20, -22, 10);
      parts.push(button, this.words(20, -23, '⇆', UI.ink, 12));
    }
    const card = this.scene.add.container(x, y, parts).setDepth(BUBBLE_DEPTH);
    this.labels.push(card);
    if (ready && !useGameStore.getState().reducedMotion) {
      this.scene.tweens.add({ targets: card, y: y - 5, duration: 550, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  }
}
