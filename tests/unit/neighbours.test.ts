import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { priceOf } from '@/data/balance/economy';
import { offersFor } from '@/domain/contracts/contracts';
import { orderPay } from '@/domain/season/fieldRules';
import { helperSlots, trustLevel } from '@/domain/trust/trust';
import { townState } from '../fixtures/town';
import type { GameState } from '@/domain/world/starterWorld';

const NOW = 1_000_000;
const DAY = 86_400_000;
const start = (patch: Partial<GameState> = {}) => new GameController({ ...townState(NOW), level: 8, ...patch });
const order = (resident: string, itemId: string) => ({ id: 'o1', resident, lines: [{ itemId, quantity: 1 }], rewardCurrency: 100, rewardXp: 1, availableAt: 0 });
const send = (resident: string, itemId: string, patch: Partial<GameState> = {}) => {
  const c = start({ orders: [order(resident, itemId)], inventory: { capacity: 200, items: { [itemId]: 1 } }, ...patch });
  c.dispatch({ type: 'COMPLETE_ORDER', orderId: 'o1' });
  return c;
};

describe('neighbour trust', () => {
  it('grows by 2 per order, 3 with a good they prefer, and a level every 20 points', () => {
    expect(send('Bu Sari', 'jagung').getState().trust['Bu Sari']).toBe(2);
    expect(send('Bu Sari', 'beras').getState().trust['Bu Sari']).toBe(3);
    expect([19, 20, 100, 500].map(trustLevel)).toEqual([0, 1, 5, 5]);
  });

  it('pays 10% more on their orders from level 1, and nothing is counted before level 8', () => {
    const trusted = { ...townState(NOW), level: 8, trust: { 'Bu Sari': 20 } };
    expect(orderPay(trusted, order('Bu Sari', 'beras'))).toBe(110);
    expect(orderPay(trusted, order('Mas Budi', 'beras'))).toBe(100);
    expect(send('Bu Sari', 'beras', { level: 7 }).getState().trust['Bu Sari']).toBeUndefined();
  });

  it('lets a level 3 neighbour collect one chosen workshop as its job finishes', () => {
    const c = start({ trust: { 'Bu Sari': 60 }, inventory: { capacity: 200, items: { padi: 10 } } });
    expect(helperSlots(c.getState())).toBe(1);
    const mill = c.getState().factories[0].buildingInstanceId;
    c.dispatch({ type: 'SET_HELPER', buildingInstanceId: mill });
    c.dispatch({ type: 'START_PRODUCTION', buildingInstanceId: mill, recipeId: 'beras', timestampMs: NOW });
    const before = c.getState().inventory.items.beras ?? 0;
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: NOW + DAY });
    expect(c.getState().inventory.items.beras).toBeGreaterThan(before);
    expect(c.getState().factories[0].jobs).toHaveLength(0);
  });
});

describe('contracts', () => {
  const trusted = (patch: Partial<GameState> = {}) =>
    start({ trust: { 'Bu Sari': 40, 'Pak Made': 40, 'Mbah Yem': 40 }, inventory: { capacity: 200, items: { beras: 50, padi: 50 } }, ...patch });
  const offer = (c: GameController, who: string) => offersFor(c.getState()).find((o) => o.resident === who)!;
  const accept = (c: GameController, who: string) => c.dispatch({ type: 'ACCEPT_CONTRACT', id: offer(c, who).id });

  it('are offered only by level 2 neighbours, for a preferred good the town can make', () => {
    const offers = offersFor(trusted().getState());
    expect(offers.map((o) => o.resident)).toEqual(['Bu Sari', 'Pak Made']); // no tempe or flour here
    expect(offers[0]).toMatchObject({ itemId: 'beras', units: 12 });
  });

  it('pays 1.8 times the value, 10 trust and 3 materials when filled in parts', () => {
    const c = trusted();
    accept(c, 'Bu Sari');
    // past the early part of its days, so the plain price is what is measured (the early bonus is in earlyBonus.test.ts)
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: NOW + 3 * DAY }); // this offer runs four days
    const before = c.getState();
    const id = before.contracts[0].id;
    c.dispatch({ type: 'DELIVER_CONTRACT', id, quantity: 5 });
    c.dispatch({ type: 'DELIVER_CONTRACT', id, quantity: 99 });
    const after = c.getState();
    expect(after.contracts).toHaveLength(0);
    expect(after.inventory.items.beras).toBe(50 - 12);
    expect(after.currency - before.currency).toBe(Math.round(before.contracts[0].unitPrice * 12 * 1.8));
    expect(after.trust['Bu Sari']).toBe(50);
    const total = (m: Record<string, number>) => Object.values(m).reduce((a, b) => a + b, 0);
    expect(total(after.materials) - total(before.materials)).toBe(3);
    // the same contract never comes back
    expect(c.dispatch({ type: 'ACCEPT_CONTRACT', id }).ok).toBe(false);
    expect(offer(c, 'Bu Sari').id).not.toBe(id);
  });

  it('pays what was delivered at the normal price when it runs out', () => {
    const c = trusted();
    accept(c, 'Bu Sari');
    const { id } = c.getState().contracts[0];
    c.dispatch({ type: 'DELIVER_CONTRACT', id, quantity: 10 });
    const before = c.getState().currency;
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: NOW + 5 * DAY });
    expect(c.getState().contracts).toHaveLength(0);
    expect(c.getState().currency - before).toBe(10 * priceOf('beras'));
    expect(c.getState().trust['Bu Sari']).toBe(40);
  });

  it('allows only two at once', () => {
    const town = townState(NOW);
    // a tempe house, so that a third neighbour has something to ask for
    town.world.buildings.push({ ...town.world.buildings[0], instanceId: 'tempe', definitionId: 'rumah_tempe' });
    const c = trusted({ world: town.world });
    const [first, second, third] = offersFor(c.getState()).map((o) => o.resident);
    expect(third).toBeDefined();
    accept(c, first);
    accept(c, second);
    expect(accept(c, third)).toMatchObject({ ok: false, error: 'CONTRACTS_FULL' });
  });
});
