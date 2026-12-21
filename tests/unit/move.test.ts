import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import type { GameState } from '@/domain/world/starterWorld';
import { townState as createInitialGameState } from '../fixtures/town';

const T = 1000;
const MILL = 'bldg_9';
const start = (patch: Partial<GameState> = {}) =>
  new GameController({ ...createInitialGameState(T), ...patch });
const move = (c: GameController, originX: number, originY: number, buildingInstanceId = MILL) =>
  c.dispatch({ type: 'MOVE_BUILDING', buildingInstanceId, originX, originY });
const at = (c: GameController, id: string) => {
  const b = c.getState().world.buildings.find((x) => x.instanceId === id)!;
  return [b.originX, b.originY];
};

describe('moving buildings (GDD v3 §4.8)', () => {
  it('keeps a busy workshop queue and costs nothing', () => {
    const c = start({ inventory: { capacity: 50, items: { padi: 2 } } });
    c.dispatch({ type: 'START_PRODUCTION', buildingInstanceId: MILL, recipeId: 'beras', timestampMs: T });
    const jobs = c.getState().factories[0].jobs;
    expect(move(c, 8, 8).ok).toBe(true);
    expect(at(c, MILL)).toEqual([8, 8]);
    expect(c.getState().factories[0].jobs).toEqual(jobs);
    expect(c.getState().currency).toBe(300);
  });

  it('may shift by one tile onto its own old ground', () => {
    const c = start();
    expect(move(c, 2, 6).ok).toBe(true);
  });

  it('refuses occupied or locked ground and changes nothing', () => {
    const c = start();
    expect(move(c, 6, 3)).toEqual({ ok: false, error: 'COLLISION' });
    expect(move(c, 12, 2)).toEqual({ ok: false, error: 'LAND_LOCKED' });
    expect(at(c, MILL)).toEqual([1, 6]);
  });

  it('moves a house at the population limit', () => {
    const c = start({ population: 30 });
    expect(move(c, 8, 8, 'bldg_1').ok).toBe(true);
  });
});
