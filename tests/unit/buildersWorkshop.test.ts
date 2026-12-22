/** The Bengkel Bangunan turns raw materials into building materials (the owner's request 2026-12-22). */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { STARTER_RECIPES } from '@/data/recipes/starterRecipes';
import { STRINGS } from '@/data/localization/strings';
import { restartable } from '@/domain/town/ready';
import type { GameState } from '@/domain/world/starterWorld';
import { townState } from '../fixtures/town';

const NOW = new Date(2026, 11, 21, 9).getTime();
const MIN = 60_000;
const SHOP = 'bengkel_bangunan';
const recipesAt = () => Object.entries(ECONOMY.recipes).filter(([, r]) => r.at === SHOP);

const start = (materials: Record<string, number>, patch: Partial<GameState> = {}) => {
  // a workshop costs wood and bamboo to put up: build with plenty, then hold only what the test says
  const c = new GameController({ ...townState(NOW), level: 20, currency: 100_000, population: 100, grantedWorkers: 20, ...patch, materials: { kayu: 50, bambu: 50 } });
  const placed = c.dispatch({ type: 'PLACE_BUILDING', definitionId: SHOP, originX: 8, originY: 6, timestampMs: NOW });
  c.dispatch({ type: 'ADVANCE_TIME', nowMs: NOW + MIN });
  c.dispatch({ type: 'HYDRATE_STATE', state: { ...c.getState(), materials } });
  return { c, id: placed.building!.instanceId, placed };
};
const make = (c: GameController, id: string, recipeId: string, at = NOW + MIN) => c.dispatch({ type: 'START_PRODUCTION', buildingInstanceId: id, recipeId, timestampMs: at });

describe('the workshop and its recipes', () => {
  it('is a workshop of its own, with recipes that make building materials', () => {
    expect(SHOP in ECONOMY.workshops).toBe(true);
    const made = recipesAt().map(([, r]) => (r as { gives: string }).gives);
    expect(made.sort()).toEqual(['genteng', 'paku', 'papan', 'parang']);
  });

  it('can be built', () => {
    expect(start({}).placed.ok).toBe(true);
  });

  it('has a name and every recipe has one, in both languages', () => {
    for (const locale of ['id', 'en'] as const) {
      expect(STRINGS[locale][`building.${SHOP}`], locale).toBeTruthy();
      for (const [id] of recipesAt()) expect(STRINGS[locale][`item.${id}`], `${locale} ${id}`).toBeTruthy();
    }
  });
});

describe('making planks from wood', () => {
  it('takes the wood when the job starts, and gives the planks when it is collected', () => {
    const { c, id } = start({ kayu: 10 });
    const need = STARTER_RECIPES.potong_papan.materialInputs.kayu;
    expect(make(c, id, 'potong_papan')).toMatchObject({ ok: true });
    expect(c.getState().materials.kayu).toBe(10 - need);
    expect(c.getState().materials.papan ?? 0).toBe(0);
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: NOW + MIN + STARTER_RECIPES.potong_papan.durationMs + MIN });
    expect(c.dispatch({ type: 'COLLECT_PRODUCTION', buildingInstanceId: id })).toMatchObject({ ok: true });
    expect(c.getState().materials.papan).toBe(STARTER_RECIPES.potong_papan.outputs[0].quantity);
  });

  it('takes no goods from the lumbung', () => {
    const { c, id } = start({ kayu: 10 });
    const before = JSON.stringify(c.getState().inventory);
    make(c, id, 'potong_papan');
    expect(JSON.stringify(c.getState().inventory)).toBe(before);
  });

  it('refuses when the wood is short, and takes nothing', () => {
    const { c, id } = start({ kayu: 1 });
    expect(make(c, id, 'potong_papan')).toEqual({ ok: false, error: 'INSUFFICIENT_INPUTS' });
    expect(c.getState().materials.kayu).toBe(1);
    expect(c.getState().factories.find((f) => f.buildingInstanceId === id)!.jobs).toHaveLength(0);
  });

  it('takes nothing either when the queue is full', () => {
    const { c, id } = start({ kayu: 100 });
    make(c, id, 'potong_papan');
    make(c, id, 'potong_papan');
    const left = c.getState().materials.kayu;
    expect(make(c, id, 'potong_papan')).toMatchObject({ ok: false, error: 'QUEUE_FULL' });
    expect(c.getState().materials.kayu).toBe(left);
  });

  it('gives the wood back when a waiting job is cancelled', () => {
    const { c, id } = start({ kayu: 100 });
    make(c, id, 'potong_papan');
    make(c, id, 'potong_papan');
    const spent = c.getState().materials.kayu;
    expect(c.dispatch({ type: 'CANCEL_JOB', buildingInstanceId: id, index: 1 })).toMatchObject({ ok: true });
    expect(c.getState().materials.kayu).toBe(spent + STARTER_RECIPES.potong_papan.materialInputs.kayu);
  });
});

describe('the other recipes', () => {
  it('make nails from bamboo, tiles from stone and machetes from wood and stone', () => {
    for (const [recipe, input, output] of [['serut_paku', 'bambu', 'paku'], ['bakar_genteng_batu', 'batu', 'genteng'], ['tempa_parang', 'kayu', 'parang']] as const) {
      const { c, id } = start({ kayu: 20, bambu: 20, batu: 20 });
      expect(make(c, id, recipe), recipe).toMatchObject({ ok: true });
      c.dispatch({ type: 'ADVANCE_TIME', nowMs: NOW + 3 * 60 * MIN });
      c.dispatch({ type: 'COLLECT_PRODUCTION', buildingInstanceId: id });
      expect(c.getState().materials[output], output).toBeGreaterThan(0);
      expect(c.getState().materials[input], input).toBeLessThan(20);
    }
  });
});

describe('restarting all', () => {
  it('repeats a materials recipe only while there is material for it', () => {
    const { c, id } = start({ kayu: 6 });
    make(c, id, 'potong_papan');
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: NOW + MIN + STARTER_RECIPES.potong_papan.durationMs + MIN });
    c.dispatch({ type: 'COLLECT_PRODUCTION', buildingInstanceId: id });
    expect(restartable(c.getState())).toHaveLength(0);
    c.dispatch({ type: 'HYDRATE_STATE', state: { ...c.getState(), materials: { ...c.getState().materials, kayu: 6 } } });
    expect(restartable(c.getState()).some((cmd) => cmd.type === 'START_PRODUCTION')).toBe(true);
  });
});
