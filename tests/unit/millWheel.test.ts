/** The painted water wheel of each rice mill turns (plan row 133). */
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SPRITE_MANIFEST } from '@/data/assets/spriteManifest';
import { MILL_WHEELS, wheelSpeed } from '@/game/fx/wheel';

describe('the mill wheel', () => {
  it('turns faster while the mill works than while it idles, and never backwards', () => {
    expect(wheelSpeed(true)).toBeGreaterThan(wheelSpeed(false));
    expect(wheelSpeed(false)).toBeGreaterThan(0);
  });

  it('is fitted for both mill pictures, basic and grown, and the irrigation landmark', () => {
    expect(Object.keys(MILL_WHEELS).sort()).toEqual([SPRITE_MANIFEST.bldg_rice_mill.textureKey, SPRITE_MANIFEST.up_penggilingan.textureKey, SPRITE_MANIFEST.landmark_irigasi.textureKey].sort());
  });

  it('lies inside its picture, seen at a slant, with both its layers cut', () => {
    for (const wheel of Object.values(MILL_WHEELS).flat()) {
      const key = wheel.art;
      expect(wheel.x).toBeGreaterThan(0);
      expect(wheel.x).toBeLessThan(1);
      expect(wheel.y).toBeGreaterThan(0);
      expect(wheel.y).toBeLessThan(1);
      expect(wheel.short).toBeLessThan(wheel.long);
      expect(existsSync(`src/assets/gen/fx_wheel_${key}.webp`), key).toBe(true);
      expect(existsSync(`src/assets/gen/fx_wheel_${key}_front.webp`), key).toBe(true);
      expect(existsSync(`src/assets/gen/fx_water_${key}.webp`), key).toBe(true);
      expect(wheel.water.x + wheel.water.w).toBeLessThan(1);
      expect(wheel.water.y + wheel.water.h).toBeLessThan(1);
    }
  });
});
