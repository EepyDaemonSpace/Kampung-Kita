/** A finished town project can be put up on the map as its landmark. */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { createInitialGameState, type GameState } from '@/domain/world/starterWorld';

const town = (patch: Partial<GameState> = {}) => {
  const state = createInitialGameState(0);
  const unlockedCells = state.world.unlockedCells.map((row) => row.map(() => true));
  return new GameController({ ...state, world: { ...state.world, unlockedCells }, ...patch });
};
const place = (c: GameController) => c.dispatch({ type: 'PLACE_BUILDING', definitionId: 'landmark_gapura', originX: 8, originY: 8, timestampMs: 0 });
const done = { gapura: { koin: 0, goods: {}, materials: {}, done: true } } as GameState['projects'];

describe('landmarks', () => {
  it('is locked until its project is finished', () => {
    expect(place(town())).toMatchObject({ ok: false, error: 'LOCKED' });
  });

  it('stands once, for free, when the project is done', () => {
    const c = town({ projects: done, currency: 0 });
    expect(place(c)).toMatchObject({ ok: true });
    expect(c.dispatch({ type: 'PLACE_BUILDING', definitionId: 'landmark_gapura', originX: 12, originY: 8, timestampMs: 0 })).toMatchObject({ ok: false, error: 'MAX_COUNT_REACHED' });
  });
});
