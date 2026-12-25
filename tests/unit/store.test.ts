import { ECONOMY } from '@/data/balance/economy';
import { describe, expect, it } from 'vitest';
import { GameController, type GameCommand } from '@/application/controllers/gameController';
import { woodcutters } from '@/domain/forest/logging';
import { townState } from '../fixtures/town';
import type { GameState } from '@/domain/world/starterWorld';

const NOW = 1_000_000;
const DAY = 86_400_000;
const start = (patch: Partial<GameState> = {}) => new GameController({ ...townState(NOW), level: 10, kepeng: 500, ...patch });
const run = (c: GameController, cmd: GameCommand) => c.dispatch(cmd);
const worth = (s: GameState) => [s.currency, s.xp, s.inventory.items, s.materials];

describe('kepeng, earned by playing', () => {
  it('pays kepeng for the daily chest, once', () => {
    const task = { kind: 'harvest' as const, goal: 1, progress: 1, claimed: false };
    const c = start({ tasks: { day: 99999999, list: [task, task, task], chest: false, swapped: false }, kepeng: 0 });
    expect(run(c, { type: 'CLAIM_CHEST' })).toMatchObject({ ok: true });
    expect(c.getState().kepeng).toBe(ECONOMY.tugas.chest.kepeng);
    expect(run(c, { type: 'CLAIM_CHEST' })).toMatchObject({ ok: false });
  });

  it('pays 5 for a level', () => {
    const c = start({ level: 1, xp: 0, kepeng: 0, inventory: { capacity: 500, items: { padi: 200 } } });
    for (let i = 0; i < 40 && c.getState().level === 1; i++) {
      c.dispatch({ type: 'PLANT_CROP', buildingInstanceId: 'bldg_6', cropId: 'padi', timestampMs: c.getState().lastSimAt });
      c.dispatch({ type: 'ADVANCE_TIME', nowMs: c.getState().lastSimAt + 3_600_000 });
      c.dispatch({ type: 'HARVEST_CROP', buildingInstanceId: 'bldg_6' });
    }
    expect(c.getState().kepeng).toBe((c.getState().level - 1) * 5);
  });

  it('buys looks without touching anything that is worth something', () => {
    const c = start();
    const before = worth(c.getState());
    expect(run(c, { type: 'BUY_ITEM', id: 'house_bali' }).ok).toBe(true);
    expect(c.getState()).toMatchObject({ kepeng: 250, owned: ['house_bali'], worn: { house: 'house_bali' } });
    expect(run(c, { type: 'BUY_ITEM', id: 'house_bali' })).toMatchObject({ ok: false, error: 'ALREADY_OWNED' });
    run(c, { type: 'WEAR', kind: 'house', id: null });
    expect(c.getState().worn.house).toBeUndefined();
    expect(worth(c.getState())).toEqual(before);
    expect(run(start({ kepeng: 10 }), { type: 'BUY_ITEM', id: 'house_toraja' })).toMatchObject({ error: 'INSUFFICIENT_KEPENG' });
  });

  it('sells two jamu a day and no more', () => {
    const c = start({ jamu: 0 });
    expect([1, 2, 3].map(() => run(c, { type: 'BUY_JAMU' }).error)).toEqual([undefined, undefined, 'JAMU_CAP']);
    expect([c.getState().jamu, c.getState().kepeng]).toEqual([2, 480]);
    run(c, { type: 'ADVANCE_TIME', nowMs: c.getState().lastSimAt + DAY });
    expect(run(c, { type: 'BUY_JAMU' }).ok).toBe(true);
    expect(run(start({ jamu: 10 }), { type: 'BUY_JAMU' })).toMatchObject({ error: 'JAMU_FULL' });
  });

  it('sells one extra woodcutter', () => {
    const c = start();
    const crews = woodcutters(c.getState().world);
    run(c, { type: 'BUY_CREW' });
    expect(woodcutters(c.getState().world, c.getState().extraCrew)).toBe(crews + 1);
    expect(run(c, { type: 'BUY_CREW' })).toMatchObject({ error: 'ALREADY_OWNED' });
    expect(c.getState().kepeng).toBe(300);
  });

  it('places a shop decoration only once it is bought, and it earns no resident', () => {
    const c = start();
    const place = () => run(c, { type: 'PLACE_BUILDING', definitionId: 'shop_penjor', originX: 8, originY: 8, timestampMs: c.getState().lastSimAt });
    expect(place()).toMatchObject({ ok: false, error: 'LOCKED' });
    run(c, { type: 'BUY_ITEM', id: 'shop_penjor' });
    expect(place().ok).toBe(true);
    expect(c.getState().world.buildings.at(-1)!.definitionId.startsWith('deco_')).toBe(false);
  });
});

describe('pretend top up', () => {
  it('adds a pack of kepeng on the dev server', () => {
    const c = start({ kepeng: 1 });
    c.instant = true;
    expect(run(c, { type: 'TOP_UP', pack: 1 })).toMatchObject({ ok: true });
    expect(c.getState().kepeng).toBe(1 + ECONOMY.store.packs[1].kepeng);
    expect(run(c, { type: 'TOP_UP', pack: 9 })).toMatchObject({ ok: false, error: 'PACK_NOT_FOUND' });
  });

  it('grants nothing anywhere else', () => {
    const c = start({ kepeng: 1 });
    expect(run(c, { type: 'TOP_UP', pack: 1 })).toMatchObject({ ok: false, error: 'TOP_UP_CLOSED' });
    expect(c.getState().kepeng).toBe(1);
  });
});
