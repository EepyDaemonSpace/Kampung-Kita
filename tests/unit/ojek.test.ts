import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { generateOrder, makeableGoods, orderReward, refillOrders } from '@/domain/orders/orders';
import type { GameState } from '@/domain/world/starterWorld';
import { townState as createInitialGameState } from '../fixtures/town';

const T = 1_000_000;
const MIN = 60_000;

const start = (patch: Partial<GameState> = {}) =>
  new GameController({ ...createInitialGameState(T), ...patch });
const wanted = (c: GameController) =>
  new Set(c.getState().orders.flatMap((o) => o.lines.map((l) => l.itemId)));

describe('ojek order board (GDD v3 §4.5)', () => {
  it('pays 1.4 times the goods value and a fifth of it in XP', () => {
    expect(orderReward([{ itemId: 'telur', quantity: 3 }])).toEqual({ rewardCurrency: 126, rewardXp: 18 });
  });

  it('never asks for something the player cannot make, at any level', () => {
    for (const level of [1, 5, 10, 20]) {
      const goods = makeableGoods({ ...createInitialGameState(T), level });
      for (let seed = 0; seed < 1000; seed++) {
        for (const line of generateOrder(seed, 1, goods, level).lines) {
          expect(goods).toContain(line.itemId);
        }
      }
    }
  });

  it('only counts goods whose building is owned and unlocked', () => {
    const state = createInitialGameState(T);
    expect(makeableGoods(state)).toEqual(['padi', 'beras']);
    expect(makeableGoods({ ...state, level: 4 })).toEqual(['padi', 'jagung', 'singkong', 'beras']);
  });

  it('gives the same order for the same seed and number', () => {
    expect(generateOrder(7, 3, ['padi', 'beras'], 1)).toEqual(generateOrder(7, 3, ['padi', 'beras'], 1));
  });

  it('starts with three orders and replaces a filled one', () => {
    const c = start({ inventory: { capacity: 50, items: { padi: 20, beras: 20 } } });
    expect(c.getState().orders).toHaveLength(3);
    const [first] = c.getState().orders;
    expect(c.dispatch({ type: 'COMPLETE_ORDER', orderId: first.id }).ok).toBe(true);
    expect(c.getState().currency).toBe(300 + first.rewardCurrency);
    expect(c.getState().xp).toBe(first.rewardXp);
    expect(c.getState().orders).toHaveLength(3);
    expect(c.getState().orders.map((o) => o.id)).not.toContain(first.id);
  });

  it('takes nothing when the goods are short', () => {
    const c = start();
    const [first] = c.getState().orders;
    expect(c.dispatch({ type: 'COMPLETE_ORDER', orderId: first.id })).toEqual({
      ok: false,
      error: 'INSUFFICIENT_INPUTS',
    });
    expect(c.getState().currency).toBe(300);
  });

  it('brings a skipped order back after 15 minutes', () => {
    const c = start({ inventory: { capacity: 50, items: { padi: 20, beras: 20 } } });
    const [first] = c.getState().orders;
    c.dispatch({ type: 'SKIP_ORDER', orderId: first.id, timestampMs: T });
    const fresh = c.getState().orders[0];
    expect(fresh.availableAt).toBe(T + 15 * MIN);
    expect(c.dispatch({ type: 'COMPLETE_ORDER', orderId: fresh.id })).toEqual({
      ok: false,
      error: 'ORDER_NOT_READY',
    });
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: T + 15 * MIN });
    expect(c.dispatch({ type: 'COMPLETE_ORDER', orderId: fresh.id }).ok).toBe(true);
  });

  it('replaces orders that a removed workshop made impossible', () => {
    const c = start({ orderSeed: 1 });
    // Take enough seeds that beras is on the board, then remove the mill.
    for (let i = 0; i < 20 && !wanted(c).has('beras'); i++) {
      c.dispatch({ type: 'SKIP_ORDER', orderId: c.getState().orders[0].id, timestampMs: T });
    }
    expect(wanted(c).has('beras')).toBe(true);
    c.dispatch({ type: 'REMOVE_BUILDING', buildingInstanceId: 'bldg_9' });
    expect(wanted(c).has('beras')).toBe(false);
    expect(c.getState().orders).toHaveLength(3);
  });
});

describe('a varied order board', () => {
  it('never shows two orders for the same goods when three or more can be made', () => {
    const base = createInitialGameState(1000);
    const sameAsked = [];
    for (let seed = 1; seed <= 500; seed++) {
      const state = refillOrders({ ...base, level: 2, orders: [], orderSeed: seed, orderSeq: 0 });
      const asked = state.orders.map((o) => o.lines.map((l) => l.itemId).sort().join('+'));
      if (makeableGoods(state).length >= 3 && new Set(asked).size !== asked.length) sameAsked.push(seed);
    }
    expect(sameAsked).toEqual([]);
  });
});
