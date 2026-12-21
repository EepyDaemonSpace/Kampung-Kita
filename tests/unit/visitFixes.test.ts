/** A visit should not be a chore: restart everything, see who lacks workers, clear the barn. */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY, sellValue } from '@/data/balance/economy';
import { restartable } from '@/domain/town/ready';
import { waiting } from '@/domain/town/waiting';
import { crew, demand } from '@/domain/town/workers';
import { townState } from '../fixtures/town';

const NOW = 1_800_000_000_000;
const coop = { instanceId: 'coop', definitionId: 'kandang_ayam', originX: 10, originY: 10, footprint: { width: 2, height: 2 }, level: 1, placedAt: 0, readyAt: 0 };
/** The test town with its mill set to mill rice again, and a coop with three hungry hens. */
const town = (items: Record<string, number>, population = 60) => {
  const base = townState(NOW);
  return new GameController({
    ...base,
    level: 6,
    population,
    grantedWorkers: 0,
    world: { ...base.world, buildings: [...base.world.buildings, coop] },
    factories: base.factories.map((f) => ({ ...f, lastRecipeId: 'beras' })),
    livestock: [{ buildingInstanceId: 'coop', definitionId: 'kandang_ayam', animals: [{ status: 'IDLE' }, { status: 'IDLE' }, { status: 'IDLE' }] }],
    inventory: { capacity: 500, items },
  });
};

describe('restart all', () => {
  it('feeds the hungry and fills every queue with its last recipe', () => {
    const c = town({ padi: 20, pakan_ayam: 5 });
    expect(restartable(c.getState())).toHaveLength(2);
    expect(c.dispatch({ type: 'RESTART_ALL', timestampMs: NOW })).toMatchObject({ ok: true });
    expect(c.getState().livestock[0].animals.every((a) => a.status === 'PRODUCING')).toBe(true);
    expect(c.getState().factories[0].jobs).toHaveLength(c.getState().factories[0].slots);
  });

  it('does what the stock allows and says when there is nothing to do', () => {
    const c = town({ padi: 2 });
    expect(c.dispatch({ type: 'RESTART_ALL', timestampMs: NOW })).toMatchObject({ ok: true });
    expect(c.getState().factories[0].jobs).toHaveLength(1);
    expect(c.dispatch({ type: 'RESTART_ALL', timestampMs: NOW })).toMatchObject({ ok: false });
  });
});

describe('upgrading a workshop', () => {
  it('asks for no extra workers', () => {
    expect(crew({ definitionId: 'penggilingan', level: 4 })).toBe(crew({ definitionId: 'penggilingan', level: 1 }));
    expect(demand(town({}).getState())).toBe(ECONOMY.workers.workshopCrew + ECONOMY.workers.penCrew);
  });
});

describe('a building short of workers', () => {
  it('is marked apart from an idle one', () => {
    const short = waiting(town({}, 10).getState()).filter((w) => w.kind === 'short').map((w) => w.building.instanceId);
    expect(short).toEqual(['coop']); // two workers: the older mill has them
    expect(waiting(town({}).getState()).some((w) => w.kind === 'short')).toBe(false);
  });
});

describe('selling the surplus', () => {
  it('keeps ten of every stack, starred or plain', () => {
    const c = town({ padi: 30, beras: 4, 'padi*': 20 });
    const before = c.getState().currency;
    expect(c.dispatch({ type: 'SELL_SURPLUS' })).toMatchObject({ ok: true });
    expect(c.getState().inventory.items).toEqual({ padi: ECONOMY.surplusKeep, beras: 4, 'padi*': ECONOMY.surplusKeep });
    expect(c.getState().currency - before).toBe(sellValue('padi', 30 - ECONOMY.surplusKeep) + sellValue('padi*', 20 - ECONOMY.surplusKeep));
    expect(c.dispatch({ type: 'SELL_SURPLUS' })).toMatchObject({ ok: false });
  });
});
