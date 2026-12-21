import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { connectedToWarung } from '@/domain/world/roads';
import { createInitialGameState, type GameState } from '@/domain/world/starterWorld';

const NOW = 1_000_000;
/** A warung at (0,0)-(1,0), a mill at (4,4)-(5,5), and rice in the barn. */
const town = () => {
  const base = createInitialGameState(NOW);
  const c = new GameController({ ...base, inventory: { capacity: 50, items: { padi: 20 } } } as GameState);
  c.dispatch({ type: 'PLACE_BUILDING', definitionId: 'warung', originX: 0, originY: 0, timestampMs: NOW });
  c.dispatch({ type: 'PLACE_BUILDING', definitionId: 'penggilingan', originX: 4, originY: 4, timestampMs: NOW });
  c.dispatch({ type: 'ADVANCE_TIME', nowMs: NOW + 60_000 }); // both built
  return c;
};
const pave = (c: GameController, tiles: Array<[number, number]>) =>
  tiles.forEach(([originX, originY]) => c.dispatch({ type: 'PLACE_BUILDING', definitionId: 'road', originX, originY, timestampMs: NOW }));
const PATH: Array<[number, number]> = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 4], [2, 4], [3, 4]];
const mill = (c: GameController) => c.getState().world.buildings.find((b) => b.definitionId === 'penggilingan')!;
const jobMs = (c: GameController) => {
  c.dispatch({ type: 'START_PRODUCTION', buildingInstanceId: mill(c).instanceId, recipeId: 'beras', timestampMs: NOW });
  const job = c.getState().factories[0].jobs.at(-1)!;
  return job.readyAt - job.startedAt;
};

describe('roads that pay', () => {
  it('joins a workshop to the warung only by an unbroken path', () => {
    const c = town();
    expect(connectedToWarung(c.getState().world, mill(c))).toBe(false);
    pave(c, PATH.slice(0, -1));
    expect(connectedToWarung(c.getState().world, mill(c))).toBe(false);
    pave(c, PATH.slice(-1));
    expect(connectedToWarung(c.getState().world, mill(c))).toBe(true);
  });

  it('makes a joined workshop ten percent faster, and never refuses one that is not', () => {
    const apart = jobMs(town());
    const c = town();
    pave(c, PATH);
    expect(jobMs(c)).toBe(apart * 0.9);
  });
});
