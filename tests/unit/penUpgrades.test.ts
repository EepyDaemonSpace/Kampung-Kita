/** Pens grow like workshops, and some levels add a queue slot (GDD v4 §4.1, task 131). */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { createLivestockState, STARTER_LIVESTOCK } from '@/domain/livestock/livestock';
import { slotsOf } from '@/domain/production/mastery';
import { canUpgrade, upgradeCost, upgradeSpeed } from '@/domain/production/upgrade';
import type { GameState } from '@/domain/world/starterWorld';
import { townState } from '../fixtures/town';

const NOW = new Date(2026, 11, 21, 9).getTime();
const COOP = { instanceId: 'bldg_90', definitionId: 'kandang_ayam', originX: 4, originY: 8, footprint: { width: 2, height: 2 }, placedAt: 0, readyAt: 0, level: 1 };
const coopTown = (patch: Partial<GameState> = {}): GameState => {
  const base = townState(NOW);
  return {
    ...base,
    level: 20,
    currency: 100_000,
    materials: { paku: 20, papan: 20, genteng: 20 },
    inventory: { capacity: 200, items: { pakan_ayam: 5 } },
    world: { ...base.world, buildings: [...base.world.buildings, COOP] },
    livestock: [createLivestockState('bldg_90', 'kandang_ayam')],
    grantedWorkers: 20,
    ...patch,
  };
};

describe('pen upgrades', () => {
  it('can be upgraded like a workshop, and costs the same', () => {
    expect(canUpgrade(COOP)).toBe(true);
    const c = new GameController(coopTown());
    const cost = upgradeCost(COOP);
    expect(c.dispatch({ type: 'UPGRADE_BUILDING', buildingInstanceId: 'bldg_90' })).toMatchObject({ ok: true });
    expect(c.getState().world.buildings.find((b) => b.instanceId === 'bldg_90')!.level).toBe(2);
    expect(c.getState().currency).toBe(100_000 - cost.koin);
  });

  it('is not taken over while its animals are at work', () => {
    const c = new GameController(coopTown());
    c.dispatch({ type: 'FEED_ANIMAL', buildingInstanceId: 'bldg_90', timestampMs: NOW });
    expect(c.dispatch({ type: 'UPGRADE_BUILDING', buildingInstanceId: 'bldg_90' })).toMatchObject({ ok: false, error: 'FACTORY_NOT_IDLE' });
  });

  it('makes its animals faster, level by level', () => {
    const state = coopTown();
    const grown = { ...state, world: { ...state.world, buildings: state.world.buildings.map((b) => (b === COOP || b.instanceId === 'bldg_90' ? { ...b, level: 3 } : b)) } };
    const c = new GameController(grown);
    c.dispatch({ type: 'FEED_ANIMAL', buildingInstanceId: 'bldg_90', timestampMs: NOW });
    const animal = c.getState().livestock[0].animals.find((a) => a.status === 'PRODUCING')!;
    const plain = STARTER_LIVESTOCK.kandang_ayam.durationMs;
    expect(animal.readyAt! - animal.startedAt!).toBe(Math.round(plain * upgradeSpeed({ ...COOP, level: 3 })));
    expect(animal.readyAt! - animal.startedAt!).toBeLessThan(plain);
  });
});

describe('queue slots from upgrades', () => {
  const withMillLevel = (level: number) => {
    const base = townState(NOW);
    const mill = base.world.buildings.find((b) => b.instanceId === base.factories[0].buildingInstanceId)!;
    const s = { ...base, world: { ...base.world, buildings: base.world.buildings.map((b) => (b === mill ? { ...b, level } : b)) } };
    return { s, factory: s.factories[0] };
  };

  it('adds one slot at each level the table names', () => {
    const { s: plain, factory } = withMillLevel(1);
    const first = slotsOf(plain, factory);
    for (const at of ECONOMY.upgrades.slotAtLevels) {
      const { s, factory: f } = withMillLevel(at);
      const bonus = ECONOMY.upgrades.slotAtLevels.filter((l) => l <= at).length;
      expect(slotsOf(s, f)).toBe(Math.min(first + bonus, ECONOMY.queue.maxSlots + ECONOMY.conveniences.slotMax + ECONOMY.mastery.level3BonusSlots));
    }
  });

  it('keeps the queue as it was across an upgrade', () => {
    const { s, factory } = withMillLevel(1);
    expect(slotsOf(s, factory)).toBe(factory.slots);
  });
});
