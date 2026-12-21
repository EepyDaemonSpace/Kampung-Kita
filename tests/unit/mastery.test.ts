import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { masteryLevel, slotsOf } from '@/domain/production/mastery';
import { townState } from '../fixtures/town';
import type { GameState } from '@/domain/world/starterWorld';

const NOW = 1_000_000;
const HOUR = 3_600_000;
const start = (patch: Partial<GameState> = {}) =>
  new GameController({ ...townState(NOW), level: 9, currency: 2000, inventory: { capacity: 500, items: { padi: 200 } }, ...patch });
const mill = (c: GameController) => c.getState().factories[0];
/** Queues one rice batch and returns how long it takes. */
const queue = (c: GameController) => {
  c.dispatch({ type: 'START_PRODUCTION', buildingInstanceId: mill(c).buildingInstanceId, recipeId: 'beras', timestampMs: c.getState().lastSimAt });
  const job = mill(c).jobs.at(-1)!;
  return job.readyAt - job.startedAt;
};
/** One batch, collected: how much rice came out. */
const batch = (c: GameController) => {
  const before = c.getState().inventory.items.beras ?? 0;
  queue(c);
  c.dispatch({ type: 'ADVANCE_TIME', nowMs: c.getState().lastSimAt + HOUR });
  c.dispatch({ type: 'COLLECT_PRODUCTION', buildingInstanceId: mill(c).buildingInstanceId });
  return (c.getState().inventory.items.beras ?? 0) - before;
};

describe('workshop mastery', () => {
  it('counts collected batches per workshop type: the 10th makes the next one 10% faster', () => {
    expect([9, 10, 30, 60].map(masteryLevel)).toEqual([0, 1, 2, 3]);
    const c = start({ mastery: { penggilingan: { batches: 9 } } });
    const slow = queue(c);
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: c.getState().lastSimAt + HOUR });
    c.dispatch({ type: 'COLLECT_PRODUCTION', buildingInstanceId: mill(c).buildingInstanceId });
    expect(c.getState().mastery.penggilingan.batches).toBe(10);
    expect(queue(c)).toBeCloseTo(slow * 0.9);
  });

  it('lets a speciality be chosen at 30, free once and 500 koin to change', () => {
    const c = start({ mastery: { penggilingan: { batches: 29 } } });
    const choose = (speciality: 'cepat' | 'banyak') => c.dispatch({ type: 'CHOOSE_SPECIALITY', workshopType: 'penggilingan', speciality });
    expect(choose('cepat')).toMatchObject({ ok: false, error: 'MASTERY_TOO_LOW' });
    c.dispatch({ type: 'HYDRATE_STATE', state: { ...c.getState(), mastery: { penggilingan: { batches: 30 } } } });
    choose('cepat');
    expect(c.getState().currency).toBe(2000);
    choose('banyak');
    expect(c.getState().currency).toBe(1500);
  });

  it('gives one more on every 4th batch for Banyak', () => {
    const c = start({ mastery: { penggilingan: { batches: 30, speciality: 'banyak' } } });
    const made = [0, 1].map(() => batch(c)); // batches 31 and 32
    expect(made[1]).toBe(made[0] + 1);
  });

  it('adds a free slot at 60, kept when the workshop is rebuilt', () => {
    const c = start({ mastery: { penggilingan: { batches: 60 } } });
    expect(slotsOf(c.getState(), mill(c))).toBe(mill(c).slots + 1);
    expect(slotsOf(c.getState(), { ...mill(c), buildingInstanceId: 'rebuilt', slots: ECONOMY.queue.maxSlots })).toBe(ECONOMY.queue.maxSlots + 1);
  });
});
