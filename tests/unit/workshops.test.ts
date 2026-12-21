import { parseAndMigrateSave } from '@/persistence/migrations/saveSchema';
import { createSavePayload } from '@/persistence/migrations/saveSchema';
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import type { GameState } from '@/domain/world/starterWorld';
import { townState as createInitialGameState } from '../fixtures/town';

const T = 1_000_000;
const MIN = 60_000;
const MILL = 'bldg_9'; // the starting penggilingan

function start(patch: Partial<GameState> = {}) {
  return new GameController({
    ...createInitialGameState(T),
    inventory: { capacity: 50, items: { padi: 10 } },
    ...patch,
  });
}
const mill = (c: GameController) => c.getState().factories[0];
const queue = (c: GameController) =>
  c.dispatch({ type: 'START_PRODUCTION', buildingInstanceId: MILL, recipeId: 'beras', timestampMs: T });
const at = (c: GameController, ms: number) => c.dispatch({ type: 'ADVANCE_TIME', nowMs: ms });
const collect = (c: GameController) => c.dispatch({ type: 'COLLECT_PRODUCTION', buildingInstanceId: MILL });

describe('workshop queues (GDD v3 §4.3)', () => {
  it('runs queued jobs one after another', () => {
    const c = start();
    queue(c);
    queue(c);
    at(c, T + 5 * MIN);
    expect(collect(c).ok).toBe(true);
    expect(c.getState().inventory.items.beras).toBe(1);
    expect(collect(c)).toEqual({ ok: false, error: 'NO_OUTPUT_READY' });
    at(c, T + 10 * MIN);
    collect(c);
    expect(c.getState().inventory.items.beras).toBe(2);
    expect(c.getState().xp).toBe(8);
    expect(mill(c).jobs).toEqual([]);
  });

  it('has both ready after days away and ignores a clock set backwards', () => {
    const c = start();
    queue(c);
    queue(c);
    const before = mill(c);
    at(c, T - 60 * MIN);
    expect(mill(c)).toEqual(before);
    at(c, T + 3 * 24 * 60 * MIN);
    collect(c);
    expect(c.getState().inventory.items.beras).toBe(2);
  });

  it('holds two jobs until a third slot is bought', () => {
    const c = start();
    queue(c);
    queue(c);
    expect(queue(c)).toEqual({ ok: false, error: 'QUEUE_FULL' });
    expect(c.dispatch({ type: 'BUY_SLOT', buildingInstanceId: MILL }).ok).toBe(true);
    expect(c.getState().currency).toBe(100);
    expect(queue(c).ok).toBe(true);
    expect(c.dispatch({ type: 'BUY_SLOT', buildingInstanceId: MILL })).toEqual({
      ok: false,
      error: 'INSUFFICIENT_CURRENCY',
    });
  });

  it('returns the ingredients of a waiting job, but not of a running one', () => {
    const c = start();
    queue(c);
    queue(c);
    expect(c.dispatch({ type: 'CANCEL_JOB', buildingInstanceId: MILL, index: 0 })).toEqual({
      ok: false,
      error: 'JOB_STARTED',
    });
    expect(c.dispatch({ type: 'CANCEL_JOB', buildingInstanceId: MILL, index: 1 }).ok).toBe(true);
    expect(c.getState().inventory.items.padi).toBe(8);
    expect(mill(c).jobs).toHaveLength(1);
  });

  it('refuses to cancel when the ingredients would not fit', () => {
    const c = start();
    queue(c);
    queue(c);
    c.dispatch({
      type: 'HYDRATE_STATE',
      state: { ...c.getState(), inventory: { capacity: 50, items: { beras: 49 } } },
    });
    expect(c.dispatch({ type: 'CANCEL_JOB', buildingInstanceId: MILL, index: 1 })).toEqual({
      ok: false,
      error: 'CAPACITY_EXCEEDED',
    });
    expect(mill(c).jobs).toHaveLength(2);
  });
});

describe('repeating a recipe', () => {
  it('remembers the last recipe a workshop started, through a save', () => {
    const c = new GameController(createInitialGameState(1000));
    c.dispatch({ type: 'HYDRATE_STATE', state: { ...c.getState(), inventory: { capacity: 50, items: { padi: 10 } } } });
    const mill = c.getState().factories[0].buildingInstanceId;
    expect(c.getState().factories[0].lastRecipeId).toBeUndefined();
    expect(c.dispatch({ type: 'START_PRODUCTION', buildingInstanceId: mill, recipeId: 'beras', timestampMs: 1000 }).ok).toBe(true);
    const saved = parseAndMigrateSave(createSavePayload(c.getState(), 1, 1000));
    expect(saved.ok && saved.payload.state.factories[0].lastRecipeId).toBe('beras');
  });
});
