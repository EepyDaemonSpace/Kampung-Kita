import type * as Phaser from 'phaser';
import { gridToScreen } from '@/shared/math/isometric';
import { noise, type Scenery } from './islandShape';
import type { River } from './river';

/** Where the moving parts sit inside their pictures, as shares of the picture from its left and top. */
const FALL = { left: 0.515, right: 0.61, top: 0.21, bottom: 0.79 };
const CRATER = { x: 0.5, y: 0.08 };

interface Size {
  width: number;
  height: number;
}

/**
 * Everything that moves behind the village: smoke over the volcano, the falling water, the river's flow,
 * surf, birds, and small touches on single mountains. Purely decorative, so it is not run for reduced motion.
 */
export function animateBackdrop(
  scene: Phaser.Scene,
  pieces: Scenery[],
  sizes: Record<string, Size>,
  river: Array<{ x: number; y: number }>,
  surf: [{ x: number; y: number }, { x: number; y: number }],
  water: River,
): void {
  const forever = { repeat: -1 };
  /** A point inside a mountain's picture, and the depth just in front of that mountain. */
  const on = (art: string) => {
    const piece = pieces.find((p) => p.art === art);
    const size = sizes[art];
    if (!piece || !size) return null;
    const foot = gridToScreen(piece.x, piece.y);
    const w = size.width * piece.scale;
    const h = size.height * piece.scale;
    return {
      w,
      h,
      depth: art === 'world_volcano' ? -8.999 : -8 + (piece.x + piece.y) / 1000 + 0.0005,
      at: (sx: number, sy: number) => ({ x: foot.x + (sx - 0.5) * w * (piece.flip ? -1 : 1), y: foot.y + (sy - 0.86) * h }),
    };
  };
  const dot = (x: number, y: number, w: number, h: number, colour: number, alpha: number, depth: number) =>
    scene.add.ellipse(x, y, w, h, colour).setAlpha(alpha).setDepth(depth); // the shape's own fill alpha could not be tweened

  // the volcano breathes: puffs of smoke rising and drifting off
  const volcano = on('world_volcano');
  if (volcano) {
    const mouth = volcano.at(CRATER.x, CRATER.y);
    for (let i = 0; i < 5; i++) {
      const puff = dot(mouth.x, mouth.y, 46, 34, 0xeeeae4, 0.7, -8.998);
      scene.tweens.add({ targets: puff, x: mouth.x + 110, y: mouth.y - 170, scale: 2.4, alpha: 0, duration: 7000, delay: i * 1400, ...forever });
    }
    const glow = dot(mouth.x, mouth.y + 4, volcano.w * 0.09, volcano.w * 0.035, 0xff8a2a, 0.15, volcano.depth);
    scene.tweens.add({ targets: glow, alpha: 0.6, duration: 1600, yoyo: true, ...forever });
  }

  // the waterfall: white streaks running down it and spray where it lands
  const fall = on('world_peak_h');
  if (fall) {
    for (let i = 0; i < 10; i++) {
      const x = FALL.left + noise(i, 1, 90) * (FALL.right - FALL.left);
      const long = 14 + noise(i, 2, 90) * 14;
      // a streak's middle stops half its length short of each end, so none of it leaves the water
      const [top, foot] = [fall.at(x, FALL.top).y + long / 2, fall.at(x, FALL.bottom).y - long / 2];
      const streak = dot(fall.at(x, FALL.top).x, top, 3, long, i % 2 ? 0xffffff : 0x4fd8c4, 0, fall.depth);
      scene.tweens.add({ targets: streak, y: foot, alpha: { from: 0.9, to: 0.3 }, duration: 800 + noise(i, 3, 90) * 500, delay: i * 130, ease: 'Quad.easeIn', ...forever });
    }
    for (let i = 0; i < 9; i++) {
      const p = fall.at(FALL.left - 0.04 + noise(i, 4, 90) * (FALL.right - FALL.left + 0.08), FALL.bottom + 0.01);
      const spray = dot(p.x, p.y, 16, 12, 0xffffff, 0.7, fall.depth);
      scene.tweens.add({ targets: spray, y: p.y - 14, scale: 1.7, alpha: 0, duration: 900 + noise(i, 5, 90) * 600, delay: i * 170, ...forever });
    }
  }

  // rings spreading over the pool from the foot of the fall, and waves carried out through its mouth
  if (fall) {
    const foot = fall.at(0.565, 0.855);
    for (let i = 0; i < 3; i++) {
      const ring = scene.add.ellipse(foot.x, foot.y, 46, 13).setStrokeStyle(2, 0xd9fff0, 1).setDepth(fall.depth);
      scene.tweens.add({ targets: ring, scaleX: 2.3, scaleY: 1.9, alpha: 0, duration: 2400, delay: i * 800, ...forever });
    }
    for (let n = 0; n < 16; n++) {
      // most are waves; every fourth is a bubble of foam off the fall
      const foam = n % 4 === 0;
      const mark = foam
        ? dot(0, 0, 7, 5, 0xffffff, 1, fall.depth)
        : scene.add.graphics().lineStyle(2.5, 0xd9fff0, 1).strokePoints([{ x: -9, y: -2 }, { x: -4, y: 1 }, { x: 0, y: 2 }, { x: 4, y: 1 }, { x: 9, y: -2 }] as Phaser.Math.Vector2[], false).setDepth(fall.depth);
      const lane = (noise(n, 1, 141) - 0.5) * 1.1;
      const trip = { t: n / 16 };
      const flow = () => {
        const t = trip.t % 1;
        const y = foot.y + 4 + t * 230;
        mark.setPosition(water.middle(y) + lane * (water.half(y) - 9) * Math.min(1, 0.4 + t * 3), y).setAlpha(Math.min(1, t * 7, (1 - t) * 4) * 0.9);
      };
      flow();
      scene.tweens.add({ targets: trip, t: trip.t + 1, duration: 5200, onUpdate: flow, ...forever });
    }
  }

  // the river flows away from the pool: foam streaks sliding down it, rings widening, leaves afloat
  for (let i = 0; i < river.length - 2; i++) {
    const [from, to] = [river[i], river[i + 2]];
    const angle = (Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI;
    for (let lane = 0; lane < 2; lane++) {
      const off = (noise(i, lane, 91) - 0.5) * 22;
      const glint = dot(from.x + off, from.y, 24 + noise(i, lane, 97) * 26, 5, lane ? 0xffffff : 0xc9f0fb, 0, -9.5).setAngle(angle);
      scene.tweens.add({ targets: glint, x: to.x + off, y: to.y, alpha: { from: 0.95, to: 0 }, duration: 1800, delay: noise(i, lane, 92) * 1800, ...forever });
    }
    if (i % 4 === 1) {
      const ring = scene.add.ellipse(from.x + (noise(i, 1, 98) - 0.5) * 18, from.y, 16, 9).setStrokeStyle(2, 0xeafcff, 0.9).setDepth(-9.5);
      scene.tweens.add({ targets: ring, scale: 2.2, alpha: 0, duration: 2400, delay: noise(i, 2, 98) * 2400, ...forever });
    }
  }
  for (let n = 0; n < 7; n++) {
    const leaf = dot(0, 0, 13, 8, n % 3 ? 0x7fbf3a : 0xffc13b, 1, -9.49).setStrokeStyle(1.5, 0x3f5f1c);
    const off = (noise(n, 1, 99) - 0.5) * 18;
    const trip = { t: n / 7 };
    const float = () => {
      const step = (trip.t % 1) * (river.length - 1);
      const [a, b] = [river[Math.floor(step)], river[Math.floor(step) + 1]];
      const part = step % 1;
      leaf.setPosition(a.x + (b.x - a.x) * part + off, a.y + (b.y - a.y) * part).setAngle(Math.sin(step * 2) * 35);
    };
    float();
    scene.tweens.add({ targets: trip, t: trip.t + 1, duration: 46_000, onUpdate: float, ...forever });
  }

  // surf running up under the beach and drawing back
  const [a, b] = surf;
  const wave = scene.add.line(0, 0, a.x, a.y, b.x, b.y, 0xffffff, 0.7).setOrigin(0).setLineWidth(3).setDepth(-9.6);
  scene.tweens.add({ targets: wave, y: 14, alpha: 0, duration: 2600, ...forever });

  // single mountains: the crater lake sparkles and the flame trees shed petals
  const lake = on('world_peak_k');
  if (lake) {
    for (let i = 0; i < 6; i++) {
      const p = lake.at(0.38 + noise(i, 1, 93) * 0.24, 0.2 + noise(i, 2, 93) * 0.1);
      const spark = dot(p.x, p.y, 9, 4, 0xffffff, 0, lake.depth);
      scene.tweens.add({ targets: spark, alpha: 1, duration: 700, delay: i * 420, yoyo: true, repeatDelay: 1400, ...forever });
    }
  }
  const flame = on('world_peak_m');
  if (flame) {
    for (let i = 0; i < 12; i++) {
      const p = flame.at(0.3 + noise(i, 1, 94) * 0.4, 0.3 + noise(i, 2, 94) * 0.35);
      const petal = dot(p.x, p.y, 6, 4, i % 3 ? 0xff5a3c : 0xffc13b, 1, flame.depth);
      scene.tweens.add({ targets: petal, x: p.x + 46, y: p.y + 90, angle: 320, alpha: 0, duration: 3600 + noise(i, 3, 94) * 1800, delay: i * 340, ...forever });
    }
  }

  // small flocks of birds circling the summits
  for (const [i, art] of ['world_volcano', 'world_peak_i', 'world_peak_a', 'world_peak_l', 'world_peak_k'].entries()) {
    const peak = on(art);
    if (!peak) continue;
    const home = peak.at(0.5, 0.05);
    for (let n = 0; n < 3; n++) {
      const bird = scene.add.graphics().lineStyle(2.5, 0x2c3a4a, 0.9).setDepth(-7);
      bird.strokePoints([{ x: -7, y: -3 }, { x: 0, y: 1 }, { x: 7, y: -3 }] as Phaser.Math.Vector2[], false);
      const orbit = { t: (n * 0.13 + i * 0.3) % 1 };
      const fly = () => {
        const turn = orbit.t * Math.PI * 2;
        bird.setPosition(home.x + Math.cos(turn) * (80 + n * 16), home.y - 30 + Math.sin(turn) * 24 + n * 9);
        bird.setScale(1, 0.6 + 0.4 * Math.sin(turn * 26));
      };
      fly();
      scene.tweens.add({ targets: orbit, t: orbit.t + 1, duration: 16_000 + i * 2000, onUpdate: fly, ...forever });
    }
  }
}
