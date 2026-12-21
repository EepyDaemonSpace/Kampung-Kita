/** Rules the 2026-12-21 review found broken (GDD v3 §4, §13, §14). */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY, xpOf } from '@/data/balance/economy';
import { slotsOf } from '@/domain/production/mastery';
import { createInitialGameState, type GameState } from '@/domain/world/starterWorld';

const NOW = 1_000_000;
const LATER = NOW + 86_400_000;
const start = (patch: Partial<GameState> = {}) =>
  new GameController({
    ...createInitialGameState(NOW),
    level: 9,
    currency: 100_000,
    population: 40,
    materials: { kayu: 500, bambu: 500, batu: 500, paku: 50, papan: 50, genteng: 50 },
    ...patch,
  });
const place = (c: GameController, definitionId: string, originX: number, originY: number) => {
  const res = c.dispatch({ type: 'PLACE_BUILDING', definitionId, originX, originY, timestampMs: NOW });
  expect(res, `${definitionId}: ${res.error}`).toMatchObject({ ok: true });
  return res.building!.instanceId;
};
const remove = (c: GameController, buildingInstanceId: string) => c.dispatch({ type: 'REMOVE_BUILDING', buildingInstanceId });

describe('undoing a removal', () => {
  it('keeps what was spent and earned since the removal', () => {
    const c = start();
    remove(c, place(c, 'deco_bush', 0, 0));
    c.dispatch({ type: 'UPGRADE_LUMBUNG' });
    const spent = c.getState().materials.paku;
    c.dispatch({ type: 'UNDO_REMOVE' });
    expect(c.getState().materials.paku).toBe(spent);
  });

  it('refuses when a second one-off building was put up meanwhile', () => {
    const c = start();
    remove(c, place(c, 'penggilingan', 0, 0));
    place(c, 'penggilingan', 3, 0);
    expect(c.dispatch({ type: 'UNDO_REMOVE' })).toMatchObject({ ok: false, error: 'MAX_COUNT_REACHED' });
  });
});

describe('neighbour help', () => {
  it('comes free again when the helped workshop is removed', () => {
    const c = start({ trust: { 'Bu Sari': 60 } });
    const mill = place(c, 'penggilingan', 0, 0);
    c.dispatch({ type: 'SET_HELPER', buildingInstanceId: mill });
    remove(c, mill);
    expect(c.getState().helped).toEqual([]);
  });
});

describe('roads', () => {
  it('can be taken up again for half the price, and built over afterwards', () => {
    const c = start();
    place(c, 'road', 3, 3);
    const before = c.getState().currency;
    expect(c.dispatch({ type: 'REMOVE_ROAD', x: 3, y: 3 })).toMatchObject({ ok: true });
    expect(c.getState().currency).toBe(before + Math.floor(ECONOMY.buildings.road.cost / 2));
    place(c, 'deco_bush', 3, 3);
    expect(c.dispatch({ type: 'REMOVE_ROAD', x: 0, y: 0 })).toMatchObject({ ok: false });
  });
});

describe('population limit', () => {
  const household = () => {
    const c = start({ population: 10 });
    place(c, 'sumur', 0, 0);
    place(c, 'warung', 1, 0);
    const house = place(c, 'rumah', 0, 2);
    c.dispatch({ type: 'HYDRATE_STATE', state: { ...c.getState(), population: ECONOMY.start.basePopulationCap, lastSimAt: LATER } });
    return { c, house };
  };

  it('refuses a house upgrade that would pass it', () => {
    const { c, house } = household();
    expect(c.dispatch({ type: 'UPGRADE_HOUSE', buildingInstanceId: house, timestampMs: LATER })).toMatchObject({ ok: false, error: 'POPULATION_LIMIT' });
  });

  it('holds a placement bonus back until there is room', () => {
    const { c } = household();
    for (const x of [3, 4, 5]) c.dispatch({ type: 'PLACE_BUILDING', definitionId: 'deco_bush', originX: x, originY: 2, timestampMs: LATER });
    expect(c.getState().population).toBe(ECONOMY.start.basePopulationCap);
  });
});

describe('harvest XP', () => {
  it('is paid for every unit harvested', () => {
    const c = start({ xp: 0, level: 9 });
    const field = place(c, 'sawah', 0, 0);
    c.dispatch({ type: 'PLANT_CROP', buildingInstanceId: field, cropId: 'cabai', timestampMs: NOW });
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: LATER });
    const xp = c.getState().xp;
    c.dispatch({ type: 'HARVEST_CROP', buildingInstanceId: field });
    const units = c.getState().inventory.items.cabai ?? c.getState().inventory.items['cabai*'];
    expect(c.getState().xp - xp).toBe(units * xpOf('cabai'));
  });
});

describe('a mastered workshop', () => {
  it('reaches six slots: five bought and the free one', () => {
    const c = start({ mastery: { penggilingan: { batches: 60 } } });
    const mill = place(c, 'penggilingan', 0, 0);
    for (let i = 0; i < 5; i++) c.dispatch({ type: 'BUY_SLOT', buildingInstanceId: mill });
    expect(slotsOf(c.getState(), c.getState().factories[0])).toBe(ECONOMY.queue.maxSlots + 1);
  });
});

describe('daily tasks', () => {
  it('never asks for animals that cannot be fed, or orders without a warung', () => {
    const c = start();
    place(c, 'kandang_ayam', 0, 0);
    place(c, 'sawah', 3, 0);
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: LATER });
    const kinds = c.getState().tasks.list.map((t) => t.kind);
    expect(kinds).toContain('harvest');
    expect(kinds).not.toContain('animals');
    expect(kinds).not.toContain('orders');
  });
});
