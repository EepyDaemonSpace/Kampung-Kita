import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { priceOf } from '@/data/balance/economy';
import type { GameState } from '@/domain/world/starterWorld';
import { townState as createInitialGameState } from '../fixtures/town';
import { createSavePayload, parseAndMigrateSave } from '@/persistence/migrations/saveSchema';

const T = new Date(2026, 11, 20, 9, 0).getTime();
const DAY = 24 * 60 * 60_000;
const start = (patch: Partial<GameState> = {}) =>
  new GameController({ ...createInitialGameState(T), level: 10, ...patch });
const offers = (c: GameController) => c.getState().market.offers;
const take = (c: GameController, index: number) => c.dispatch({ type: 'TAKE_OFFER', index });

describe('pasar tradisional (GDD v3 §4.10)', () => {
  it('opens at level 10 with two things to buy and two to sell', () => {
    expect(offers(start({ level: 9 }))).toEqual([]);
    expect(offers(start()).map((o) => o.kind)).toEqual(['buy', 'buy', 'sell', 'sell']);
  });

  it('keeps the same offers after a reload and changes them the next day', () => {
    const c = start();
    const today = offers(c);
    const res = parseAndMigrateSave(createSavePayload(c.getState() as GameState, 1, T));
    expect(res.ok && res.payload.state.market.offers).toEqual(today);
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: T + 60_000 });
    expect(offers(c)).toEqual(today);
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: T + DAY });
    expect(c.getState().market.day).toBe(20261221);
    expect(offers(c).every((o) => !o.taken)).toBe(true);
  });

  it('sells one material for 150 koin, once', () => {
    const c = start({ currency: 400 });
    const offer = offers(c)[0];
    expect(take(c, 0).ok).toBe(true);
    expect(c.getState().currency).toBe(250);
    expect(c.getState().materials[offer.itemId]).toBe(1);
    expect(take(c, 0)).toEqual({ ok: false, error: 'OFFER_TAKEN' });
  });

  it('buys goods at full price, and only if the lumbung has them', () => {
    const c = start({ inventory: { capacity: 50, items: {} } });
    const offer = offers(c)[2];
    expect(take(c, 2)).toEqual({ ok: false, error: 'INSUFFICIENT_INPUTS' });
    c.dispatch({
      type: 'HYDRATE_STATE',
      state: { ...c.getState(), inventory: { capacity: 50, items: { [offer.itemId]: offer.quantity } } },
    });
    expect(take(c, 2).ok).toBe(true);
    expect(c.getState().currency).toBe(300 + priceOf(offer.itemId) * offer.quantity);
  });
});
