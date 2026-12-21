/** Release 2 and 3 (GDD v3 §18, §19). */
import { describe, expect, it } from 'vitest';
import { GameController, type GameCommand } from '@/application/controllers/gameController';
import { ECONOMY, LEVEL_XP, unlocksAt } from '@/data/balance/economy';
import { makeableGoods } from '@/domain/orders/orders';
import { activeEvent } from '@/domain/events/events';
import { createInitialGameState, type GameState } from '@/domain/world/starterWorld';
import { createSavePayload } from '@/persistence/migrations/saveSchema';

const NOW = new Date(2026, 2, 2, 8).getTime(); // a Monday in March: no celebration on
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const start = (patch: Partial<GameState> = {}) =>
  new GameController({
    ...createInitialGameState(NOW),
    level: 50,
    currency: 100_000,
    population: 120,
    materials: { kayu: 999, bambu: 999, batu: 999, paku: 99, papan: 99, genteng: 99 },
    inventory: { capacity: 2000, items: {} },
    ...patch,
  });
const run = (c: GameController, command: GameCommand) => c.dispatch(command);
const stock = (c: GameController, items: Record<string, number>) =>
  c.dispatch({ type: 'HYDRATE_STATE', state: { ...c.getState(), inventory: { capacity: 2000, items: { ...c.getState().inventory.items, ...items } } } });
const place = (c: GameController, definitionId: string, originX: number, originY: number) => {
  const res = c.dispatch({ type: 'PLACE_BUILDING', definitionId, originX, originY, timestampMs: c.getState().lastSimAt });
  expect(res, `${definitionId}: ${res.error}`).toMatchObject({ ok: true });
  return res.building!.instanceId;
};
const later = (c: GameController, ms: number) => c.dispatch({ type: 'ADVANCE_TIME', nowMs: c.getState().lastSimAt + ms });

describe('levels 21 to 50', () => {
  it('unlocks something at every level', () => {
    expect(LEVEL_XP).toHaveLength(50);
    for (let level = 2; level <= 50; level++) expect(unlocksAt(level), `level ${level}`).not.toHaveLength(0);
    for (let i = 1; i < 50; i++) expect(LEVEL_XP[i]).toBeGreaterThan(LEVEL_XP[i - 1]);
  });
});

describe('the market truck', () => {
  const loaded = () => {
    const c = start({ level: 21 });
    place(c, 'sawah', 0, 0);
    const crates = c.getState().truck!.wagons;
    expect(crates).toHaveLength(ECONOMY.truk.crates);
    stock(c, Object.fromEntries(crates.map((w) => [w.itemId, 200])));
    return c;
  };

  it('leaves with three crates, returns after four hours with three materials', () => {
    const c = loaded();
    for (const index of [0, 1]) run(c, { type: 'LOAD_TRUCK', index });
    expect(run(c, { type: 'SEND_TRUCK', timestampMs: c.getState().lastSimAt })).toMatchObject({ ok: false, error: 'TOO_FEW_CRATES' });
    run(c, { type: 'LOAD_TRUCK', index: 2 });
    run(c, { type: 'SEND_TRUCK', timestampMs: c.getState().lastSimAt });
    later(c, ECONOMY.truk.tripMinutes * MIN - 1000);
    expect(run(c, { type: 'UNLOAD_TRUCK' })).toMatchObject({ ok: false });
    later(c, 2000);
    const before = c.getState();
    expect(run(c, { type: 'UNLOAD_TRUCK' })).toMatchObject({ ok: true });
    const after = c.getState();
    const count = (s: GameState) => Object.values(s.materials).reduce((a, b) => a + b, 0);
    expect(count(after) - count(before)).toBe(3);
    expect(after.currency).toBeGreaterThan(before.currency);
    expect(after.truck!.wagons.every((w) => !w.loaded)).toBe(true);
  });
});

describe('the pinisi', () => {
  const sail = (c: GameController) => run(c, { type: 'SAIL', island: 'bali', timestampMs: c.getState().lastSimAt });

  it('takes provisions and brings the island good home, only when there is room', () => {
    const c = start();
    stock(c, { beras: 10, telur: 10 });
    expect(sail(c)).toMatchObject({ ok: true });
    expect(c.getState().inventory.items.beras).toBe(10 - ECONOMY.islands.bali.needs.beras);
    expect(sail(c)).toMatchObject({ ok: false, error: 'BOAT_AWAY' });
    later(c, ECONOMY.islands.bali.hours * HOUR);
    c.dispatch({ type: 'HYDRATE_STATE', state: { ...c.getState(), inventory: { capacity: 8, items: { padi: 1 } } } });
    expect(run(c, { type: 'UNLOAD_BOAT' })).toMatchObject({ ok: false, error: 'CAPACITY_EXCEEDED' });
    c.dispatch({ type: 'HYDRATE_STATE', state: { ...c.getState(), inventory: { capacity: 50, items: {} } } });
    expect(run(c, { type: 'UNLOAD_BOAT' })).toMatchObject({ ok: true });
    expect(c.getState().inventory.items.garam).toBe(ECONOMY.islands.bali.qty);
    expect(c.getState().voyage).toBeNull();
  });

  it('lets orders ask for island goods only once the island is open', () => {
    expect(makeableGoods(start({ level: 23 }).getState())).not.toContain('garam');
    expect(makeableGoods(start({ level: 24 }).getState())).toContain('garam');
  });
});

