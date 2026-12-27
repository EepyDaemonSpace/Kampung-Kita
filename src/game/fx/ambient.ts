/** Smoke, birds, dust, confetti, fireworks and vehicles: the things that move on the map. */
import * as Phaser from 'phaser';
import { soundEngine } from '@/game/audio/soundEngine';

/** Draws the few particle shapes once; no art files needed. */
export function makeFxTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists('kk_puff')) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0xffffff, 1).fillCircle(8, 8, 8).generateTexture('kk_puff', 16, 16);
  g.clear().fillStyle(0xffffff, 1).fillRect(0, 0, 7, 10).generateTexture('kk_bit', 7, 10);
  g.clear().lineStyle(2.5, 0x2e1e14, 0.8);
  g.beginPath().moveTo(0, 2).lineTo(6, 6).lineTo(12, 2).strokePath().generateTexture('kk_bird', 12, 8);
  // the pieces of the building effects (buildingFx.ts)
  g.clear().lineStyle(3, 0xffffff, 1).strokeCircle(16, 16, 14).generateTexture('kk_ring', 32, 32);
  g.clear().fillStyle(0xffffff, 1);
  g.fillPoints([[16, 0], [19, 13], [32, 16], [19, 19], [16, 32], [13, 19], [0, 16], [13, 13]].map(([x, y]) => new Phaser.Math.Vector2(x, y)), true).generateTexture('kk_star', 32, 32);
  g.clear().fillStyle(0xffffff, 1).fillEllipse(8, 5, 16, 9).generateTexture('kk_leaf', 16, 10);
  g.clear().fillStyle(0xffd34d, 1).fillEllipse(5, 5, 10, 9).fillEllipse(15, 5, 10, 9).fillStyle(0xf08a24, 1).fillEllipse(6, 11, 7, 7).fillEllipse(14, 11, 7, 7);
  g.fillStyle(0x3a2412, 1).fillRect(9, 2, 2, 12).generateTexture('kk_butterfly', 20, 16);
  g.clear().fillStyle(0xffffff, 1).fillPoints([[0, 5], [6, 0], [12, 4], [18, 0], [24, 5], [17, 3], [12, 9], [7, 3]].map(([px, py]) => new Phaser.Math.Vector2(px, py)), true).generateTexture('kk_bird', 24, 10);
  g.destroy();
}

const burst = (scene: Phaser.Scene, x: number, y: number, key: string, config: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig, count: number, depth: number) => {
  const emitter = scene.add.particles(x, y, key, { ...config, emitting: false }).setDepth(depth);
  emitter.explode(count);
  scene.time.delayedCall(2200, () => emitter.destroy());
};

/** A puff of earth where something lands. */
export const dust = (scene: Phaser.Scene, x: number, y: number): void =>
  burst(scene, x, y, 'kk_puff', { speed: { min: 30, max: 90 }, angle: { min: 160, max: 380 }, scale: { start: 0.9, end: 0 }, lifespan: 550, tint: 0xd9b98a, alpha: { start: 0.8, end: 0 } }, 14, 320);

/** Paper scraps for something finished. */
export const confetti = (scene: Phaser.Scene, x: number, y: number): void =>
  burst(scene, x, y, 'kk_bit', { speed: { min: 80, max: 220 }, angle: { min: 210, max: 330 }, gravityY: 300, rotate: { min: 0, max: 360 }, lifespan: 1300, tint: [0xe5a93c, 0xa8432b, 0x1f6f6a, 0xfff7e6] }, 26, 420);

/** Three bursts for a new level. */
export function fireworks(scene: Phaser.Scene, x: number, y: number): void {
  const colours = [0xffd166, 0xef476f, 0x06d6a0];
  colours.forEach((tint, i) =>
    scene.time.delayedCall(i * 260, () => {
      burst(scene, x + (i - 1) * 90, y - 90 - (i % 2) * 40, 'kk_puff', { speed: { min: 60, max: 190 }, scale: { start: 0.6, end: 0 }, lifespan: 900, tint, gravityY: 90 }, 34, 420);
      soundEngine.play('tap');
    }),
  );
}

