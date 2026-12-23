import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import type { GameState } from '@/domain/world/starterWorld';
import { townState as createInitialGameState } from '../fixtures/town';
import { createSavePayload, parseAndMigrateSave } from '@/persistence/migrations/saveSchema';

const MILL = 'bldg_9'; // 2x2
const LONG = 'bldg_8'; // made 2x1 at (6, 6): nothing in the game is long today, but rotation still turns one
const start = () => {
  const state = createInitialGameState(1000);
  state.world.buildings = state.world.buildings.map((b) => (b.instanceId === LONG ? { ...b, definitionId: 'lumbung', footprint: { width: 2, height: 1 } } : b));
  return new GameController(state);
};
const rotate = (c: GameController, id: string) => c.dispatch({ type: 'ROTATE_BUILDING', buildingInstanceId: id });
const building = (c: GameController, id: string) => c.getState().world.buildings.find((b) => b.instanceId === id)!;

describe('rotating buildings', () => {
  it('mirrors a square building in place, and back again', () => {
    const c = start();
    expect(rotate(c, MILL).ok).toBe(true);
    expect(building(c, MILL)).toMatchObject({ flipped: true, originX: 1, originY: 6, footprint: { width: 2, height: 2 } });
    rotate(c, MILL);
    expect(building(c, MILL).flipped).toBe(false);
  });

  it('turns the footprint of a long building, and keeps it turned when moved', () => {
    const c = start();
    expect(rotate(c, LONG).ok).toBe(true);
    expect(building(c, LONG).footprint).toEqual({ width: 1, height: 2 });
    expect(c.dispatch({ type: 'MOVE_BUILDING', buildingInstanceId: LONG, originX: 8, originY: 7 }).ok).toBe(true);
    expect(building(c, LONG)).toMatchObject({ flipped: true, footprint: { width: 1, height: 2 } });
  });

  it('refuses when the turned footprint would not fit, and changes nothing', () => {
    const c = start();
    c.dispatch({ type: 'PLACE_BUILDING', definitionId: 'deco_tree', originX: 6, originY: 7, timestampMs: 1000 });
    expect(rotate(c, LONG)).toEqual({ ok: false, error: 'COLLISION' });
    expect(building(c, LONG).footprint).toEqual({ width: 2, height: 1 });
    expect(building(c, LONG).flipped).toBeFalsy();
  });

  it('survives a save', () => {
    const c = start();
    rotate(c, LONG);
    const res = parseAndMigrateSave(createSavePayload(c.getState() as GameState, 1, 1000));
    expect(res.ok && res.payload.state.world.buildings.find((b) => b.instanceId === LONG)).toMatchObject({
      flipped: true,
      footprint: { width: 1, height: 2 },
    });
  });
});
