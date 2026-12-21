import { describe, expect, it } from 'vitest';
import { daylightAt } from '@/domain/daylight/daylight';

const at = (h: number, m = 0) => daylightAt(h * 60 + m);

describe('day and night', () => {
  it('leaves midday untouched and blends between its times', () => {
    expect(at(12).alpha).toBe(0);
    expect(at(5, 15).alpha).toBeCloseTo(0.245);
    expect([at(23).alpha, at(2).alpha]).toEqual([0.35, 0.35]);
  });

  it('lights the lamps from six in the evening to half past five', () => {
    expect([at(17, 59).glow, at(18).glow, at(2).glow, at(5, 30).glow]).toEqual([false, true, true, false]);
  });
});
