import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { townState as createInitialGameState } from '../fixtures/town';

describe('GameController PLACE_BUILDING', () => {
  it('places a tree, deducts currency, and emits BUILDING_PLACED', () => {
    const controller = new GameController(createInitialGameState());
    const initialCount = controller.getState().world.buildings.length;
    const events: string[] = [];
    controller.events.subscribe((e) => events.push(e.type));

    const res = controller.dispatch({
      type: 'PLACE_BUILDING',
      definitionId: 'deco_tree',
      originX: 3,
      originY: 0,
      timestampMs: 1000,
    });

    expect(res.ok).toBe(true);
    expect(controller.getState().currency).toBe(260);
    expect(controller.getState().world.buildings).toHaveLength(initialCount + 1);
    expect(events).toEqual(['BUILDING_PLACED']);
  });

  it('rejects invalid placement without mutating state', () => {
    const controller = new GameController(createInitialGameState());
    const initialCount = controller.getState().world.buildings.length;
    const events: string[] = [];
    controller.events.subscribe((e) => events.push(e.type));

    // (6, 3) is where the first house stands
    const res = controller.dispatch({
      type: 'PLACE_BUILDING',
      definitionId: 'rumah',
      originX: 6,
      originY: 3,
      timestampMs: 1000,
    });

    expect(res).toEqual({ ok: false, error: 'COLLISION' });
    expect(controller.getState().currency).toBe(300);
    expect(controller.getState().world.buildings).toHaveLength(initialCount);
    expect(events).toEqual(['PLACEMENT_REJECTED']);
  });
});