describe('the mine', () => {
  it('turns food into materials, even with a full lumbung, and no order asks for them', () => {
    const c = start();
    const mine = place(c, 'tambang', 0, 0);
    later(c, HOUR);
    stock(c, { nasi_goreng: 1 });
    run(c, { type: 'START_PRODUCTION', buildingInstanceId: mine, recipeId: 'galian_batu', timestampMs: c.getState().lastSimAt });
    later(c, 2 * HOUR);
    c.dispatch({ type: 'HYDRATE_STATE', state: { ...c.getState(), inventory: { capacity: 0, items: {} } } });
    const batu = c.getState().materials.batu;
    expect(run(c, { type: 'COLLECT_PRODUCTION', buildingInstanceId: mine })).toMatchObject({ ok: true });
    expect(c.getState().materials.batu).toBe(batu + 6);
    expect(makeableGoods(c.getState())).not.toContain('batu');
    expect(makeableGoods(c.getState())).not.toContain('galian_batu');
  });
});

describe('the wildlife park', () => {
  it('pays ticket money for a fed animal and puts nothing in the lumbung', () => {
    const c = start();
    const pen = place(c, 'kandang_komodo', 0, 0);
    later(c, HOUR);
    stock(c, { lele: 3 });
    expect(run(c, { type: 'FEED_ANIMAL', buildingInstanceId: pen, timestampMs: c.getState().lastSimAt })).toMatchObject({ ok: true });
    expect(c.getState().inventory.items.lele ?? 0).toBe(0);
    later(c, ECONOMY.park.komodo.minutes * MIN);
    const before = c.getState().currency;
    expect(run(c, { type: 'COLLECT_ANIMAL_PRODUCT', buildingInstanceId: pen })).toMatchObject({ ok: true });
    expect(c.getState().currency - before).toBe(ECONOMY.park.komodo.tickets);
    expect(c.getState().inventory.items).toEqual({});
  });
});

describe('seasonal events', () => {
  const august = new Date(2026, 7, 12, 9).getTime();
  const party = () => {
    const c = start({ lastSimAt: august });
    stock(c, { beras: 100, telur: 100, keripik_singkong: 100 });
    return c;
  };

  it('pays each step once a year, only on its days', () => {
    expect(activeEvent(NOW)).toBeNull();
    expect(activeEvent(august)?.id).toBe('agustusan');
    const c = party();
    const kepeng = c.getState().kepeng;
    expect(run(c, { type: 'CELEBRATE', step: 0 })).toMatchObject({ ok: true });
    expect(c.getState().kepeng).toBe(kepeng + 10);
    expect(run(c, { type: 'CELEBRATE', step: 0 })).toMatchObject({ ok: false, error: 'ALREADY_DONE' });
    run(c, { type: 'CELEBRATE', step: 2 });
    expect(c.getState().owned).toContain('shop_bendera');
    expect(run(start(), { type: 'CELEBRATE', step: 0 })).toMatchObject({ ok: false, error: 'NO_EVENT' });
  });
});

describe('pacu jalur', () => {
  const race = () => {
    const c = start();
    stock(c, { nasi_goreng: 100 });
    return c;
  };

  it('ranks a week of provisions against the same rivals every time, and pays once', () => {
    const outcome = () => {
      const c = race();
      run(c, { type: 'PADDLE', itemId: 'nasi_goreng', quantity: 40 });
      later(c, 7 * DAY);
      return { place: c.getState().race!.last!.place, currency: c.getState().currency };
    };
    const first = outcome();
    expect(outcome()).toEqual(first);
    expect(first.currency).toBe(100_000 + ECONOMY.pacu.prizes[first.place - 1]);
  });

  it('pays nothing for a week with nothing given', () => {
    const c = race();
    later(c, 7 * DAY);
    expect(c.getState().currency).toBe(100_000);
  });
});

describe('saving', () => {
  it('keeps the new systems through a save', () => {
    const c = start();
    place(c, 'sawah', 0, 0);
    stock(c, { beras: 10, telur: 10 });
    run(c, { type: 'SAIL', island: 'bali', timestampMs: c.getState().lastSimAt });
    const saved = JSON.parse(JSON.stringify(createSavePayload(c.getState(), 1))).state;
    expect(saved.voyage).toEqual(c.getState().voyage);
    expect(saved.truck).toEqual(c.getState().truck);
  });
});
