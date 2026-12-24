/** What the eras and districts add to how the village looks (GDD v4 §4.3, §4.7; plan rows 124 and 126). */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { prestigeLocked } from '@/domain/projects/projects';
import { houseLook } from '@/domain/town/looks';
import { vendors } from '@/domain/town/vendors';
import { hasPerk } from '@/domain/world/perks';
import { pickPerch, flightAt } from '@/game/fx/egrets';
import type { GameState } from '@/domain/world/starterWorld';
import { isRoad } from '@/domain/world/surfaces';
import { townState } from '../fixtures/town';

const NOW = new Date(2026, 2, 4, 9).getTime();
const done = { koin: 1, goods: {}, materials: {}, done: true };
/** The fixture town with its own roads taken up, then `n` road tiles along row 12. */
const withRoads = (n: number, projects: GameState['projects'] = {}): GameState => {
  const base = townState(NOW);
  const terrain = base.world.terrain.map((row, y) => row.map((t, x) => (y === 12 && x < n ? 'road' : isRoad(t) ? 'grass' : t)));
  return { ...base, projects, world: { ...base.world, terrain } };
};

describe('house looks', () => {
  it('stay as they were until the Gapura Desa stands, then every house of level 1 to 3 wears the Desa look', () => {
    const before = townState(NOW);
    const after = { ...before, projects: { gapura: done } };
    for (const level of [1, 2, 3]) {
      expect(houseLook(before, level)).toBeUndefined();
      expect(houseLook(after, level)).toBe(`bldg_house_desa_${level}`);
    }
    expect(houseLook(after, 4)).toBeUndefined();
  });
});

describe('street vendors', () => {
  it('come with the alun-alun, not before', () => {
    expect(vendors(withRoads(20))).toEqual([]);
    expect(vendors(withRoads(20, { alun_alun: done }))).toHaveLength(ECONOMY.eras.vendors);
  });

  it('stand on road tiles, spread along them, the same way every time', () => {
    const state = withRoads(30, { alun_alun: done });
    const spots = vendors(state);
    for (const v of spots) expect(state.world.terrain[v.y][v.x]).toBe('road');
    expect(new Set(spots.map((v) => v.x)).size).toBe(spots.length);
    expect(spots[2].x - spots[0].x).toBeGreaterThan(10);
    expect(vendors(state)).toEqual(spots);
  });

  it('turn up on a road the player lays', () => {
    const controller = new GameController(withRoads(0, { alun_alun: done }));
    expect(controller.dispatch({ type: 'PLACE_BUILDING', definitionId: 'road', originX: 8, originY: 8, timestampMs: NOW }).ok).toBe(true);
    expect(vendors(controller.getState())).toEqual([{ kind: 'bakso', x: 8, y: 8 }]);
  });

  it('are fewer on a short road, and none without one', () => {
    expect(vendors(withRoads(2, { alun_alun: done }))).toHaveLength(2);
    expect(vendors(withRoads(0, { alun_alun: done }))).toEqual([]);
  });
});

describe('prestige decorations', () => {
  it('open with the Candi Budaya, and are placeable decorations', () => {
    const before = townState(NOW);
    for (const id of ECONOMY.prestige) {
      expect(STARTER_BUILDINGS[id], id).toBeDefined();
      expect(STARTER_BUILDINGS[id].category).toBe('decoration');
      expect(prestigeLocked(before, id)).toBe(true);
      expect(prestigeLocked({ ...before, projects: { candi: done } }, id)).toBe(false);
    }
    expect(prestigeLocked(before, 'sumur')).toBe(false);
  });
});

describe('egrets over the fields', () => {
  it('belong to Sawah Utara once it is claimed', () => {
    expect(hasPerk({ districtsDone: [] }, 'sawah_utara')).toBe(false);
    expect(hasPerk({ districtsDone: ['sawah_utara'] }, 'sawah_utara')).toBe(true);
  });

  it('pick a new perch every time, never the one they stand on', () => {
    for (let current = 0; current < 4; current++) for (const roll of [0, 0.3, 0.99]) expect(pickPerch(4, current, () => roll)).not.toBe(current);
    expect(pickPerch(1, 0, () => 0.5)).toBe(0);
  });

  it('fly from one perch to the next along an arch that is highest in the middle', () => {
    const from = { x: 0, y: 100 };
    const to = { x: 200, y: 100 };
    expect(flightAt(from, to, 0)).toEqual(from);
    expect(flightAt(from, to, 1)).toEqual(to);
    const mid = flightAt(from, to, 0.5);
    expect(mid.x).toBeCloseTo(100);
    expect(mid.y).toBeLessThan(100);
  });
});
