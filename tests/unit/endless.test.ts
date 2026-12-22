/** The level road has no end: past level 50 each level costs a little more than the last (GDD v4 §6.1). */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import type { DomainEvent } from '@/application/events/eventBus';
import { ECONOMY } from '@/data/balance/economy';
import { computeLevelFromXp, XP_THRESHOLDS, xpToReach } from '@/data/balance/progression';
import { roadAhead } from '@/domain/progression/road';
import { townState } from '../fixtures/town';

const LAST = XP_THRESHOLDS.length;

describe('XP past the last table level', () => {
  it('follows the table up to level 50 and carries on from it', () => {
    for (let level = 1; level <= LAST; level++) expect(xpToReach(level)).toBe(XP_THRESHOLDS[level - 1]);
    expect(xpToReach(LAST + 1)).toBeGreaterThan(xpToReach(LAST));
  });

  it('asks a little more for every level, by the same growth, for ever', () => {
    let previousStep = xpToReach(LAST) - xpToReach(LAST - 1);
    for (let level = LAST + 1; level <= 300; level++) {
      const step = xpToReach(level) - xpToReach(level - 1);
      expect(step).toBeGreaterThan(previousStep);
      // rounding the totals moves a step by one point at most
      expect(Math.abs(step / previousStep - ECONOMY.endless.growth)).toBeLessThan(0.001 + 2 / previousStep);
      previousStep = step;
    }
  });

  it('asks no less XP for a level than for the one before from level 8 on (waits only grow, GDD v4 §14)', () => {
    for (let level = 9; level <= 120; level++) {
      expect(xpToReach(level + 1) - xpToReach(level), `level ${level}`).toBeGreaterThanOrEqual(xpToReach(level) - xpToReach(level - 1));
    }
  });

  it('turns any XP back into its level, with no cap', () => {
    for (const level of [2, 25, 50, 51, 75, 120, 300]) {
      expect(computeLevelFromXp(xpToReach(level))).toBe(level);
      expect(computeLevelFromXp(xpToReach(level) - 1)).toBe(level - 1);
    }
  });
});

describe('levels past 50 in play', () => {
  it('pays each one, names nothing new, and keeps the next level in view', () => {
    const events: DomainEvent[] = [];
    const c = new GameController({ ...townState(1_000_000), level: 50, xp: xpToReach(50) });
    c.events.subscribe((e) => events.push(e));
    c.grantXp(xpToReach(53) - xpToReach(50));
    expect(c.getState().level).toBe(53);
    const ups = events.filter((e) => e.type === 'LEVEL_UP');
    expect(ups.map((e) => (e.type === 'LEVEL_UP' ? e.newLevel : 0))).toEqual([51, 52, 53]);
    expect(ups.every((e) => e.type === 'LEVEL_UP' && e.rewardKoin > 0 && e.unlocked.length === 0)).toBe(true);
    // the road lists unlocks, and there are none left; the XP bar still has a next level to fill
    expect(roadAhead(50)).toEqual([]);
    expect(xpToReach(54)).toBeGreaterThan(c.getState().xp);
  });
});
