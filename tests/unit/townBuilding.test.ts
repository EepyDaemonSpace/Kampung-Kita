import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { needsMet } from '@/domain/town/needs';
import { warungBonus } from '@/domain/town/bonuses';
import { rankOf } from '@/domain/town/rank';
import { createInitialGameState, type GameState } from '@/domain/world/starterWorld';

const NOW = 1_000_000;
const MIN = 60_000;
/** A new town with room to build (12x12 open) and plenty of everything. */
const town = (patch: Partial<GameState> = {}) => {
  const s = createInitialGameState(NOW);
  const unlockedCells = s.world.unlockedCells.map((row, y) => row.map((_, x) => x < 12 && y < 12));
  return new GameController({
    ...s,
    world: { ...s.world, unlockedCells },
    currency: 50_000,
    materials: { kayu: 100, bambu: 100, batu: 100, papan: 20, genteng: 20 },
    ...patch,
  });
};
const place = (c: GameController, definitionId: string, originX: number, originY: number) =>
  c.dispatch({ type: 'PLACE_BUILDING', definitionId, originX, originY, timestampMs: c.getState().lastSimAt });
const at = (c: GameController, ms: number) => c.dispatch({ type: 'ADVANCE_TIME', nowMs: ms });
const all = (c: GameController, id: string) => c.getState().world.buildings.filter((b) => b.definitionId === id);
const upgrade = (c: GameController, id: string) => c.dispatch({ type: 'UPGRADE_HOUSE', buildingInstanceId: id, timestampMs: c.getState().lastSimAt });
const remove = (c: GameController, id: string) => c.dispatch({ type: 'REMOVE_BUILDING', buildingInstanceId: id });

describe('construction takes time', () => {
  it('builds the first of each in ten seconds and later ones by their size', () => {
    const c = town();
    place(c, 'rumah', 0, 0);
    place(c, 'rumah', 2, 0);
    const [first, second] = all(c, 'rumah');
    expect(first.readyAt - NOW).toBe(ECONOMY.town.firstBuildSeconds * 1000);
    expect(second.readyAt - NOW).toBe(2 * MIN);
    // fields, roads and decorations need no builder
    place(c, 'sawah', 0, 4);
    expect(all(c, 'sawah')[0].readyAt).toBe(NOW);
  });

  it('keeps a third building waiting for one of the two builders', () => {
    const c = town({ population: 0 }); // room for three houses
    place(c, 'rumah', 0, 0);
    place(c, 'rumah', 2, 0);
    place(c, 'rumah', 4, 0);
    const [first, , third] = all(c, 'rumah');
    expect(third.readyAt).toBe(first.readyAt + 2 * MIN);
  });

  it('lets nothing work until it is built', () => {
    const c = town({ inventory: { capacity: 50, items: { padi: 10 } } });
    place(c, 'sawah', 0, 4);
    place(c, 'warung', 2, 4);
    place(c, 'penggilingan', 6, 4);
    expect(c.getState().orders).toEqual([]);
    const mill = all(c, 'penggilingan')[0].instanceId;
    const start = () => c.dispatch({ type: 'START_PRODUCTION', buildingInstanceId: mill, recipeId: 'beras', timestampMs: c.getState().lastSimAt });
    expect(start()).toEqual({ ok: false, error: 'UNDER_CONSTRUCTION' });
    at(c, NOW + MIN);
    expect(start().ok).toBe(true);
    expect(c.getState().orders.length).toBeGreaterThan(0);
  });

  it('asks no wood for the founding buildings, and returns everything for one not yet built', () => {
    const c = town({ materials: {} });
    expect(place(c, 'penggilingan', 0, 0).ok).toBe(true);
    expect(place(c, 'rumah', 4, 0).ok).toBe(true);
    expect(place(c, 'rumah', 6, 0)).toEqual({ ok: false, error: 'INSUFFICIENT_INPUTS' });
    const rich = town();
    place(rich, 'rumah', 0, 0);
    place(rich, 'rumah', 2, 0);
    remove(rich, all(rich, 'rumah')[1].instanceId);
    expect(rich.getState().materials.kayu).toBe(100);
    expect(rich.getState().currency).toBe(50_000 - ECONOMY.buildings.rumah.cost);
  });

  it('can be finished at once with jamu', () => {
    const c = town({ jamu: 1 });
    place(c, 'penggilingan', 0, 0);
    const id = all(c, 'penggilingan')[0].instanceId;
    expect(c.dispatch({ type: 'USE_JAMU', target: { kind: 'building', buildingInstanceId: id } }).ok).toBe(true);
    expect(all(c, 'penggilingan')[0].readyAt).toBeLessThanOrEqual(c.getState().lastSimAt);
  });
});

