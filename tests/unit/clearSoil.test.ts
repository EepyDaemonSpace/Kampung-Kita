/** Fertile ground the player does not want can be turned back into plain grass. */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { createInitialGameState } from '@/domain/world/starterWorld';

const fertile = () => {
  const state = createInitialGameState(0);
  const terrain = state.world.terrain.map((row) => [...row]);
  terrain[1][1] = 'fertile';
  const unlockedCells = state.world.unlockedCells.map((row) => [...row]);
  unlockedCells[1][1] = true;
  return new GameController({ ...state, world: { ...state.world, terrain, unlockedCells } });
};

describe('clearing fertile soil', () => {
  it('leaves plain grass', () => {
    const c = fertile();
    expect(c.dispatch({ type: 'CLEAR_SOIL', x: 1, y: 1 })).toMatchObject({ ok: true });
    expect(c.getState().world.terrain[1][1]).toBe('grass');
  });

  it('is refused on ground that is not fertile, or under a building', () => {
    const c = fertile();
    c.dispatch({ type: 'CLEAR_SOIL', x: 1, y: 1 });
    expect(c.dispatch({ type: 'CLEAR_SOIL', x: 1, y: 1 })).toMatchObject({ ok: false });
    const d = fertile();
    d.dispatch({ type: 'PLACE_BUILDING', definitionId: 'sawah', originX: 1, originY: 1, timestampMs: 0 });
    expect(d.dispatch({ type: 'CLEAR_SOIL', x: 1, y: 1 })).toMatchObject({ ok: false });
  });
});
