import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY, priceOf } from '@/data/balance/economy';
import { makeableGoods } from '@/domain/orders/orders';
import type { GameState } from '@/domain/world/starterWorld';
import { townState as createInitialGameState } from '../fixtures/town';
import { createSavePayload, parseAndMigrateSave } from '@/persistence/migrations/saveSchema';

const T = 1_000_000;
const TRIP = 120 * 60_000;
const stock = { capacity: 200, items: { padi: 60, beras: 60, jagung: 60, singkong: 60 } };

const start = (patch: Partial<GameState> = {}) =>
  new GameController({ ...createInitialGameState(T), level: 5, inventory: stock, ...patch });
const train = (c: GameController) => c.getState().train!;
const load = (c: GameController, index: number) =>
  c.dispatch({ type: 'LOAD_WAGON', index, timestampMs: T });
const materialCount = (c: GameController) =>
  Object.values(c.getState().materials).reduce((a, b) => a + b, 0);

describe('kereta api (GDD v3 §4.6)', () => {
  it('arrives at level 5 with three requests the town can make', () => {
    expect(start({ level: 4 }).getState().train).toBeNull();
    const c = start();
    expect(train(c).wagons).toHaveLength(3);
    for (const w of train(c).wagons) expect(makeableGoods(c.getState())).toContain(w.itemId);
  });

  it('comes back 120 minutes after leaving full, with half the value and 3 materials', () => {
    const c = start({ materials: {} });
    const value = train(c).wagons.reduce((sum, w) => sum + priceOf(w.itemId) * w.quantity, 0);
    // past the early window, so the plain price is what is measured (the early bonus is in earlyBonus.test.ts)
    const LATE = (ECONOMY.early.trainMinutes + 1) * 60_000;
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: T + LATE });
    [0, 1, 2].forEach((i) => expect(c.dispatch({ type: 'LOAD_WAGON', index: i, timestampMs: T + LATE }).ok).toBe(true));
    expect(train(c).returnsAt).toBe(T + LATE + TRIP);

    c.dispatch({ type: 'ADVANCE_TIME', nowMs: T + LATE + TRIP - 1 });
    expect(c.dispatch({ type: 'UNLOAD_TRAIN' })).toEqual({ ok: false, error: 'TRAIN_AWAY' });
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: T + LATE + TRIP });
    const before = c.getState().currency;
    expect(c.dispatch({ type: 'UNLOAD_TRAIN' }).ok).toBe(true);
    expect(c.getState().currency).toBe(before + Math.round(value * 0.5));
    expect(materialCount(c)).toBe(3);
    expect(train(c).returnsAt).toBeNull();
    expect(train(c).wagons.every((w) => !w.loaded)).toBe(true);
  });

  it('takes a wagon at a time and keeps what is loaded through a save', () => {
    const c = start();
    load(c, 0);
    expect(load(c, 0)).toEqual({ ok: false, error: 'WAGON_LOADED' });
    const res = parseAndMigrateSave(createSavePayload(c.getState() as GameState, 1, T));
    expect(res.ok && res.payload.state.train?.wagons[0].loaded).toBe(true);
  });

  it('refuses a wagon the lumbung cannot fill', () => {
    const c = start({ inventory: { capacity: 50, items: {} } });
    expect(load(c, 0)).toEqual({ ok: false, error: 'INSUFFICIENT_INPUTS' });
  });

  it('lets one request per trip be swapped', () => {
    const c = start();
    expect(c.dispatch({ type: 'SWAP_WAGON', index: 1 }).ok).toBe(true);
    expect(c.dispatch({ type: 'SWAP_WAGON', index: 2 })).toEqual({ ok: false, error: 'ALREADY_SWAPPED' });
  });
});
