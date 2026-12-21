/** The seven findings of the 2026-12-22 play session. */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY, levelUpMaterials, priceOf, xpOf } from '@/data/balance/economy';
import { refreshExpress } from '@/domain/daily/express';
import { patchType } from '@/domain/forest/logging';
import { tendedFields } from '@/domain/farming/care';
import { tipsDone } from '@/domain/progression/tips';
import { createInitialGameState, type GameState } from '@/domain/world/starterWorld';

const NOW = 1_800_000_000_000;
const building = (definitionId: string, instanceId: string, x: number, y: number) => ({
  instanceId, definitionId, originX: x, originY: y, footprint: { width: 1, height: 1 }, level: 1, placedAt: 0, readyAt: 0,
});
/** A town with `count` ripe rice fields. */
const farm = (count: number, patch: Partial<GameState> = {}): GameState => {
  const base = createInitialGameState(NOW);
  const fields = Array.from({ length: count }, (_, i) => building('sawah', `f${i}`, i % 6, Math.floor(i / 6)));
  return {
    ...base,
    level: 5,
    inventory: { capacity: 500, items: {} },
    world: { ...base.world, buildings: fields },
    cropPlots: fields.map((f) => ({ buildingInstanceId: f.instanceId, status: 'READY' as const, cropId: 'padi', plantedAt: NOW - 1e6, readyAt: NOW - 1000, units: 2 })),
    ...patch,
  };
};
const harvestXp = (count: number) => {
  const c = new GameController(farm(count));
  const before = c.getState().xp;
  c.dispatch({ type: 'HARVEST_MANY', buildingInstanceIds: c.getState().cropPlots.map((p) => p.buildingInstanceId) });
  return c.getState().xp - before;
};

describe('1. a bigger farm does not mean faster levels', () => {
  it('gives full XP up to what the residents can tend', () => {
    expect(tendedFields(farm(1))).toBe(ECONOMY.fieldCare.base);
    expect(harvestXp(ECONOMY.fieldCare.base)).toBe(ECONOMY.fieldCare.base * 2 * xpOf('padi'));
  });

  it('spreads that XP over a farm beyond it', () => {
    const tended = harvestXp(ECONOMY.fieldCare.base);
    expect(harvestXp(48)).toBeGreaterThan(tended * 0.6);
    expect(harvestXp(48)).toBeLessThan(tended * 1.5);
  });

  it('lets a bigger town tend more', () => {
    expect(tendedFields(farm(1, { population: 50 }))).toBeGreaterThan(tendedFields(farm(1)));
  });
});

describe('2. express orders pay a premium, not a windfall', () => {
  const express = (patch: Partial<GameState>) => refreshExpress({ ...farm(0), known: ['padi'], lastSimAt: NOW, ...patch }).express.orders;

  it('waits for a warung', () => {
    expect(express({})).toHaveLength(0);
  });

  it('pays by the value of the goods, with no floor', () => {
    const base = farm(0);
    const orders = express({ world: { ...base.world, buildings: [building('warung', 'w', 0, 0), building('sawah', 's', 1, 0)] } });
    expect(orders.length).toBeGreaterThan(0);
    for (const order of orders) {
      const value = order.lines.reduce((sum, l) => sum + priceOf(l.itemId) * l.quantity, 0);
      expect(order.rewardCurrency).toBe(Math.round(value * ECONOMY.ojek.coinMultiplier * ECONOMY.express.payMultiplier));
    }
  });
});

describe('3 and 4. later crops and dishes stay worth it', () => {
  const perMinute = (id: string) => (2 * priceOf(id)) / ECONOMY.crops[id as keyof typeof ECONOMY.crops].minutes;

  it('keeps the slowest crop within a quarter of rice per field-minute', () => {
    for (const id of Object.keys(ECONOMY.crops)) expect(perMinute(id), id).toBeGreaterThan(perMinute('padi') / 4);
  });

  it('pays at least a third more for a dish than for its ingredients', () => {
    for (const [id, r] of Object.entries(ECONOMY.recipes as unknown as Record<string, { in: Record<string, number>; gives?: string; outQty?: number }>)) {
      if (r.gives) continue;
      const inputs = Object.entries(r.in).reduce((sum, [i, q]) => sum + priceOf(i) * q, 0);
      expect((priceOf(id) * (r.outQty ?? 1)) / inputs, id).toBeGreaterThanOrEqual(1.33);
    }
  });
});

describe('5. materials arrive early and can be sold', () => {
  it('gives planks, tiles and nails on the way to level 10', () => {
    const got = new Set(Array.from({ length: 9 }, (_, i) => Object.keys(levelUpMaterials(i + 2))).flat());
    for (const id of ['paku', 'papan', 'genteng']) expect(got).toContain(id);
  });

  it('sells spare wood for koin, never more than there is', () => {
    const c = new GameController(farm(0, { materials: { kayu: 25 }, currency: 0 }));
    expect(c.dispatch({ type: 'SELL_MATERIAL', materialId: 'kayu', quantity: 10 })).toMatchObject({ ok: true });
    expect(c.getState().currency).toBe(10 * ECONOMY.materialPrices.kayu);
    expect(c.getState().materials.kayu).toBe(15);
    expect(c.dispatch({ type: 'SELL_MATERIAL', materialId: 'kayu', quantity: 20 })).toMatchObject({ ok: false });
    expect(c.dispatch({ type: 'SELL_MATERIAL', materialId: 'paku', quantity: 1 })).toMatchObject({ ok: false });
  });
});

describe('6. the first minute', () => {
  it('fells the first bush in seconds', () => {
    const c = new GameController(createInitialGameState(NOW));
    expect(c.dispatch({ type: 'START_LOGGING', x: 4, y: 6, timestampMs: NOW })).toMatchObject({ ok: true });
    expect(c.getState().logging[0].readyAt - NOW).toBeLessThanOrEqual(15_000);
  });

  it('always has a bush under the arrow', () => {
    for (let seed = 1; seed < 200; seed++) expect(patchType(seed, 2, 3)).toBe('semak');
  });

  it('ticks the field tip on sowing, not on building', () => {
    const built = farm(1, { cropPlots: [{ buildingInstanceId: 'f0', status: 'EMPTY' }] });
    expect(tipsDone(built).field).toBe(false);
    expect(tipsDone(farm(1)).field).toBe(true);
  });
});
