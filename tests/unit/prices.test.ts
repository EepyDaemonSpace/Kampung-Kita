import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { dropOf, recordSale } from '@/domain/market/prices';
import { sellPay } from '@/domain/season/fieldRules';
import { townState } from '../fixtures/town';
import type { GameState } from '@/domain/world/starterWorld';

const NOW = 1_000_000;
const DAY = 86_400_000;
const town = (patch: Partial<GameState> = {}): GameState => ({ ...townState(NOW), level: 12, ...patch });

describe('moving prices', () => {
  it('drops 0.02 a unit sold, never below 60%, and recovers 0.1 a day', () => {
    const sold = recordSale(town(), 'padi', 10);
    expect(dropOf(sold, 'padi', sold.lastSimAt)).toBeCloseTo(0.2);
    expect(dropOf(sold, 'padi', sold.lastSimAt + DAY)).toBeCloseTo(0.1);
    expect(dropOf(recordSale(sold, 'padi', 1000), 'padi', sold.lastSimAt)).toBeCloseTo(0.4);
    expect(recordSale(town({ level: 11 }), 'padi', 10).prices).toEqual({});
  });

  it('lowers what the next sale pays', () => {
    const c = new GameController(town({ inventory: { capacity: 500, items: { beras: 100 } } }));
    const one = sellPay(c.getState(), 'beras', 1);
    const ten = sellPay(c.getState(), 'beras', 10);
    const koin = c.getState().currency;
    c.dispatch({ type: 'SELL_ITEM', itemId: 'beras', quantity: 10 });
    expect(c.getState().currency - koin).toBe(ten);
    expect(sellPay(c.getState(), 'beras', 1)).toBe(Math.round(one * 0.8));
  });

  it('pays a whole pile no better than the same goods sold in small lots', () => {
    const start = town({ inventory: { capacity: 500, items: { beras: 40 } } });
    const takings = (lot: number) => {
      const c = new GameController(start);
      const before = c.getState().currency;
      for (let sold = 0; sold < 40; sold += lot) c.dispatch({ type: 'SELL_ITEM', itemId: 'beras', quantity: lot });
      return c.getState().currency - before;
    };
    // each lot is rounded to whole koin, so allow a koin per lot
    expect(Math.abs(takings(40) - takings(5))).toBeLessThanOrEqual(8);
    expect(takings(40)).toBeLessThan(40 * sellPay(start, 'beras', 1) * 0.75);
  });

  it('leaves order XP alone', () => {
    const order = { id: 'o1', resident: 'Pak Made', lines: [{ itemId: 'padi', quantity: 1 }], rewardCurrency: 100, rewardXp: 7, availableAt: 0 };
    const c = new GameController(town({ orders: [order], inventory: { capacity: 200, items: { padi: 1 } }, prices: { padi: { drop: 0.4, at: NOW } } }));
    const before = c.getState();
    c.dispatch({ type: 'COMPLETE_ORDER', orderId: 'o1' });
    expect(c.getState().xp - before.xp).toBe(7);
    expect(c.getState().currency - before.currency).toBe(60);
  });
});
