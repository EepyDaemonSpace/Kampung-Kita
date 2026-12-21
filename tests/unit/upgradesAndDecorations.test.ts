import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { buildingFor } from '@/data/buildings/starterBuildings';
import { townState as createInitialGameState } from '../fixtures/town';

const place = (controller: GameController, definitionId: string, originX: number, originY: number) =>
  controller.dispatch({ type: 'PLACE_BUILDING', definitionId, originX, originY, timestampMs: 1000 });

describe('houses, fields, roads and decorations (GDD v3 §4.1, §4.7)', () => {
  it('adds 10 people per house and charges more for each one', () => {
    const controller = new GameController(createInitialGameState(1000));
    const { world, population } = controller.getState();
    expect(buildingFor('rumah', world.buildings)?.cost).toBe(125);

    expect(place(controller, 'rumah', 8, 6).ok).toBe(true);
    expect(controller.getState().population).toBe(population + 10);
    expect(controller.getState().currency).toBe(175);
  });

  it('has no limit on fields', () => {
    const controller = new GameController({ ...createInitialGameState(1000), currency: 1000 });
    for (const [x, y] of [[4, 1], [4, 2], [4, 3], [4, 4]]) expect(place(controller, 'sawah', x, y).ok, `${x},${y}`).toBe(true);
    expect(controller.getState().world.buildings.filter((b) => b.definitionId === 'sawah').length).toBeGreaterThan(6);
  });

  it('paints road terrain and places decorations', () => {
    const controller = new GameController(createInitialGameState(1000));
    expect(place(controller, 'road', 8, 8).ok).toBe(true);
    expect(controller.getState().world.terrain[8][8]).toBe('road');
    expect(place(controller, 'deco_tree', 0, 1).ok).toBe(true);
  });

  it('keeps a coop whose animals are still eating or have something to give', () => {
    const controller = new GameController({ ...createInitialGameState(1000), level: 3, currency: 500 });
    const coop = place(controller, 'kandang_ayam', 8, 6);
    const buildingInstanceId = coop.building!.instanceId;
    controller.dispatch({ type: 'ADVANCE_TIME', nowMs: 20_000 }); // the coop is up
    controller.dispatch({
      type: 'HYDRATE_STATE',
      state: { ...controller.getState(), inventory: { capacity: 50, items: { pakan_ayam: 3 } } },
    });
    controller.dispatch({ type: 'FEED_ANIMAL', buildingInstanceId, timestampMs: 1000 });
    expect(controller.dispatch({ type: 'REMOVE_BUILDING', buildingInstanceId })).toEqual({
      ok: false,
      error: 'ANIMALS_BUSY',
    });
  });
});
