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

/** A vehicle sets off down the road and fades out past the town. */
export function drive(scene: Phaser.Scene, key: string, from: { x: number; y: number }, width: number): void {
  if (!scene.textures.exists(key)) return;
  const car = scene.add.image(from.x, from.y, key).setDepth(330);
  car.setDisplaySize(width, (width * car.height) / car.width);
  scene.tweens.add({ targets: car, y: from.y + 6, duration: 110, yoyo: true, repeat: 14 });
  scene.tweens.add({ targets: car, x: from.x + 460, duration: 3200, ease: 'Sine.easeIn' });
  scene.tweens.add({ targets: car, alpha: 0, delay: 2600, duration: 600, onComplete: () => car.destroy() });
}
