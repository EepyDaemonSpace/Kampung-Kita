import { cropCycleFactor } from '@/domain/daylight/cycle';
/** League, feast, districts, boosters and landmarks (GDD v4 §4.3-§4.7, §10). */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { placeOf, rivalScores, rivalScoresNow } from '@/domain/league/league';
import { districts } from '@/domain/world/districts';
import type { GameState } from '@/domain/world/starterWorld';
import { townState } from '../fixtures/town';

const NOW = new Date(2026, 11, 21, 9).getTime(); // a Monday
const DAY = 86_400_000;
const all = Object.fromEntries(['padi', 'beras', 'jagung', 'singkong', 'cabai', 'kedelai', 'tebu', 'pisang', 'kelapa', 'gula_merah', 'tempe', 'telur', 'susu', 'keripik_singkong'].map((id) => [id, 500]));
const start = (patch: Partial<GameState> = {}) => new GameController({ ...townState(NOW), level: 14, inventory: { capacity: 99_999, items: { ...all } }, ...patch });
const later = (c: GameController, ms: number) => c.dispatch({ type: 'ADVANCE_TIME', nowMs: c.getState().lastSimAt + ms });

describe('Lomba Desa', () => {
  it('ranks against the same villages for the same save and week', () => {
    expect(rivalScores(1, 100, 0, 9)).toEqual(rivalScores(1, 100, 0, 9));
    expect(rivalScores(1, 100, 0, 9)).toHaveLength(ECONOMY.league.villages - 1);
  });

  it('counts orders and moves a winning village up once, with a prize', () => {
    const c = start();
    c.dispatch({ type: 'COMPLETE_ORDER', orderId: c.getState().orders[0].id });
    expect(c.getState().league.points).toBeGreaterThan(0);
    c.dispatch({ type: 'HYDRATE_STATE', state: { ...c.getState(), league: { ...c.getState().league, points: 10_000_000 } } });
    expect(placeOf(c.getState())).toBe(1);
    const kepeng = c.getState().kepeng;
    later(c, 7 * DAY);
    expect(c.getState().league.tier).toBe(1);
    expect(c.getState().league.points).toBe(0);
    expect(c.getState().kepeng).toBeGreaterThan(kepeng);
  });
});

describe('hajatan', () => {
  it('pays each course as it arrives and a chest for all four, only within its time', () => {
    const c = start();
    expect(c.getState().hajatan.courses).toHaveLength(4);
    expect(c.dispatch({ type: 'DELIVER_COURSE', index: 0 })).toMatchObject({ ok: false });
    c.dispatch({ type: 'ACCEPT_HAJATAN' });
    const kepeng = c.getState().kepeng;
    for (const index of [0, 1, 2, 3]) {
      const before = c.getState().currency;
      expect(c.dispatch({ type: 'DELIVER_COURSE', index })).toMatchObject({ ok: true });
      expect(c.getState().currency).toBeGreaterThan(before);
    }
    expect(c.getState().kepeng).toBeGreaterThanOrEqual(kepeng + ECONOMY.hajatan.chestKepeng);

    const late = start();
    late.dispatch({ type: 'ACCEPT_HAJATAN' });
    later(late, 3 * DAY);
    expect(late.dispatch({ type: 'DELIVER_COURSE', index: 0 })).toMatchObject({ ok: false });
  });
});

describe('districts', () => {
  it('pay once when their goal is met at the right level', () => {
    const c = start();
    expect(districts(c.getState()).find((d) => d.id === 'pusat')).toMatchObject({ done: 4, needed: 4, claimed: false });
    const before = c.getState().currency;
    expect(c.dispatch({ type: 'CLAIM_DISTRICT', id: 'pusat' })).toMatchObject({ ok: true });
    expect(c.getState().currency).toBeGreaterThan(before);
    expect(c.dispatch({ type: 'CLAIM_DISTRICT', id: 'pusat' })).toMatchObject({ ok: false });
    expect(c.dispatch({ type: 'CLAIM_DISTRICT', id: 'sawah_utara' })).toMatchObject({ ok: false });
  });
});

describe('boosters', () => {
  it('halve crop time while running, and are capped each day', () => {
    const c = start({ kepeng: 1000 });
    for (let i = 0; i < ECONOMY.boosters.pupuk.perDay; i++) expect(c.dispatch({ type: 'BUY_BOOST', id: 'pupuk' })).toMatchObject({ ok: true });
    expect(c.dispatch({ type: 'BUY_BOOST', id: 'pupuk' })).toMatchObject({ ok: false, error: 'DAILY_CAP' });
    c.dispatch({ type: 'PLANT_CROP', buildingInstanceId: 'bldg_6', cropId: 'jagung', timestampMs: c.getState().lastSimAt });
    const plot = c.getState().cropPlots.find((p) => p.buildingInstanceId === 'bldg_6')!;
    // the half comes on top of whatever the game's own day or night does
    expect(plot.readyAt! - plot.plantedAt!).toBe(Math.round((ECONOMY.crops.jagung.minutes * 60_000 * cropCycleFactor(c.getState(), plot.plantedAt!)) / 2));
  });

  it('a pouch turns kepeng into koin that grows with the level', () => {
    const c = start({ kepeng: 100 });
    const before = c.getState().currency;
    c.dispatch({ type: 'BUY_BOOST', id: 'kantong_kecil' });
    expect(c.getState().currency).toBe(before + ECONOMY.boosters.kantong_kecil.koinPerLevel * 14);
  });
});

describe('landmarks', () => {
  it('are village projects that take a lot of koin and goods', () => {
    expect(Object.keys(ECONOMY.projects)).toEqual(expect.arrayContaining(['gapura', 'alun_alun', 'stasiun', 'candi']));
    expect(ECONOMY.projects.candi.koin).toBeGreaterThan(ECONOMY.projects.gapura.koin);
  });
});

describe('the league during the week', () => {
  it('lets the rival villages gather points as the days pass', () => {
    const c = start();
    const early = rivalScoresNow(c.getState());
    later(c, 5 * DAY);
    expect(rivalScoresNow(c.getState())[0]).toBeGreaterThan(early[0]);
  });
});

describe('a feast accepted late in the week', () => {
  it('stays until its own time is up, even past Monday', () => {
    const c = start({ lastSimAt: NOW + 6 * DAY + 12 * 3_600_000 }); // Sunday night
    c.dispatch({ type: 'ACCEPT_HAJATAN' });
    const accepted = c.getState().hajatan;
    later(c, DAY);
    expect(c.getState().hajatan).toEqual(accepted);
    later(c, 2 * DAY);
    expect(c.getState().hajatan.week).toBeGreaterThan(accepted.week);
  });
});
