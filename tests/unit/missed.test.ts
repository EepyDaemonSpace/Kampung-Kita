/** Plan v4 items first missed: power capacity (task 106) and the Kepeng queue slot (task 114). */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { power, powerFactor } from '@/domain/town/utilities';
import type { GameState } from '@/domain/world/starterWorld';
import { townState } from '../fixtures/town';

const NOW = new Date(2026, 11, 21, 9).getTime();
/** The substation stands on a 3x3 plot, so the land at the usual spot (8, 8) is opened for it. */
const withRoom = (state: GameState): GameState => ({ ...state, world: { ...state.world, unlockedCells: state.world.unlockedCells.map((row, y) => row.map((c, x) => (x >= 8 && x < 11 && y >= 8 && y < 11 ? true : c))) } });
const start = (patch: Partial<GameState> = {}) =>
  new GameController(withRoom({ ...townState(NOW), level: 18, currency: 100_000, population: 40, inventory: { capacity: 500, items: { padi: 200 } }, ...patch }));
/** The mill raised to level 5 draws more than the town's own lines carry. */
/** More workshops than the town's own supply can feed. */
const hungry = (c: GameController) => {
  const state = c.getState();
  const mill = state.world.buildings.find((b) => b.definitionId === 'penggilingan')!;
  const more = ['pabrik_pakan', 'dapur_keripik', 'rumah_tempe'].map((definitionId, i) => ({ ...mill, instanceId: `more_${i}`, definitionId, originX: 20 + i * 2, originY: 20 }));
  c.dispatch({ type: 'HYDRATE_STATE', state: { ...state, world: { ...state.world, buildings: [...state.world.buildings, ...more] } } });
};
const batchMs = (c: GameController) => {
  c.dispatch({ type: 'START_PRODUCTION', buildingInstanceId: 'bldg_9', recipeId: 'beras', timestampMs: c.getState().lastSimAt });
  const job = c.getState().factories[0].jobs.at(-1)!;
  return job.readyAt - job.startedAt;
};

describe('power', () => {
  it('slows work when the town draws more than it has, and never stops it', () => {
    expect(powerFactor(start().getState())).toBe(1);
    const short = start();
    hungry(short);
    expect(power(short.getState()).demand).toBeGreaterThan(power(short.getState()).supply);
    const supplied = start();
    hungry(supplied);
    supplied.dispatch({ type: 'PLACE_BUILDING', definitionId: 'gardu', originX: 8, originY: 8, timestampMs: NOW });
    supplied.dispatch({ type: 'ADVANCE_TIME', nowMs: NOW + 3_600_000 });
    expect(batchMs(short)).toBeCloseTo(batchMs(supplied) * (1 + ECONOMY.utilities.slowWhenShort), -1);
    expect(short.getState().factories[0].jobs).toHaveLength(1);
  });

  it('is raised by a substation, and is not counted before level 18', () => {
    const c = start();
    hungry(c);
    expect(c.dispatch({ type: 'PLACE_BUILDING', definitionId: 'gardu', originX: 8, originY: 8, timestampMs: NOW })).toMatchObject({ ok: true });
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: NOW + 3_600_000 });
    expect(power(c.getState()).supply).toBe(ECONOMY.utilities.base + ECONOMY.utilities.perStation);
    expect(powerFactor(c.getState())).toBe(1);
    const early = start({ level: 17 });
    hungry(early);
    expect(powerFactor(early.getState())).toBe(1);
  });
});

describe('a queue slot bought with kepeng', () => {
  it('adds a slot to the chosen workshop, a few times at most', () => {
    const c = start({ kepeng: 1000 });
    const slots = () => c.getState().factories[0].slots;
    const before = slots();
    for (let i = 0; i < ECONOMY.conveniences.slotMax; i++) expect(c.dispatch({ type: 'BUY_KEPENG_SLOT', buildingInstanceId: 'bldg_9' })).toMatchObject({ ok: true });
    expect(slots()).toBe(before + ECONOMY.conveniences.slotMax);
    expect(c.getState().kepeng).toBe(1000 - ECONOMY.conveniences.slotMax * ECONOMY.conveniences.slotPrice);
    expect(c.dispatch({ type: 'BUY_KEPENG_SLOT', buildingInstanceId: 'bldg_9' })).toMatchObject({ ok: false });
  });
});
