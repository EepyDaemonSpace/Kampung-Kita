/** The red-and-white flag on a pole that flies at the landmarks: drawn here, not painted, so it can wave. */
import type Phaser from 'phaser';
import { flagShift } from './buildingFx';

/** `share` is the flag's width as a share of the building picture's; `foot` is where the pole stands, across the canvas. */
export const POLE_FLAG = { width: 44, height: 60, share: 0.06, foot: 4 / 44 };

export function poleFlagTexture(scene: Phaser.Scene): string {
  if (!scene.textures.exists('kk_pole')) {
    scene.textures.createCanvas('kk_pole', POLE_FLAG.width, POLE_FLAG.height);
    wavePoleFlag(scene, 0);
  }
  return 'kk_pole';
}

export function wavePoleFlag(scene: Phaser.Scene, time: number): void {
  const canvas = scene.textures.get('kk_pole') as Phaser.Textures.CanvasTexture;
  const g = canvas.context;
  g.clearRect(0, 0, POLE_FLAG.width, POLE_FLAG.height);
  // pole, outline first, and its gold knob
  g.fillStyle = '#3a2412';
  g.fillRect(2, 5, 5, 55);
  g.fillStyle = '#c8954e';
  g.fillRect(3, 6, 2, 53);
  g.fillStyle = '#ffce54';
  g.beginPath();
  g.arc(4.5, 4, 3.5, 0, Math.PI * 2);
  g.fill();
  // the cloth, a column at a time
  for (let x = 0; x < 34; x++) {
    const top = 10 - flagShift(time, x / 34) * 34 * 1.6 + (x / 34) * 2;
    g.fillStyle = '#3a2412';
    g.fillRect(7 + x, top - 1.5, 1, 23);
    g.fillStyle = '#d9342b';
    g.fillRect(7 + x, top, 1, 10);
    g.fillStyle = '#fff8ec';
    g.fillRect(7 + x, top + 10, 1, 10);
  }
  canvas.refresh();
}
