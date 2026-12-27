/** Players lay rivers and several kinds of road; a road over a river is a bridge. */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { isRoad, ROAD_KINDS, SURFACE_KINDS } from '@/domain/world/surfaces';
import { createInitialGameState } from '@/domain/world/starterWorld';
import { createSavePayload, parseAndMigrateSave } from '@/persistence/migrations/saveSchema';

const NOW = 1_700_000_000_000;

function town(): GameController {
  const state = createInitialGameState(NOW);
  const terrain = state.world.terrain.map((row) => [...row]);
  const unlockedCells = state.world.unlockedCells.map((row) => [...row]);
  for (let x = 1; x < 10; x++) {
    terrain[8][x] = 'grass';
    unlockedCells[8][x] = true;
  }
  return new GameController({ ...state, level: 50, currency: 10_000, world: { ...state.world, terrain, unlockedCells } });
}
const lay = (c: GameController, definitionId: string, x: number) => c.dispatch({ type: 'PLACE_BUILDING', definitionId, originX: x, originY: 8, timestampMs: NOW });
const at = (c: GameController, x: number) => c.getState().world.terrain[8][x];

describe('surfaces', () => {
  it('lays every kind, at its own price', () => {
    const c = town();
    SURFACE_KINDS.filter((k) => k !== 'rail').forEach((kind, i) => { // rail needs a station: rail.test.ts
      const before = c.getState().currency;
      expect(lay(c, kind, i + 1).ok, kind).toBe(true);
      expect(at(c, i + 1)).toBe(kind);
      expect(before - c.getState().currency).toBe(ECONOMY.buildings[kind].cost);
    });
    for (const kind of ROAD_KINDS) expect(isRoad(kind)).toBe(true);
    expect(isRoad('river')).toBe(false);
  });

  it('bridges a river, and lifting the bridge leaves the river', () => {
    const c = town();
    lay(c, 'river', 2);
    expect(lay(c, 'road_asphalt', 2).ok).toBe(true);
    expect(at(c, 2)).toBe('bridge');
    expect(c.dispatch({ type: 'REMOVE_ROAD', x: 2, y: 8 }).ok).toBe(true);
    expect(at(c, 2)).toBe('river');
    expect(c.dispatch({ type: 'REMOVE_ROAD', x: 2, y: 8 }).ok).toBe(true);
    expect(at(c, 2)).toBe('grass');
  });

  it('keeps a river off roads and buildings off a river, and never pays back more than was paid', () => {
    const c = town();
    lay(c, 'road_dirt', 1);
    lay(c, 'river', 2);
    expect(lay(c, 'river', 1).ok).toBe(false);
    expect(lay(c, 'sawah', 2).ok).toBe(false);
    const cheapest = Math.min(...ROAD_KINDS.map((k) => ECONOMY.buildings[k].cost));
    expect(Math.floor(ECONOMY.buildings.road.cost * 0.5)).toBeLessThan(cheapest);
  });

  it('saves and loads the new ground', () => {
    const c = town();
    lay(c, 'river', 1);
    lay(c, 'river', 2);
    lay(c, 'road_asphalt', 2);
    lay(c, 'road_paving', 3);
    const saved = JSON.parse(JSON.stringify(createSavePayload(c.getState(), 1)));
    const loaded = parseAndMigrateSave(saved);
    expect(loaded.ok && loaded.payload.state.world.terrain[8].slice(1, 4)).toEqual(['river', 'bridge', 'road_paving']);
  });
});
