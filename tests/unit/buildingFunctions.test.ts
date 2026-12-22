/** Every building does something, directly or not, and says so (GDD v4 §4.2, §4.7, §8). */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { STRINGS } from '@/data/localization/strings';
import { getUsedCapacity } from '@/domain/inventory/inventory';
import { warungBonus } from '@/domain/town/bonuses';
import { buildingFunction, hasOwnSheet } from '@/domain/town/functions';
import { coverage } from '@/domain/town/happiness';
import { power } from '@/domain/town/utilities';
import type { GameState } from '@/domain/world/starterWorld';
import type { PlacedBuilding } from '@/domain/world/types';
import { townState } from '../fixtures/town';

const NOW = 1_000_000;
const state = (patch: Partial<GameState> = {}): GameState => ({ ...townState(NOW), level: 20, ...patch });
const stand = (id: string, x = 4, y = 3): PlacedBuilding => ({
  instanceId: `t_${id}`,
  definitionId: id,
  originX: x,
  originY: y,
  footprint: STARTER_BUILDINGS[id].footprint,
  level: 1,
  placedAt: 0,
  readyAt: 0,
});
const withBuilding = (id: string, patch: Partial<GameState> = {}) => {
  const base = state(patch);
  const b = stand(id);
  return { s: { ...base, world: { ...base.world, buildings: [...base.world.buildings, b] } }, b };
};

describe('the storage upgrade needs a standing lumbung', () => {
  const materials = { paku: 3, papan: 3, genteng: 3 };
  const lumbung = (s: GameState) => s.world.buildings.find((b) => b.definitionId === 'lumbung')!;

  it('refuses when there is no lumbung, and takes nothing', () => {
    const base = state({ materials });
    const c = new GameController({ ...base, world: { ...base.world, buildings: base.world.buildings.filter((b) => b.definitionId !== 'lumbung') } });
    expect(c.dispatch({ type: 'UPGRADE_LUMBUNG' })).toEqual({ ok: false, error: 'NEEDS_LUMBUNG' });
    expect(c.getState().materials).toEqual(materials);
    expect(c.getState().inventory.capacity).toBe(base.inventory.capacity);
  });

  it('refuses while the lumbung is still going up', () => {
    const base = state({ materials });
    const going = { ...lumbung(base), placedAt: NOW - 10, readyAt: NOW + 600_000 };
    const c = new GameController({ ...base, world: { ...base.world, buildings: base.world.buildings.map((b) => (b.definitionId === 'lumbung' ? going : b)) } });
    expect(c.dispatch({ type: 'UPGRADE_LUMBUNG' })).toMatchObject({ ok: false, error: 'NEEDS_LUMBUNG' });
  });

  it('works with a finished one', () => {
    const c = new GameController(state({ materials }));
    expect(c.dispatch({ type: 'UPGRADE_LUMBUNG' })).toMatchObject({ ok: true });
  });
});

describe('every building has a function', () => {
  const ids = Object.keys(STARTER_BUILDINGS);

  it('either has its own sheet (fields, houses, workshops, pens) or a function card', () => {
    for (const id of ids) {
      const { s, b } = withBuilding(id);
      expect(hasOwnSheet(id) || buildingFunction(s, b) !== null, id).toBe(true);
    }
  });

  it('says it in words, in both languages', () => {
    for (const id of ids) {
      const { s, b } = withBuilding(id);
      const fn = buildingFunction(s, b);
      if (!fn) continue;
      for (const locale of ['id', 'en'] as const) {
        expect(STRINGS[locale][`fn.${fn.group}`], `${locale} fn.${fn.group}`).toBeTruthy();
        for (const fact of fn.facts) expect(STRINGS[locale][fact.labelKey], `${locale} ${fact.labelKey}`).toBeTruthy();
      }
    }
  });
});

describe('what a building reports', () => {
  it('the lumbung: what is stored, and a shortcut to the storage', () => {
    const { s, b } = withBuilding('lumbung');
    const fn = buildingFunction(s, b)!;
    expect(fn.group).toBe('lumbung');
    expect(fn.action).toBe('inventory');
    expect(fn.facts[0].value).toBe(`${getUsedCapacity(s.inventory)}/${s.inventory.capacity}`);
  });

  it('the warung: the order bonus it pays now, and a shortcut to the orders', () => {
    const { s, b } = withBuilding('warung');
    const fn = buildingFunction(s, b)!;
    expect(fn.action).toBe('orders');
    expect(fn.facts.find((f) => f.labelKey === 'fn.fact.orderBonus')?.value).toBe(`+${Math.round(warungBonus(s.world, s.lastSimAt) * 100)}%`);
  });

  it('a well: how many homes it waters, the same share the town\'s water need counts', () => {
    const { s, b } = withBuilding('sumur');
    const homes = s.world.buildings.filter((x) => x.definitionId === 'rumah').length;
    const [covered] = buildingFunction(s, b)!.facts.find((f) => f.labelKey === 'fn.fact.homes')!.value.split('/').map(Number);
    expect(Math.round((covered / homes) * 100)).toBe(coverage(s, 'sumur'));
  });

  it('a community building: the room it adds to the town', () => {
    const { s, b } = withBuilding('posyandu');
    const fn = buildingFunction(s, b)!;
    expect(fn.facts.find((f) => f.labelKey === 'fn.fact.room')?.value).toBe(`+${ECONOMY.community.posyandu.capBonus}`);
  });

  it('the substation: the power it adds against the power in use', () => {
    const { s, b } = withBuilding('gardu');
    const { demand, supply } = power(s);
    expect(buildingFunction(s, b)!.facts.find((f) => f.labelKey === 'fn.fact.power')?.value).toBe(`${demand}/${supply}`);
  });

  it('a decoration: the houses it helps, and a bought look says it changes nothing', () => {
    const { s, b } = withBuilding('deco_lamp');
    expect(buildingFunction(s, b)!.group).toBe('deco');
    const { s: s2, b: b2 } = withBuilding('shop_penjor');
    expect(buildingFunction(s2, b2)!.group).toBe('shop');
  });
});
