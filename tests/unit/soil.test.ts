import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { plantSoil, yieldFor } from '@/domain/soil/soil';
import { townState } from '../fixtures/town';
import type { GameState } from '@/domain/world/starterWorld';

const NOW = 1_000_000;
const start = (patch: Partial<GameState> = {}) => {
  const town = townState(NOW);
  // plain ground: rich ground would start the soil at its best
  town.world.terrain = town.world.terrain.map((row) => row.map((t) => (t === 'fertile' ? 'grass' : t)));
  return new GameController({ ...town, level: 4, currency: 500, ...patch });
};
const EMPTY = 'bldg_6'; // a field with nothing on it in the test town
const sow = (c: GameController, cropId: string, compost = false) =>
  c.dispatch({ type: 'PLANT_CROP', buildingInstanceId: EMPTY, cropId, timestampMs: c.getState().lastSimAt, compost });
const reap = (c: GameController) => {
  const before = c.getState().inventory.items;
  c.dispatch({ type: 'ADVANCE_TIME', nowMs: c.getState().lastSimAt + 3_600_000 });
  c.dispatch({ type: 'HARVEST_CROP', buildingInstanceId: EMPTY });
  const after = c.getState().inventory.items;
  return Object.keys(after).reduce((sum, id) => sum + after[id] - (before[id] ?? 0), 0);
};

describe('soil, rotation and compost', () => {
  it('tires the soil with the same crop again: padi yields 2, 2, then 1', () => {
    const c = start();
    expect([0, 1, 2].map(() => (sow(c, 'padi'), reap(c)))).toEqual([2, 2, 1]);
  });

  it('rests it with kedelai, and with compost', () => {
    expect(plantSoil(1, 'padi', 'kedelai', false)).toBe(2);
    expect(plantSoil(1, 'padi', 'padi', true)).toBe(1);
    expect([plantSoil(3, 'jagung', 'kedelai', true), plantSoil(0, 'padi', 'padi', false)]).toEqual([3, 0]);
    expect([0, 1, 2, 3].map((f) => yieldFor(f, 0))).toEqual([1, 2, 2, 3]);
    expect(yieldFor(0, -1)).toBe(1);
  });

  it('makes one compost from every two animal products, and spends it only when asked', () => {
    const c = start({ compost: 1 });
    sow(c, 'padi', true);
    expect(c.getState().compost).toBe(0);
    const herd = { buildingInstanceId: 'coop', definitionId: 'kandang_ayam', animals: [0, 1].map(() => ({ status: 'READY' as const, readyAt: NOW })) };
    const state = c.getState();
    c.dispatch({ type: 'HYDRATE_STATE', state: { ...state, livestock: [herd as never] } });
    c.dispatch({ type: 'COLLECT_ANIMAL_PRODUCT', buildingInstanceId: 'coop' });
    expect(c.getState().compost).toBe(1);
  });

  it('is ignored before level 4', () => {
    const c = start({ level: 3 });
    expect([0, 1, 2].map(() => (sow(c, 'padi'), reap(c)))).toEqual([2, 2, 2]);
  });
});
