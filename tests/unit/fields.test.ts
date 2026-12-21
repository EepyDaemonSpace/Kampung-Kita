import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import type { GameState } from '@/domain/world/starterWorld';
import { townState as createInitialGameState } from '../fixtures/town';

const T0 = 1_000_000;
/** bldg_2..bldg_5 are ripe padi; bldg_6 and bldg_7 are empty. */
const RIPE = ['bldg_2', 'bldg_3', 'bldg_4', 'bldg_5'];
const EMPTY = ['bldg_6', 'bldg_7'];

function start(patch: Partial<GameState> = {}) {
  return new GameController({ ...createInitialGameState(T0), ...patch });
}
const status = (c: GameController, id: string) =>
  c.getState().cropPlots.find((p) => p.buildingInstanceId === id)?.status;

describe('fields and lumbung (GDD v3 §4.1, §4.4)', () => {
  it('has padi ready exactly 2 minutes after planting', () => {
    const c = start();
    c.dispatch({ type: 'PLANT_CROP', buildingInstanceId: 'bldg_6', cropId: 'padi', timestampMs: T0 });
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: T0 + 119_999 });
    expect(status(c, 'bldg_6')).toBe('GROWING');
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: T0 + 120_000 });
    expect(status(c, 'bldg_6')).toBe('READY');
  });

  it('harvests many fields at once', () => {
    const c = start();
    expect(c.dispatch({ type: 'HARVEST_MANY', buildingInstanceIds: RIPE }).ok).toBe(true);
    expect(c.getState().inventory.items.padi).toBe(8);
  });

  it('leaves a ripe field alone when the lumbung cannot take both units', () => {
    const c = start({ inventory: { capacity: 50, items: { beras: 49 } } });
    expect(c.dispatch({ type: 'HARVEST_MANY', buildingInstanceIds: RIPE })).toEqual({
      ok: false,
      error: 'CAPACITY_EXCEEDED',
    });
    expect(status(c, 'bldg_2')).toBe('READY');
    expect(c.getState().inventory.items.padi).toBeUndefined();
  });

  it('plants as many of the chosen fields as the money allows, in order', () => {
    // jagung needs level 2 and costs 2 koin
    const c = start({ level: 2, currency: 2 });
    expect(
      c.dispatch({ type: 'PLANT_MANY', buildingInstanceIds: EMPTY, cropId: 'jagung', timestampMs: T0 }).ok,
    ).toBe(true);
    expect(status(c, 'bldg_6')).toBe('GROWING');
    expect(status(c, 'bldg_7')).toBe('EMPTY');
    expect(c.getState().currency).toBe(0);
  });

  it('sells from the lumbung at half price', () => {
    const c = start({ inventory: { capacity: 50, items: { telur: 3 } } });
    expect(c.dispatch({ type: 'SELL_ITEM', itemId: 'telur', quantity: 2 }).ok).toBe(true);
    expect(c.getState().currency).toBe(330);
    expect(c.getState().inventory.items.telur).toBe(1);
    expect(c.dispatch({ type: 'SELL_ITEM', itemId: 'telur', quantity: 2 })).toEqual({
      ok: false,
      error: 'INSUFFICIENT_ITEMS',
    });
  });

  it('can always get going again from 0 koin and an empty lumbung', () => {
    const c = start({ currency: 0, inventory: { capacity: 50, items: {} } });
    c.dispatch({ type: 'PLANT_MANY', buildingInstanceIds: EMPTY, cropId: 'padi', timestampMs: T0 });
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: T0 + 120_000 });
    c.dispatch({ type: 'HARVEST_MANY', buildingInstanceIds: EMPTY });
    expect(c.dispatch({ type: 'SELL_ITEM', itemId: 'padi', quantity: 4 }).ok).toBe(true);
    expect(c.getState().currency).toBeGreaterThan(0);
  });
});
