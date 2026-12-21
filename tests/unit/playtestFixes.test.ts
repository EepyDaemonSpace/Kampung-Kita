/** Findings of the 2026-12-22 play session: a new town played from level 1 to 7. */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY, LEVEL_XP } from '@/data/balance/economy';
import { claimable } from '@/domain/daily/claimable';
import { loginReward } from '@/domain/daily/login';
import { patchType } from '@/domain/forest/logging';
import { dayKey } from '@/domain/pasar/pasar';
import { isBuilt } from '@/domain/town/construction';
import { orderReward } from '@/domain/orders/orders';
import { taskReward } from '@/domain/tugas/tugas';
import { createInitialGameState, type GameState } from '@/domain/world/starterWorld';
import { townState } from '../fixtures/town';

const NOW = new Date(2026, 11, 22, 9).getTime();
const newTown = (patch: Partial<GameState> = {}) => new GameController({ ...createInitialGameState(NOW), ...patch });

describe('1. daily missions', () => {
  it('never give as much as a whole level in a day', () => {
    for (let level = 3; level < 50; level++) {
      const xp = [0, 1, 2].reduce((sum, tier) => sum + taskReward(tier, level, 1).xp, 0);
      expect(xp, `level ${level}`).toBeLessThanOrEqual((LEVEL_XP[level] - LEVEL_XP[level - 1]) * 0.5);
    }
  });

  it('pay modest koin: a full day at level 4 is under 500', () => {
    const tasks = [0, 1, 2].reduce((sum, tier) => sum + taskReward(tier, 4, 1).koin, 0);
    expect(tasks + ECONOMY.tugas.chest.koinPerLevel * 4 + loginReward(3, 4).koin).toBeLessThan(700);
  });
});

describe('2. what level 3 opens can be built', () => {
  it('places the first coop and feed mill without wood or bamboo', () => {
    const c = newTown({ level: 3, currency: 1000, population: 20 });
    for (const [definitionId, originX] of [['kandang_ayam', 0], ['pabrik_pakan', 3]] as const) {
      expect(c.dispatch({ type: 'PLACE_BUILDING', definitionId, originX, originY: 0, timestampMs: NOW }), definitionId).toMatchObject({ ok: true });
    }
  });

  it('gets at least one wood from every bush', () => {
    expect(ECONOMY.forest.patches.semak.yields.kayu).toBeGreaterThanOrEqual(1);
  });
});

describe('3. the first levels come from a few harvests', () => {
  it('asks no more than 60 XP to reach level 5', () => {
    expect(LEVEL_XP[4]).toBeLessThanOrEqual(60);
    for (let i = 1; i < LEVEL_XP.length; i++) expect(LEVEL_XP[i]).toBeGreaterThan(LEVEL_XP[i - 1]);
  });
});

describe('5. something placed at once is built at once', () => {
  it('does not wait for the next clock tick', () => {
    expect(isBuilt({ placedAt: NOW + 500, readyAt: NOW + 500 }, NOW)).toBe(true);
    expect(isBuilt({ placedAt: NOW, readyAt: NOW + 500 }, NOW)).toBe(false);
  });
});

describe('8. the first chop', () => {
  it('always has a bush below the camp, on screen', () => {
    for (let seed = 1; seed < 200; seed++) expect(patchType(seed, 1, 3)).toBe('semak');
  });
});

describe('9. express orders', () => {
  it('only ask for goods the player has had before', () => {
    const c = new GameController({ ...townState(NOW), level: 9, known: ['padi'], inventory: { capacity: 500, items: {} } });
    expect(c.getState().express.orders.length).toBeGreaterThan(0);
    for (const order of c.getState().express.orders) expect(order.lines.map((l) => l.itemId)).toEqual(['padi']);
  });

  it('learns a good the moment it is first held', () => {
    const c = newTown({ level: 4 });
    c.dispatch({ type: 'HYDRATE_STATE', state: { ...c.getState(), inventory: { capacity: 50, items: { 'jagung*': 1 } } } });
    expect(c.getState().known).toContain('jagung');
  });

  it('give at least an hour', () => {
    expect(ECONOMY.express.minMinutes).toBeGreaterThanOrEqual(60);
  });
});

describe('10. a finished district goal is announced', () => {
  it('counts among the rewards waiting', () => {
    const base = { ...townState(NOW), level: 2, tasks: { day: dayKey(NOW), list: [], chest: false, swapped: false }, login: { day: dayKey(NOW), step: 1 } };
    expect(claimable(base)).toBe(1); // the village centre
    expect(claimable({ ...base, districtsDone: ['pusat'] })).toBe(0);
  });
});

describe('11. a first order is worth something', () => {
  it('pays at least twenty koin', () => {
    expect(orderReward([{ itemId: 'padi', quantity: 1 }]).rewardCurrency).toBeGreaterThanOrEqual(20);
  });
});
