import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { getItemCount, specialNeeded, takeGoods } from '@/domain/inventory/inventory';
import { orderPay, sellPay } from '@/domain/season/fieldRules';
import { createSavePayload, parseAndMigrateSave } from '@/persistence/migrations/saveSchema';
import { townState } from '../fixtures/town';
import type { GameState } from '@/domain/world/starterWorld';

const NOW = 1_000_000;
const HOUR = 3_600_000;
const inventory = { capacity: 200, items: { padi: 2, 'padi*': 5 } };
const start = (patch: Partial<GameState> = {}) => {
  const town = townState(NOW);
  return new GameController({ ...town, level: 11, currency: 500, ...patch });
};
const order = { id: 'o1', resident: 'Pak Made', lines: [{ itemId: 'padi', quantity: 3 }], rewardCurrency: 100, rewardXp: 1, availableAt: 0 };

describe('starred goods', () => {
  it('spends ordinary goods first and says how many starred ones it needs', () => {
    expect(getItemCount(inventory, 'padi')).toBe(7);
    expect(specialNeeded(inventory, 'padi', 3)).toBe(1);
    expect(takeGoods(inventory, 'padi', 3)).toEqual({ inventory: { capacity: 200, items: { 'padi*': 4 } }, specialUsed: 1 });
    expect(takeGoods(inventory, 'padi', 8)).toBeNull();
  });

  it('pays half as much again for each starred unit sold or sent', () => {
    const state = { ...townState(NOW), level: 11, inventory };
    expect(sellPay(state, 'padi*', 2)).toBe(sellPay(state, 'padi', 2) * 1.5);
    expect(orderPay(state, order)).toBe(Math.round((100 * 3.5) / 3));
  });

  it('harvests starred crops only from the best soil', () => {
    const c = start();
    const sow = () => c.dispatch({ type: 'PLANT_CROP', buildingInstanceId: 'bldg_6', cropId: 'jagung', timestampMs: c.getState().lastSimAt });
    const reap = () => {
      c.dispatch({ type: 'ADVANCE_TIME', nowMs: c.getState().lastSimAt + HOUR });
      c.dispatch({ type: 'HARVEST_CROP', buildingInstanceId: 'bldg_6' });
      return c.getState().inventory.items;
    };
    sow(); // fertile ground in the test town: soil 3
    expect(reap()['jagung*']).toBeGreaterThan(0);
    sow(); // the same crop again tires it to 2
    expect(reap().jagung).toBeGreaterThan(0);
  });

  it('makes a starred batch only when every input is starred', () => {
    const c = start({ inventory: { capacity: 200, items: { 'padi*': 40 } } });
    const id = c.getState().factories[0].buildingInstanceId;
    c.dispatch({ type: 'START_PRODUCTION', buildingInstanceId: id, recipeId: 'beras', timestampMs: NOW });
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: NOW + HOUR });
    c.dispatch({ type: 'COLLECT_PRODUCTION', buildingInstanceId: id });
    expect(c.getState().inventory.items['beras*']).toBeGreaterThan(0);
  });

  it('survives a save', () => {
    const state = { ...townState(NOW), inventory, mastery: { penggilingan: { batches: 3 } }, prices: { padi: { drop: 0.2, at: NOW } } };
    const loaded = parseAndMigrateSave(JSON.parse(JSON.stringify(createSavePayload(state, 1, NOW))));
    expect(loaded.ok && loaded.payload.state).toMatchObject({ inventory, mastery: state.mastery, prices: state.prices });
  });
});
