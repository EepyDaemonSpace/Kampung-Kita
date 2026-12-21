import { describe, expect, it } from 'vitest';
import { rewardsBetween } from '@/ui/fx/rewards';
import { popScale, POP_MS, sway } from '@/game/fx/motion';
import { townState } from '../fixtures/town';

describe('what flies to the top bar', () => {
  const before = townState(0);

  it('sends koin, XP stars and goods that were just gained', () => {
    const after = { ...before, currency: before.currency + 500, xp: before.xp + 3, inventory: { ...before.inventory, items: { padi: 2 } } };
    expect(rewardsBetween(before, after)).toEqual([
      { kind: 'coin', count: 6 },
      { kind: 'xp', count: 3 },
      { kind: 'item', item: 'padi', count: 2 },
    ]);
  });

  it('sends nothing for spending, or for the clock ticking', () => {
    expect(rewardsBetween(before, { ...before, currency: before.currency - 10, lastSimAt: before.lastSimAt + 1000 })).toEqual([]);
  });
});

describe('motion on the map', () => {
  it('pops a new building from flat to its size and then holds still', () => {
    expect(popScale(0).y).toBeLessThan(1);
    expect(popScale(POP_MS / 3).y).toBeGreaterThan(1);
    expect(popScale(POP_MS)).toEqual({ x: 1, y: 1 });
  });

  it('sways a little, each plant in its own time', () => {
    for (let t = 0; t < 5000; t += 250) expect(Math.abs(sway(t, 3))).toBeLessThanOrEqual(2.5);
    expect(sway(1000, 1)).not.toBe(sway(1000, 2));
  });
});
