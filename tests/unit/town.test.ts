import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { populationCap } from '@/domain/town/town';
import type { GameState } from '@/domain/world/starterWorld';
import { townState as createInitialGameState } from '../fixtures/town';

const start = (patch: Partial<GameState> = {}) =>
  new GameController({ ...createInitialGameState(1000), ...patch });
const place = (c: GameController, definitionId: string, originX: number, originY: number) =>
  c.dispatch({ type: 'PLACE_BUILDING', definitionId, originX, originY, timestampMs: 1000 });

describe('town limits (GDD v3 §4.7)', () => {
  it('starts with room for 30 and a Pos Ronda adds 20', () => {
    const c = start({ level: 3, currency: 5000 });
    expect(populationCap(c.getState().world.buildings)).toBe(30);
    place(c, 'pos_ronda', 8, 6);
    expect(populationCap(c.getState().world.buildings)).toBe(50);
  });

  it('refuses a house that would not fit under the limit', () => {
    const c = start({ currency: 5000, population: 30 });
    expect(place(c, 'rumah', 8, 6)).toEqual({ ok: false, error: 'POPULATION_LIMIT' });
    expect(c.getState().currency).toBe(5000);
  });

  it('keeps a Pos Ronda whose room the town is using', () => {
    const c = start({ level: 3, currency: 5000, population: 40 });
    const post = place(c, 'pos_ronda', 8, 6);
    expect(
      c.dispatch({ type: 'REMOVE_BUILDING', buildingInstanceId: post.building!.instanceId }),
    ).toEqual({ ok: false, error: 'PEOPLE_NEEDED' });
  });
});
