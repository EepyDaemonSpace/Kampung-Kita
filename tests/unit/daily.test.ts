/** Login gift, streak and express orders (GDD v4 §4.4, §4.5). */
import { describe, expect, it } from 'vitest';
import { chainMinutes, expressDurationMs, refreshExpress, fillExpress } from '@/domain/daily/express';
import { claimLogin, loginReward } from '@/domain/daily/login';
import { flamesOn, streakFullDay, streakBonus } from '@/domain/daily/streak';
import { townState } from '../fixtures/town';

const DAY = 86_400_000;
const at = (y: number, m: number, d: number, h = 9) => new Date(y, m, d, h).getTime();
const town = (patch = {}) => ({ ...townState(at(2026, 0, 5)), level: 9, known: ['padi', 'beras', 'jagung', 'singkong', 'cabai', 'kedelai'], ...patch });

describe('login gift', () => {
  it('pays each day once and a missed day does not restart the ladder', () => {
    const first = claimLogin(town());
    expect(first.ok).toBe(true);
    expect(first.state.currency).toBe(town().currency + loginReward(1, 9).koin);
    expect(claimLogin(first.state)).toMatchObject({ ok: false, error: 'ALREADY_CLAIMED' });
    const later = claimLogin({ ...first.state, lastSimAt: first.state.lastSimAt + 3 * DAY });
    expect(later.state.login.step).toBe(2);
  });

  it('pays nothing again when the clock is set back, and only from level 2', () => {
    const claimed = claimLogin(town()).state;
    expect(claimLogin({ ...claimed, lastSimAt: claimed.lastSimAt - 2 * DAY })).toMatchObject({ ok: false });
    expect(claimLogin(town({ level: 1 }))).toMatchObject({ ok: false, error: 'LOCKED' });
  });

  it('makes the seventh day the big one, then starts over', () => {
    expect(loginReward(7, 10).koin).toBeGreaterThan(loginReward(6, 10).koin);
    expect(loginReward(8, 10)).toEqual(loginReward(1, 10));
  });
});

describe('semangat streak', () => {
  it('adds a flame for each full day up to five, and a missed day costs one', () => {
    let state = town();
    for (let i = 0; i < 7; i++) state = streakFullDay({ ...state, lastSimAt: at(2026, 0, 5 + i) });
    expect(state.streak.flames).toBe(5);
    expect(streakBonus(state)).toBeCloseTo(0.15);
    expect(flamesOn(state, at(2026, 0, 12))).toBe(5); // today not done yet: nothing lost
    expect(flamesOn(state, at(2026, 0, 13))).toBe(4);
    expect(flamesOn(state, at(2026, 0, 30))).toBe(0);
  });
});

describe('express orders', () => {
  it('gives at most three, all makeable in the time allowed, from level 4', () => {
    expect(refreshExpress(town({ level: 3 })).express.orders).toHaveLength(0);
    for (let seed = 1; seed <= 200; seed++) {
      const state = refreshExpress(town({ orderSeed: seed }));
      expect(state.express.orders).toHaveLength(3);
      expect(new Set(state.express.orders.map((o) => o.lines.map((l) => l.itemId).sort().join())).size).toBe(3);
      for (const order of state.express.orders) {
        for (const line of order.lines) expect(chainMinutes(line.itemId)).toBeLessThanOrEqual(120);
        expect(order.expiresAt - state.lastSimAt).toBe(expressDurationMs(order.lines.map((l) => l.itemId)));
      }
    }
  });

  it('pays 1.8 times when filled, and a missed one just leaves until another comes', () => {
    const state = refreshExpress(town({ inventory: { capacity: 5000, items: Object.fromEntries(['padi', 'beras', 'jagung', 'singkong', 'cabai', 'kedelai'].map((id) => [id, 99])) } }));
    const [order] = state.express.orders;
    const sent = fillExpress(state, order.id);
    expect(sent.ok).toBe(true);
    expect(sent.state.currency).toBe(state.currency + order.rewardCurrency);
    expect(sent.state.express.orders).toHaveLength(2);

    // just after the longest of them has run out: the wait for another has started
    const lastOut = Math.max(...state.express.orders.map((o) => o.expiresAt));
    const late = refreshExpress({ ...state, lastSimAt: lastOut + 60_000 });
    expect(late.express.orders).toHaveLength(0);
    expect(late.currency).toBe(state.currency);
    const after = refreshExpress({ ...late, lastSimAt: late.lastSimAt + 21 * 60_000 });
    expect(after.express.orders).toHaveLength(3);
  });
});
