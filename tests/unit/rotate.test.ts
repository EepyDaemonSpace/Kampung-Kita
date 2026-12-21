import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import type { GameState } from '@/domain/world/starterWorld';
import { townState as createInitialGameState } from '../fixtures/town';
import { createSavePayload, parseAndMigrateSave } from '@/persistence/migrations/saveSchema';

const MILL = 'bldg_9'; // 2x2
const WARUNG = 'bldg_8'; // 2x1 at (6, 6)
const start = () => new GameController(createInitialGameState(1000));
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
    expect(rotate(c, WARUNG).ok).toBe(true);
    expect(building(c, WARUNG).footprint).toEqual({ width: 1, height: 2 });
    expect(c.dispatch({ type: 'MOVE_BUILDING', buildingInstanceId: WARUNG, originX: 8, originY: 7 }).ok).toBe(true);
    expect(building(c, WARUNG)).toMatchObject({ flipped: true, footprint: { width: 1, height: 2 } });
  });

  it('refuses when the turned footprint would not fit, and changes nothing', () => {
    const c = start();
    c.dispatch({ type: 'PLACE_BUILDING', definitionId: 'deco_tree', originX: 6, originY: 7, timestampMs: 1000 });
    expect(rotate(c, WARUNG)).toEqual({ ok: false, error: 'COLLISION' });
    expect(building(c, WARUNG).footprint).toEqual({ width: 2, height: 1 });
    expect(building(c, WARUNG).flipped).toBeFalsy();
  });

  it('survives a save', () => {
    const c = start();
    rotate(c, WARUNG);
    const res = parseAndMigrateSave(createSavePayload(c.getState() as GameState, 1, 1000));
    expect(res.ok && res.payload.state.world.buildings.find((b) => b.instanceId === WARUNG)).toMatchObject({
      flipped: true,
      footprint: { width: 1, height: 2 },
    });
  });
});
