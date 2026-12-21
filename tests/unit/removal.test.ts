import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { townState as createInitialGameState } from '../fixtures/town';

const MILL = 'bldg_9';
const start = () => new GameController(createInitialGameState(1000));
const remove = (c: GameController, id: string) => c.dispatch({ type: 'REMOVE_BUILDING', buildingInstanceId: id });
const undo = (c: GameController) => c.dispatch({ type: 'UNDO_REMOVE' });

describe('undoing a removal', () => {
  it('puts the building back, takes the refund back and keeps what it held', () => {
    const c = start();
    const before = c.getState();
    const field = before.cropPlots[0].buildingInstanceId;
    for (const id of [MILL, field]) {
      expect(remove(c, id).ok).toBe(true);
      expect(undo(c).ok).toBe(true);
    }
    const after = c.getState();
    expect(after.currency).toBe(before.currency);
    expect(after.world.buildings.map((b) => b.instanceId).sort()).toEqual(before.world.buildings.map((b) => b.instanceId).sort());
    expect(after.cropPlots.find((p) => p.buildingInstanceId === field)).toEqual(before.cropPlots[0]);
    expect(after.factories).toHaveLength(before.factories.length);
  });

  it('works for ten seconds only, and only once', () => {
    const c = start();
    expect(undo(c)).toEqual({ ok: false, error: 'NOTHING_TO_UNDO' });
    remove(c, MILL);
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: c.getState().lastSimAt + 11_000 });
    expect(undo(c)).toEqual({ ok: false, error: 'NOTHING_TO_UNDO' });
    remove(c, 'bldg_8');
    expect(undo(c).ok).toBe(true);
    expect(undo(c)).toEqual({ ok: false, error: 'NOTHING_TO_UNDO' });
  });

  it('refuses when something else now stands there', () => {
    const c = start();
    remove(c, MILL);
    expect(c.dispatch({ type: 'PLACE_BUILDING', definitionId: 'deco_tree', originX: 1, originY: 6, timestampMs: 1000 }).ok).toBe(true);
    expect(undo(c)).toEqual({ ok: false, error: 'COLLISION' });
  });
});
