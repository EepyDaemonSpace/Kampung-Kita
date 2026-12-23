/** Dana Desa: an endless village fund that takes koin for stars (GDD v4 §4.3, §6.8). */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { danaBonus, danaCost, danaStars, nextTier } from '@/domain/projects/dana';
import { orderPay } from '@/domain/season/fieldRules';
import { districts } from '@/domain/world/districts';
import type { GameState } from '@/domain/world/starterWorld';
import { townState } from '../fixtures/town';

const NOW = new Date(2026, 11, 21, 9).getTime();
const D = ECONOMY.dana;
const start = (patch: Partial<GameState> = {}) => new GameController({ ...townState(NOW), level: D.level, currency: 10_000_000, ...patch });
const give = (c: GameController, tier: number, quantity = danaCost(tier)) => c.dispatch({ type: 'CONTRIBUTE', projectId: `dana_${tier}`, kind: 'koin', quantity });
const done = (tiers: number): GameState['projects'] =>
  Object.fromEntries(Array.from({ length: tiers }, (_, i) => [`dana_${i + 1}`, { koin: danaCost(i + 1), goods: {}, materials: {}, done: true }]));

describe('the cost of a tier', () => {
  it('rises with every tier and never stops (no last tier)', () => {
    for (let n = 2; n <= 500; n++) expect(danaCost(n)).toBeGreaterThan(danaCost(n - 1));
    expect(danaCost(1)).toBe(D.koin);
    expect(Number.isFinite(danaCost(500))).toBe(true);
  });
});

describe('giving to the fund', () => {
  it('opens at its level', () => {
    expect(give(start({ level: D.level - 1 }), 1)).toMatchObject({ ok: false, error: 'LOCKED' });
  });

  it('takes tiers in order', () => {
    expect(give(start(), 2)).toMatchObject({ ok: false, error: 'LOCKED' });
  });

  it('keeps what was given when a tier is paid in parts, and finishes on the last koin', () => {
    const c = start();
    const before = c.getState().currency;
    expect(give(c, 1, 1000)).toMatchObject({ ok: true });
    expect(c.getState().currency).toBe(before - 1000);
    expect(danaStars(c.getState())).toBe(0);
    expect(give(c, 1, danaCost(1) - 1000)).toMatchObject({ ok: true });
    expect(danaStars(c.getState())).toBe(1);
    expect(nextTier(c.getState())).toBe(2);
  });

  it('pays Kepeng once for a finished tier and refuses to take more for it', () => {
    const c = start();
    const kepeng = c.getState().kepeng;
    give(c, 1);
    expect(c.getState().kepeng).toBe(kepeng + D.kepeng);
    expect(give(c, 1, 1)).toMatchObject({ ok: false });
    expect(c.getState().kepeng).toBe(kepeng + D.kepeng);
  });

  it('refuses a gift larger than what is left, or than the player has', () => {
    expect(give(start(), 1, danaCost(1) + 1)).toMatchObject({ ok: false, error: 'OVERPAY' });
    expect(give(start({ currency: 10 }), 1, 11)).toMatchObject({ ok: false, error: 'INSUFFICIENT_CURRENCY' });
  });

  it('goes on past a hundred tiers', () => {
    const c = start({ projects: done(100), currency: 1e15 });
    expect(nextTier(c.getState())).toBe(101);
    expect(give(c, 101)).toMatchObject({ ok: true });
    expect(danaStars(c.getState())).toBe(101);
  });
});

describe('what the stars are worth', () => {
  it('add a share to order pay, up to a cap', () => {
    const order = { id: 'o', resident: 'Bu Sari', lines: [{ itemId: 'padi', quantity: 1 }], rewardCurrency: 1000, rewardXp: 1, availableAt: 0 };
    const plain = orderPay({ ...townState(NOW) }, order as never);
    const starred = orderPay({ ...townState(NOW), projects: done(5) }, order as never);
    expect(starred).toBeGreaterThan(plain);
    expect(starred / plain).toBeCloseTo(1 + 5 * D.bonusPerStar, 2);
    expect(danaBonus({ ...townState(NOW), projects: done(1000) })).toBe(D.bonusCap);
  });

  it('do not count as the district projects of Kaki Gunung', () => {
    const state = { ...townState(NOW), level: 50, projects: done(10) };
    expect(districts(state).find((d) => d.id === 'kaki_gunung')?.done).toBe(0);
  });
});
