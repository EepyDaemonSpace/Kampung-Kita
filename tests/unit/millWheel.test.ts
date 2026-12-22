/** The rice mill's wheel turns, over the picture's baked one (plan row 133). */
import { describe, expect, it } from 'vitest';
import { WHEEL, wheelSpeed } from '@/game/fx/wheel';

describe('the mill wheel', () => {
  it('turns faster while the mill works than while it idles, and never backwards', () => {
    expect(wheelSpeed(true)).toBeGreaterThan(wheelSpeed(false));
    expect(wheelSpeed(false)).toBeGreaterThan(0);
  });

  it('sits inside the mill picture and is a little taller than wide, as the baked wheel is', () => {
    expect(WHEEL.x).toBeGreaterThan(0);
    expect(WHEEL.x).toBeLessThan(1);
    expect(WHEEL.y).toBeGreaterThan(0);
    expect(WHEEL.y).toBeLessThan(1);
    expect(WHEEL.ry * 180).toBeGreaterThan(WHEEL.rx * 256);
  });
});