/** Kitchen smoke that keeps rising while its workshop has work; the caller destroys it. */
export const smoke = (scene: Phaser.Scene, x: number, y: number, depth: number): Phaser.GameObjects.Particles.ParticleEmitter =>
  scene.add.particles(x, y, 'kk_puff', { speedY: { min: -26, max: -14 }, speedX: { min: 2, max: 12 }, scale: { start: 0.35, end: 1.1 }, alpha: { start: 0.55, end: 0 }, lifespan: 2400, frequency: 420, tint: 0xf3ead3 }).setDepth(depth);

/** A few birds cross the sky now and then. */
export function birds(scene: Phaser.Scene, around: { x: number; y: number }): void {
  const y = around.y - 160 + Math.random() * 120;
  for (let i = 0; i < 3; i++) {
    const bird = scene.add.image(around.x - 520 - i * 26, y + (i % 2) * 14, 'kk_bird').setDepth(345);
    scene.tweens.add({ targets: bird, scaleY: 0.3, duration: 180 + i * 30, yoyo: true, repeat: -1 });
    scene.tweens.add({ targets: bird, x: bird.x + 1100, y: bird.y - 80, duration: 9000, onComplete: () => bird.destroy() });
  }
}

/**
 * A delivery sets off: it pops up, revs, and rides from one point of the road to the other, leaving
 * exhaust behind it. The picture faces down and left; it is mirrored for a ride down and right.
 */
export function drive(scene: Phaser.Scene, key: string, from: { x: number; y: number }, to: { x: number; y: number }, width: number): void {
  if (!scene.textures.exists(key)) return;
  const car = scene.add.image(0, 0, key).setOrigin(0.5, 0.9);
  const height = (width * car.height) / car.width;
  const back = to.x > from.x ? -1 : 1;
  car.setFlipX(back < 0);
  car.setDisplaySize(width, height);
  const size = { x: car.scaleX, y: car.scaleY };
  const shadow = scene.add.ellipse(0, -2, width * 0.8, width * 0.28, 0x1f140c, 0.28);
  const rig = scene.add.container(from.x, from.y, [shadow, car]).setDepth(330);
  // the exhaust pipe is at the back: up and to the right of where the wheels stand
  const exhaust = scene.add
    .particles(0, 0, 'kk_puff', { speedX: { min: 10, max: 45 }, speedY: { min: -28, max: -6 }, scale: { start: 0.45, end: 1.5 }, alpha: { start: 0.75, end: 0 }, lifespan: 700, frequency: 70, tint: 0xf4f1ea })
    .setDepth(329);
  exhaust.startFollow(rig, back * width * 0.35, -height * 0.18);

  car.setScale(0);
  scene.tweens.add({ targets: car, scaleX: size.x, scaleY: size.y, duration: 260, ease: 'Back.easeOut' });
  // the engine shakes while it waits and while it rides
  scene.tweens.add({ targets: car, y: -2.5, delay: 260, duration: 70, yoyo: true, repeat: -1 });
  // a short road is ridden slower rather than in a blink
  const ride = Math.max(2000, Math.min(2600, Math.abs(to.x - from.x) * 7));
  scene.tweens.add({
    targets: rig,
    x: to.x,
    y: to.y,
    delay: 450,
    duration: ride,
    ease: 'Quad.easeIn',
    onStart: () => dust(scene, from.x + back * width * 0.3, from.y),
  });
  scene.tweens.add({
    targets: rig,
    alpha: 0,
    delay: ride - 100,
    duration: 550,
    onComplete: () => {
      exhaust.stop();
      scene.tweens.killTweensOf(car);
      rig.destroy();
      // the last puffs drift off before their emitter goes
      scene.time.delayedCall(700, () => exhaust.destroy());
    },
  });
}
