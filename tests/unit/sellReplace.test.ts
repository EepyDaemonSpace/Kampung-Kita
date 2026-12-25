import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { sellBuilding } from '@/domain/world/sell';
import type { GameState } from '@/domain/world/starterWorld';
import { townState } from '../fixtures/town';

const NOW = 1_700_000_000_000;
const MILL = 'bldg_9'; // made a feed mill below (the rice mill is free), 2x2 at (1, 6)
function town(): GameState {
  const s = { ...townState(NOW), lastSimAt: NOW, currency: 99_999, level: 30, population: 30 };
  s.world.buildings = s.world.buildings.map((b) => (b.instanceId === MILL ? { ...b, definitionId: 'pabrik_pakan' } : b));
  return s;
}
const busy = (s: GameState): GameState => ({
  ...s,
  factories: s.factories.map((f) => (f.buildingInstanceId === MILL ? { ...f, jobs: [{ recipeId: 'recipe_beras', startedAt: NOW, readyAt: NOW + 1 }] } : f)),
});
const replace = (c: GameController, definitionId: string, keep = false) =>
  c.dispatch({ type: 'REPLACE_BUILDING', buildingInstanceId: MILL, definitionId, keep, timestampMs: NOW });

describe('selling and replacing (GDD v4 §4.11)', () => {
  const cost = (id: string) => STARTER_BUILDINGS[id].cost;

  it('sells for half the koin and no materials', () => {
    const start = town();
    const sold = sellBuilding(start, MILL);
    expect(sold.ok && sold.state.currency).toBe(start.currency + Math.floor(cost('pabrik_pakan') / 2));
    expect(sold.ok && sold.state.materials).toEqual(start.materials);
  });

  it('will not sell what is busy: a queue, a growing crop or a site', () => {
    expect(sellBuilding(busy(town()), MILL)).toMatchObject({ ok: false, error: 'FACTORY_NOT_IDLE' });
    const s = town();
    const field = s.cropPlots[0].buildingInstanceId;
    s.cropPlots = s.cropPlots.map((p) => (p.buildingInstanceId === field ? { ...p, status: 'GROWING', cropId: 'padi', readyAt: NOW + 1 } : p));
    expect(sellBuilding(s, field)).toMatchObject({ ok: false, error: 'BUILDING_BUSY' });
    s.world.buildings = s.world.buildings.map((b) => (b.instanceId === MILL ? { ...b, readyAt: NOW + 1 } : b));
    expect(sellBuilding(s, MILL)).toMatchObject({ ok: false, error: 'UNDER_CONSTRUCTION' });
  });

  it('replaces with another of the same kind and size, trading the old one in', () => {
    const c = new GameController(town());
    const before = c.getState();
    expect(replace(c, 'bengkel_bangunan')).toMatchObject({ ok: true });
    const s = c.getState();
    expect(s.world.buildings.some((b) => b.instanceId === MILL)).toBe(false);
    expect(s.world.buildings.find((b) => b.definitionId === 'bengkel_bangunan')).toMatchObject({ originX: 1, originY: 6 });
    expect(s.currency).toBe(before.currency - cost('bengkel_bangunan') + Math.floor(cost('pabrik_pakan') / 2));
  });

  it('keeps the old one in the store at the full price when asked', () => {
    const c = new GameController(town());
    const before = c.getState().currency;
    expect(replace(c, 'bengkel_bangunan', true).ok).toBe(true);
    expect(c.getState().stored.map((x) => x.building.instanceId)).toEqual([MILL]);
    expect(c.getState().currency).toBe(before - cost('bengkel_bangunan'));
  });

  it('keeps the level on the new one, and cancelling its site still returns everything paid', () => {
    const start = town();
    start.world.buildings = start.world.buildings.map((b) => (b.instanceId === MILL ? { ...b, level: 3 } : b));
    const c = new GameController(start);
    expect(replace(c, 'bengkel_bangunan').ok).toBe(true);
    const paid = c.getState();
    const site = paid.world.buildings.find((b) => b.definitionId === 'bengkel_bangunan')!;
    expect(site.level).toBe(3);
    expect(c.dispatch({ type: 'REMOVE_BUILDING', buildingInstanceId: site.instanceId }).ok).toBe(true);
    expect(c.getState().currency).toBe(paid.currency + cost('bengkel_bangunan'));
  });

  it('leaves the level with the old one when it is stored instead', () => {
    const start = town();
    start.world.buildings = start.world.buildings.map((b) => (b.instanceId === MILL ? { ...b, level: 3 } : b));
    const c = new GameController(start);
    expect(replace(c, 'bengkel_bangunan', true).ok).toBe(true);
    expect(c.getState().stored[0].building.level).toBe(3);
    expect(c.getState().world.buildings.find((b) => b.definitionId === 'bengkel_bangunan')!.level).toBe(1);
  });

  it('pays only the sell-back for a building that is being upgraded', () => {
    const start = town();
    start.materials = { ...start.materials, paku: 9, papan: 9, genteng: 9 };
    start.world.buildings = start.world.buildings.map((b) => (b.instanceId === MILL ? { ...b, spent: { koin: 1_000, materials: {} } } : b));
    const c = new GameController(start);
    expect(c.dispatch({ type: 'UPGRADE_BUILDING', buildingInstanceId: MILL }).ok).toBe(true);
    const before = c.getState().currency;
    expect(c.dispatch({ type: 'REMOVE_BUILDING', buildingInstanceId: MILL }).ok).toBe(true);
    expect(c.getState().currency).toBe(before + Math.floor(cost('pabrik_pakan') / 2));
  });

  it('changes nothing when refused', () => {
    for (const [state, id, error] of [
      [town(), 'kandang_ayam', 'WRONG_KIND'],
      [town(), 'pabrik_pakan', 'WRONG_KIND'],
      [busy(town()), 'bengkel_bangunan', 'FACTORY_NOT_IDLE'],
      [{ ...town(), currency: 0 }, 'bengkel_bangunan', 'INSUFFICIENT_CURRENCY'],
    ] as const) {
      const c = new GameController(state);
      const before = JSON.stringify(c.getState());
      expect(replace(c, id)).toMatchObject({ ok: false, error });
      expect(JSON.stringify(c.getState())).toBe(before);
    }
  });
});

describe('build mode cannot make money (plan task 167)', () => {
  it('pays back less than a thing costs, for everything that can be bought', () => {
    expect(ECONOMY.buildMode.sellBack).toBeLessThan(1);
    expect(ECONOMY.buildMode.tradeIn).toBeLessThan(1);
    for (const def of Object.values(STARTER_BUILDINGS)) {
      const s = town();
      s.world.buildings = [{ instanceId: 'x', definitionId: def.id, originX: 0, originY: 0, footprint: def.footprint, placedAt: 0, readyAt: 0, level: 1 }];
      s.population = 0;
      const sold = sellBuilding(s, 'x');
      if (sold.ok) expect(sold.refund, def.id).toBeLessThanOrEqual(def.cost * ECONOMY.buildMode.sellBack);
    }
  });
});
