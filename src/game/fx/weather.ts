/** What the weather looks like over the map: rain and splashes, warm motes, and a tint. */
import * as Phaser from 'phaser';
import type { Weather } from '@/domain/weather/weather';

const SKY: Record<Weather, { tint: number; alpha: number; clouds: number }> = {
  cerah: { tint: 0, alpha: 0, clouds: 1 },
  berawan: { tint: 0x55606e, alpha: 0.18, clouds: 3 },
  hujan: { tint: 0x23344f, alpha: 0.28, clouds: 3.5 },
  panas: { tint: 0xffa92e, alpha: 0.13, clouds: 0.3 },
};
/** Per millisecond, so a slow phone sees the same rain as a fast screen. */
const DROPS = 0.36;
const SPLASHES = 0.12;
const MOTES = 0.01;

export class WeatherFx {
  private readonly tint: Phaser.GameObjects.Rectangle;
  private readonly drops: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly splashes: Phaser.GameObjects.Particles.ParticleEmitter;
  private readonly motes: Phaser.GameObjects.Particles.ParticleEmitter;
  private weather: Weather = 'cerah';
  private motesDue = 0;

  constructor(private readonly scene: Phaser.Scene, depth: number) {
    if (!scene.textures.exists('kk_drop')) {
      const g = scene.make.graphics({ x: 0, y: 0 }, false);
      g.fillStyle(0xffffff, 1).fillRect(0, 0, 3, 26).generateTexture('kk_drop', 3, 26);
      g.destroy();
    }
    // screen-wide by being huge, like the night wash
    this.tint = scene.add.rectangle(0, 0, 40000, 40000, 0, 0).setDepth(depth - 1);
    this.drops = scene.add
      .particles(0, 0, 'kk_drop', { emitting: false, lifespan: 420, speedX: -170, speedY: 850, rotate: 11, alpha: 0.75, tint: 0xd6ecff })
      .setDepth(depth);
    this.splashes = scene.add
      .particles(0, 0, 'kk_ring', { emitting: false, lifespan: 380, scale: { start: 0.08, end: 0.5 }, alpha: { start: 0.7, end: 0 }, tint: 0xd6ecff })
      .setDepth(depth);
    this.motes = scene.add
      .particles(0, 0, 'kk_puff', { emitting: false, lifespan: 2600, speedY: -18, scale: 0.22, alpha: { start: 0.55, end: 0 }, tint: 0xffe2a0 })
      .setDepth(depth);
  }

  /** Returns how much thicker the clouds should be. */
  set(weather: Weather): number {
    this.weather = weather;
    const sky = SKY[weather];
    this.tint.setFillStyle(sky.tint, sky.alpha);
    return sky.clouds;
  }

  /** Call each frame that motion is allowed; drops fall across whatever the camera shows. */
  update(delta: number): void {
    if (this.weather !== 'hujan' && this.weather !== 'panas') return;
    const view = this.scene.cameras.main.worldView;
    const at = () => [view.x + Math.random() * view.width, view.y + Math.random() * view.height] as const;
    if (this.weather === 'panas') {
      for (this.motesDue += MOTES * delta; this.motesDue >= 1; this.motesDue--) this.motes.emitParticleAt(...at());
      return;
    }
    // a long frame (tab coming back) must not dump a cloudburst
    const ms = Math.min(delta, 50);
    for (let i = 0; i < DROPS * ms; i++) {
      const [x, y] = at();
      this.drops.emitParticleAt(x + 40, y - 180);
    }
    for (let i = 0; i < SPLASHES * ms; i++) this.splashes.emitParticleAt(...at());
  }
}
