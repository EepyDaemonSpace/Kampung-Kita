/** Animals in the pens move on their own, inside their yard. */
import { describe, expect, it } from 'vitest';
import { CRITTERS, critterPose } from '@/data/assets/critters';
import { STARTER_LIVESTOCK } from '@/domain/livestock/livestock';

describe('pen animals', () => {
  it('every building that keeps animals has one to show', () => {
    for (const id of Object.keys(STARTER_LIVESTOCK)) expect(CRITTERS[id], id).toBeDefined();
  });

  it('stays in the yard, and faces the way it walks', () => {
    for (const critter of Object.values(CRITTERS)) {
      for (let t = 0; t < 60_000; t += 250) {
        const at = critterPose(critter, 1, t, true);
        expect(Math.abs(at.x - critter.yard.x)).toBeLessThanOrEqual(critter.yard.rx + 0.001);
        expect(Math.abs(at.y - critter.yard.y)).toBeLessThanOrEqual(critter.yard.ry + critter.hop + 0.001);
        const next = critterPose(critter, 1, t + 1, true).x - at.x;
        if (Math.abs(next) > 1e-4) expect(at.facingLeft).toBe(next < 0);
      }
    }
  });

  it('stands still when hungry', () => {
    const hen = CRITTERS.kandang_ayam;
    expect(critterPose(hen, 0, 1000, false)).toEqual(critterPose(hen, 0, 9000, false));
  });
});
