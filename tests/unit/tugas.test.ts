/** Daily and weekly missions (GDD v4 §4.5, §6.6) and jamu. */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { dayKey } from '@/domain/pasar/pasar';
import type { DailyTask } from '@/domain/tugas/tugas';
import type { GameState } from '@/domain/world/starterWorld';
import { townState as createInitialGameState } from '../fixtures/town';

const T = new Date(2026, 11, 21, 9, 0).getTime(); // a Monday
const MILL = 'bldg_9';
const start = (patch: Partial<GameState> = {}) => new GameController({ ...createInitialGameState(T), level: 7, ...patch });
const task = (kind: DailyTask['kind'], goal: number, progress = 0): DailyTask => ({ kind, goal, progress, claimed: false });
const day = (list: DailyTask[], chest = false) => ({ day: dayKey(T), list, chest, swapped: false });

describe('daily missions', () => {
  it('offers an easy, a medium and a hard one the town can actually do, from level 3', () => {
    expect(start({ level: 2 }).getState().tasks.list).toEqual([]);
    for (let seed = 1; seed <= 100; seed++) {
      const list = start({ orderSeed: seed }).getState().tasks.list;
      expect(new Set(list.map((t) => t.kind)).size).toBe(3);
      expect(list.map((t) => t.kind)).not.toContain('animals'); // no coop yet
    }
  });

  it('pays each finished mission once when claimed, more for the harder ones', () => {
    const c = start({ tasks: day([task('harvest', 2), task('harvest', 3), task('harvest', 4)]) });
    for (const field of ['bldg_2', 'bldg_3', 'bldg_4', 'bldg_5']) c.dispatch({ type: 'HARVEST_CROP', buildingInstanceId: field });
    const paid = [0, 1, 2].map((index) => {
      const before = c.getState().currency;
      expect(c.dispatch({ type: 'CLAIM_TASK', index })).toMatchObject({ ok: true });
      return c.getState().currency - before;
    });
    expect(paid[0]).toBeLessThan(paid[1]);
    expect(paid[1]).toBeLessThan(paid[2]);
    expect(c.getState().jamu).toBe(1); // the hard one
    expect(c.dispatch({ type: 'CLAIM_TASK', index: 0 })).toMatchObject({ ok: false, error: 'NOT_READY' });
  });

  it('opens the daily chest when all three are done, and lights a flame', () => {
    const done = [task('harvest', 1, 1), task('orders', 1, 1), task('goods', 1, 1)];
    const c = start({ tasks: day(done) });
    const kepeng = c.getState().kepeng;
    expect(c.dispatch({ type: 'CLAIM_CHEST' })).toMatchObject({ ok: true });
    expect(c.getState().kepeng).toBeGreaterThan(kepeng);
    expect(c.getState().streak.flames).toBe(1);
    expect(c.dispatch({ type: 'CLAIM_CHEST' })).toMatchObject({ ok: false });
    expect(start({ tasks: day([task('harvest', 1), ...done.slice(1)]) }).dispatch({ type: 'CLAIM_CHEST' })).toMatchObject({ ok: false, error: 'NOT_READY' });
  });

  it('earns league points for each mission claimed, and none for the chest (GDD v4 §6.7)', () => {
    const done = [task('harvest', 1, 1), task('orders', 1, 1), task('goods', 1, 1)];
    const c = start({ level: 8, tasks: day(done) });
    for (const index of [0, 1, 2]) c.dispatch({ type: 'CLAIM_TASK', index });
    expect(c.getState().league.points).toBe(3 * ECONOMY.league.missionPoints);
    c.dispatch({ type: 'CLAIM_CHEST' });
    expect(c.getState().league.points).toBe(3 * ECONOMY.league.missionPoints);
  });

  it('lets one mission a day be swapped for another', () => {
    const c = start();
    const before = c.getState().tasks.list.map((t) => t.kind);
    expect(c.dispatch({ type: 'SWAP_TASK', index: 0 })).toMatchObject({ ok: true });
    expect(c.getState().tasks.list[0].kind).not.toBe(before[0]);
    expect(c.dispatch({ type: 'SWAP_TASK', index: 1 })).toMatchObject({ ok: false, error: 'ALREADY_DONE' });
  });
});

describe('weekly missions', () => {
  it('has five from level 8, and three done open the chest once', () => {
    expect(start().getState().weekly.list).toEqual([]);
    const c = start({ level: 8 });
    expect(c.getState().weekly.list).toHaveLength(5);
    const list = c.getState().weekly.list.map((t, i) => (i < 3 ? { ...t, progress: t.goal } : t));
    c.dispatch({ type: 'HYDRATE_STATE', state: { ...c.getState(), weekly: { ...c.getState().weekly, list } } });
    expect(c.dispatch({ type: 'CLAIM_WEEKLY' })).toMatchObject({ ok: true });
    expect(c.dispatch({ type: 'CLAIM_WEEKLY' })).toMatchObject({ ok: false });
  });
});

describe('jamu', () => {
  it('finishes a timer, and is kept when there is nothing to finish', () => {
    const c = start({ jamu: 1 });
    expect(c.dispatch({ type: 'USE_JAMU', target: { kind: 'workshop', buildingInstanceId: MILL } })).toMatchObject({ ok: false, error: 'NOTHING_TO_FINISH' });
    expect(c.getState().jamu).toBe(1);
    const planted = start({ jamu: 1 });
    planted.dispatch({ type: 'PLANT_CROP', buildingInstanceId: 'bldg_6', cropId: 'padi', timestampMs: T });
    expect(planted.dispatch({ type: 'USE_JAMU', target: { kind: 'field', buildingInstanceId: 'bldg_6' } })).toMatchObject({ ok: true });
    expect(planted.getState().jamu).toBe(0);
  });
});