describe('houses grow when their needs are met', () => {
  const settled = () => {
    const c = town();
    place(c, 'rumah', 0, 0);
    place(c, 'sumur', 3, 0);
    place(c, 'warung', 0, 4);
    at(c, NOW + MIN);
    return c;
  };

  it('knows what is in reach, and upgrades only when it all is', () => {
    const c = settled();
    const house = all(c, 'rumah')[0];
    expect(needsMet(c.getState().world, house, c.getState().lastSimAt)).toEqual(['sumur', 'warung']);
    const before = c.getState().population;
    expect(upgrade(c, house.instanceId).ok).toBe(true);
    expect(c.getState().population).toBe(before + 3);
    expect(all(c, 'rumah')[0].level).toBe(2);
    expect(upgrade(c, house.instanceId)).toEqual({ ok: false, error: 'UNDER_CONSTRUCTION' });
    at(c, NOW + 20 * MIN);
    expect(upgrade(c, house.instanceId)).toEqual({ ok: false, error: 'NEEDS_MISSING' });
  });

  it('takes back exactly the residents a removed house brought', () => {
    const c = settled();
    const house = all(c, 'rumah')[0];
    const before = c.getState().population;
    upgrade(c, house.instanceId);
    at(c, NOW + 20 * MIN);
    expect(remove(c, house.instanceId).ok).toBe(true);
    expect(c.getState().population).toBe(before - ECONOMY.house.population);
  });
});

describe('placement pays, and never punishes', () => {
  it('adds a resident for a comfortable, pretty house and keeps them if the decorations go', () => {
    const c = town();
    place(c, 'rumah', 4, 4);
    at(c, NOW + MIN);
    const before = c.getState().population;
    for (const [x, y] of [[3, 4], [3, 5], [4, 3]]) place(c, 'deco_bush', x, y);
    expect(c.getState().population).toBe(before + 1);
    remove(c, all(c, 'deco_bush')[0].instanceId);
    expect(c.getState().population).toBe(before + 1);
  });

  it('pays the warung more the more houses stand near it, up to a fifth', () => {
    const built = (definitionId: string, originX: number, originY: number, width = 2) => ({
      instanceId: `${definitionId}_${originX}_${originY}`,
      definitionId,
      originX,
      originY,
      footprint: { width, height: width === 2 && definitionId === 'warung' ? 1 : width },
      placedAt: NOW,
      readyAt: NOW,
      level: 1,
    });
    const world = (houses: number) => ({
      ...createInitialGameState(NOW).world,
      buildings: [built('warung', 4, 4), ...Array.from({ length: houses }, (_, i) => built('rumah', (i % 6) * 2, i < 6 ? 0 : 6))],
    });
    expect([4, 5, 10].map((n) => warungBonus(world(n), NOW))).toEqual([0, 0.05, 0.1]);
    expect(warungBonus(world(12), NOW)).toBeLessThanOrEqual(0.2);
  });

  it('ranks the town by its residents, and only dresses it up', () => {
    expect([10, 60, 150, 300].map(rankOf)).toEqual(['kampung', 'desa', 'kecamatan', 'kota_kecil']);
    const c = town();
    expect(place(c, 'deco_sign', 0, 0)).toEqual({ ok: false, error: 'RANK_TOO_LOW' });
  });
});
