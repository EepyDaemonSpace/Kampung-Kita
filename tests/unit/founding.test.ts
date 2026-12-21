import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { tipsDone } from '@/domain/progression/tips';
import { createInitialGameState, type GameState } from '@/domain/world/starterWorld';
import { townState } from '../fixtures/town';

const NOW = 1_000_000;
const start = (patch: Partial<GameState> = {}) => new GameController({ ...createInitialGameState(NOW), ...patch });
const place = (c: GameController, definitionId: string, originX: number, originY: number) =>
  c.dispatch({ type: 'PLACE_BUILDING', definitionId, originX, originY, timestampMs: NOW });
const fields = (c: GameController) => c.getState().world.buildings.filter((b) => b.definitionId === 'sawah');

describe('founding the kampung', () => {
  it('starts as an empty 6x6 camp: no buildings, no paths, only the starting kit', () => {
    const s = createInitialGameState(NOW);
    expect(s.world.buildings).toEqual([]);
    expect(s.world.terrain.flat().filter((t) => t === 'road')).toHaveLength(0);
    expect(s.world.unlockedCells.flat().filter(Boolean)).toHaveLength(36);
    expect([s.currency, s.materials, s.population, s.orders]).toEqual([300, { parang: 3 }, 10, []]);
  });

  it('gives the first four fields free, charges the fifth, and never pays out for free ones', () => {
    const c = start();
    for (let x = 0; x < 4; x++) expect(place(c, 'sawah', x, 0).ok).toBe(true);
    expect(c.getState().currency).toBe(300);
    place(c, 'sawah', 4, 0);
    expect(c.getState().currency).toBe(290);
    // removing: the paid fifth refunds half, then the free ones refund nothing
    for (const field of fields(c)) c.dispatch({ type: 'REMOVE_BUILDING', buildingInstanceId: field.instanceId });
    expect(c.getState().currency).toBe(295);
  });

  it('lets a player with no koin still farm and sell', () => {
    const c = start({ currency: 0 });
    place(c, 'sawah', 0, 0);
    const id = fields(c)[0].instanceId;
    expect(c.dispatch({ type: 'PLANT_CROP', buildingInstanceId: id, cropId: 'padi', timestampMs: NOW }).ok).toBe(true);
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: NOW + 10 * 60_000 });
    expect(c.dispatch({ type: 'HARVEST_CROP', buildingInstanceId: id }).ok).toBe(true);
    expect(c.dispatch({ type: 'SELL_ITEM', itemId: 'padi', quantity: 1 }).ok).toBe(true);
    expect(c.getState().currency).toBeGreaterThan(0);
  });

  it('opens the order board with a warung, and only pauses it when the warung goes', () => {
    const c = start();
    place(c, 'sawah', 0, 0);
    expect(c.getState().orders).toEqual([]);
    expect(place(c, 'warung', 2, 0).ok).toBe(true);
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: NOW + 60_000 }); // built
    const orders = c.getState().orders;
    expect(orders.length).toBeGreaterThan(0);
    const warung = c.getState().world.buildings.find((b) => b.definitionId === 'warung')!;
    c.dispatch({ type: 'REMOVE_BUILDING', buildingInstanceId: warung.instanceId });
    expect(c.getState().orders).toEqual(orders);
    expect(c.dispatch({ type: 'COMPLETE_ORDER', orderId: orders[0].id })).toEqual({ ok: false, error: 'NEEDS_WARUNG' });
  });

  it('ticks each tip as it is done, in any order', () => {
    const c = start();
    expect(Object.values(tipsDone(c.getState()))).toEqual([false, false, false, false, false, false]);
    place(c, 'road', 0, 3);
    place(c, 'penggilingan', 3, 3);
    expect(tipsDone(c.getState())).toMatchObject({ road: true, mill: true, field: false });
    c.dispatch({ type: 'START_LOGGING', x: 6, y: 0, timestampMs: NOW });
    expect(tipsDone(c.getState()).log).toBe(true);
    // a town that grew before tips existed has these behind it already
    expect(tipsDone(townState(NOW))).toMatchObject({ field: true, mill: true, house: true, road: true });
  });
});
