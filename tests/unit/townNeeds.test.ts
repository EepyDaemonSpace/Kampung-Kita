/** The town that eats and works (GDD v4 §4.2, §6.2-§6.4, phase E). */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { coverage, foodNow, happiness, mood, needScores, taxDue } from '@/domain/town/happiness';
import { staffed } from '@/domain/town/workers';
import type { GameState } from '@/domain/world/starterWorld';
import { townState } from '../fixtures/town';

const NOW = new Date(2026, 11, 21, 9).getTime();
const HOUR = 3_600_000;
const start = (patch: Partial<GameState> = {}) =>
  new GameController({ ...townState(NOW), level: 9, population: 40, food: { value: 80, at: NOW }, taxAt: NOW, ...patch });
const later = (c: GameController, hours: number) => c.dispatch({ type: 'ADVANCE_TIME', nowMs: c.getState().lastSimAt + hours * HOUR });

describe('food', () => {
  it('drains with time, for at most a night, and takes nothing with it', () => {
    const c = start();
    later(c, 1);
    expect(foodNow(c.getState())).toBeLessThan(80);
    later(c, 7);
    const night = foodNow(c.getState());
    later(c, 24 * 7);
    // a week away costs one more night, no more
    expect(foodNow(c.getState())).toBeCloseTo(night - (ECONOMY.needs.drainBase + 40 / ECONOMY.needs.drainPerPeople) * 8, 1);
    expect(c.getState().population).toBe(40);
    expect(c.getState().world.buildings).toHaveLength(13);
  });

  it('is refilled from the lumbung, and a full town takes no more', () => {
    const c = start({ food: { value: 10, at: NOW }, inventory: { capacity: 500, items: { beras: 100 } } });
    expect(c.dispatch({ type: 'FEED_TOWN', itemId: 'beras', quantity: 5 })).toMatchObject({ ok: true });
    expect(foodNow(c.getState())).toBeGreaterThan(10);
    c.dispatch({ type: 'FEED_TOWN', itemId: 'beras', quantity: 90 });
    expect(c.dispatch({ type: 'FEED_TOWN', itemId: 'beras', quantity: 1 })).toMatchObject({ ok: false, error: 'TOWN_FULL' });
  });
});

describe('civic needs', () => {
  it('are met by one finished building anywhere in the village', () => {
    const c = start();
    expect(coverage(c.getState(), 'sumur')).toBe(0);
    c.dispatch({ type: 'PLACE_BUILDING', definitionId: 'sumur', originX: 0, originY: 8, timestampMs: NOW }); // the house stands at 6,3: well out of the old reach
    later(c, 1);
    expect(coverage(c.getState(), 'sumur')).toBe(100);
    expect(needScores(c.getState()).map((n) => n.need)).toEqual(['food', 'sumur', 'pos_ronda']);
  });

  it('a building still going up leaves its need at the unbuilt score, not zero', () => {
    const c = start();
    c.dispatch({ type: 'PLACE_BUILDING', definitionId: 'pos_ronda', originX: 8, originY: 6, timestampMs: NOW });
    const post = c.getState().world.buildings.find((b) => b.definitionId === 'pos_ronda')!;
    expect(post.readyAt).toBeGreaterThan(NOW);
    expect(needScores(c.getState()).find((n) => n.need === 'pos_ronda')?.score).toBe(ECONOMY.needs.unbuiltScore);
    later(c, 1);
    expect(needScores(c.getState()).find((n) => n.need === 'pos_ronda')?.score).toBe(coverage(c.getState(), 'pos_ronda'));
  });

  it('nothing is asked before level 5', () => {
    expect(needScores(start({ level: 4 }).getState())).toEqual([]);
    expect(happiness(start({ level: 4 }).getState())).toBe(ECONOMY.needs.content);
  });

  it('an unhappy town cannot take new homes until it is fed', () => {
    const c = start({ food: { value: 0, at: NOW }, population: 20 }); // room under the limit
    expect(c.dispatch({ type: 'PLACE_BUILDING', definitionId: 'rumah', originX: 7, originY: 7, timestampMs: NOW })).toMatchObject({ ok: false, error: 'TOWN_UNHAPPY' });
  });
});

describe('tax', () => {
  it('piles up for eight hours at most and is collected once', () => {
    const c = start();
    later(c, 2);
    const two = taxDue(c.getState());
    later(c, 30);
    expect(taxDue(c.getState())).toBeGreaterThan(two);
    expect(taxDue(c.getState())).toBeLessThanOrEqual(40 * ECONOMY.needs.taxPerResidentHour * 8 * 1.15);
    const before = c.getState().currency;
    const due = taxDue(c.getState());
    expect(c.dispatch({ type: 'COLLECT_TAX' })).toMatchObject({ ok: true });
    expect(c.getState().currency).toBe(before + due);
    expect(c.dispatch({ type: 'COLLECT_TAX' })).toMatchObject({ ok: false });
  });
});

describe('workers', () => {
  const few = () => start({ population: 10, grantedWorkers: 0, inventory: { capacity: 500, items: { padi: 50 } } });

  it('run the oldest buildings first, and a stopped one frees its hands', () => {
    const c = few(); // two workers: just enough for the mill
    expect([...staffed(c.getState())]).toEqual(['bldg_9']);
    expect(c.dispatch({ type: 'TOGGLE_RUNNING', buildingInstanceId: 'bldg_9' })).toMatchObject({ ok: true });
    expect([...staffed(c.getState())]).toEqual([]);
    expect(c.dispatch({ type: 'START_PRODUCTION', buildingInstanceId: 'bldg_9', recipeId: 'beras', timestampMs: NOW })).toMatchObject({ ok: false, error: 'NO_WORKERS' });
  });

  it('are not asked for before level 5', () => {
    const c = start({ level: 4, population: 0, grantedWorkers: 0, inventory: { capacity: 500, items: { padi: 50 } } });
    expect(c.dispatch({ type: 'START_PRODUCTION', buildingInstanceId: 'bldg_9', recipeId: 'beras', timestampMs: NOW })).toMatchObject({ ok: true });
  });
});

describe('building levels', () => {
  it('make a workshop faster and hungrier for workers', () => {
    const c = start({ level: 12, currency: 100_000, materials: { paku: 9, papan: 9, genteng: 9 }, inventory: { capacity: 500, items: { padi: 50 } } });
    expect(c.dispatch({ type: 'UPGRADE_BUILDING', buildingInstanceId: 'bldg_9' })).toMatchObject({ ok: true });
    later(c, 1);
    const mill = c.getState().world.buildings.find((b) => b.instanceId === 'bldg_9')!;
    expect(mill.level).toBe(2);
    c.dispatch({ type: 'START_PRODUCTION', buildingInstanceId: 'bldg_9', recipeId: 'beras', timestampMs: c.getState().lastSimAt });
    const job = c.getState().factories[0].jobs[0];
    expect(job.readyAt - job.startedAt).toBeLessThan(ECONOMY.recipes.beras.minutes * 60_000);
  });
});

describe('a need that has just appeared', () => {
  it('counts as half met until the town has built for it, so it cannot sour the town by itself', () => {
    const c = start({ level: 20 }); // every need unlocked, only food looked after
    expect(mood(happiness(c.getState()))).not.toBe('unhappy');
  });
});
