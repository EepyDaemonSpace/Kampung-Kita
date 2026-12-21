/** Express orders and the login gift through the controller (GDD v4 §4.4, §4.5). */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { townState } from '../fixtures/town';

const T = new Date(2026, 11, 21, 9, 0).getTime();
const items = Object.fromEntries(['padi', 'beras', 'jagung', 'singkong', 'cabai', 'kedelai'].map((id) => [id, 99]));

describe('express orders in the game', () => {
  it('appear by themselves and pay koin and XP when sent', () => {
    const c = new GameController({ ...townState(T), level: 9, inventory: { capacity: 5000, items }, known: Object.keys(items) });
    const [order] = c.getState().express.orders;
    const { currency, xp } = c.getState();
    expect(c.dispatch({ type: 'FILL_EXPRESS', orderId: order.id })).toMatchObject({ ok: true });
    expect(c.getState().currency).toBeGreaterThanOrEqual(currency + order.rewardCurrency);
    expect(c.getState().xp).toBe(xp + order.rewardXp);
    expect(c.getState().express.orders).toHaveLength(3); // another takes its place
  });
});

describe('the login gift in the game', () => {
  it('is claimed once a day', () => {
    const c = new GameController({ ...townState(T), level: 5 });
    expect(c.dispatch({ type: 'CLAIM_LOGIN' })).toMatchObject({ ok: true });
    expect(c.dispatch({ type: 'CLAIM_LOGIN' })).toMatchObject({ ok: false, error: 'ALREADY_CLAIMED' });
  });
});
