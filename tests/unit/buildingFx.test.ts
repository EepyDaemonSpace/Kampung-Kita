/** Every building picture has something on it that moves. */
import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EFFECTS } from '@/data/assets/effects';
import { flagShift, FX_STYLE, fxPiece, type PieceKind } from '@/game/fx/buildingFx';

describe('building effects', () => {
  it('covers every building picture', () => {
    const pictures = readdirSync('src/assets/gen')
      .filter((f) => /^(bldg_|up_).*\.webp$/.test(f) && !f.includes('scaffold'))
      .map((f) => f.replace('.webp', ''));
    expect(pictures.filter((id) => !EFFECTS[id]?.length)).toEqual([]);
  });

  it('moves something on every landmark, and flies a flag there', () => {
    const landmarks = readdirSync('src/assets/gen')
      .filter((f) => /^landmark_[a-z_]+\.webp$/.test(f) && !f.endsWith('_front.webp'))
      .map((f) => f.replace('.webp', ''));
    expect(landmarks.filter((id) => !EFFECTS[id]?.some((fx) => fx.kind === 'pole'))).toEqual([]);
  });

  it('puts every effect inside its picture, and boxes every flag', () => {
    for (const [id, list] of Object.entries(EFFECTS)) {
      for (const fx of list) {
        expect(fx.x > 0 && fx.x < 1 && fx.y > 0 && fx.y < 1, id).toBe(true);
        if (fx.kind === 'flag') expect(fx.w! > 0 && fx.h! > 0, id).toBe(true);
      }
    }
  });

  it('waves a flag smoothly, still at the pole', () => {
    for (let time = 0; time < 5000; time += 16) {
      expect(Math.abs(flagShift(time, 0))).toBe(0);
      // neither along the flag nor from one frame to the next does it jump
      expect(Math.abs(flagShift(time, 0.52) - flagShift(time, 0.5))).toBeLessThan(0.012);
      expect(Math.abs(flagShift(time + 16, 1) - flagShift(time, 1))).toBeLessThan(0.008);
    }
  });

  it('keeps every piece small and visible only as far as its alpha says', () => {
    for (const kind of Object.keys(FX_STYLE) as PieceKind[]) {
      for (let time = 0; time < 20_000; time += 137) {
        const p = fxPiece(kind, time, 0, 3);
        expect(p.alpha >= 0 && p.alpha <= 1, `${kind} alpha`).toBe(true);
        expect(p.size >= 0 && p.size <= 0.12, `${kind} size`).toBe(true);
        expect(Math.abs(p.dx) < 0.2 && Math.abs(p.dy) < 0.2, `${kind} stays by its building`).toBe(true);
      }
    }
  });
});
