import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { seasonAt, seasonDelta, seasonPrice } from '@/domain/season/season';
import { townState } from '../fixtures/town';

const DAY = 86_400_000;

describe('seasons', () => {
  it('turns every three days, and never runs backwards', () => {
    expect([0, 2.9, 3, 5.9, 6].map((d) => seasonAt(1000, 1000 + d * DAY))).toEqual(['hujan', 'hujan', 'kemarau', 'kemarau', 'hujan']);
    expect(seasonAt(1000, 0)).toBe('hujan');
  });

  it('favours padi in the rains and cabai in the dry, and pays more for some goods', () => {
    expect([seasonDelta('hujan', 'cabai'), seasonDelta('kemarau', 'cabai'), seasonDelta('hujan', 'singkong')]).toEqual([-1, 1, 0]);
    expect([seasonPrice('hujan', 'nasi_goreng'), seasonPrice('kemarau', 'nasi_goreng')]).toEqual([1.25, 1]);
  });

  it('fixes the yield when planted, so a turn of the season does not change it', () => {
    const town = townState(1000);
    town.world.terrain = town.world.terrain.map((row) => row.map((t) => (t === 'fertile' ? 'grass' : t)));
    const c = new GameController({ ...town, level: 6, currency: 500, seasonAnchor: 1000 });
    c.dispatch({ type: 'PLANT_CROP', buildingInstanceId: 'bldg_6', cropId: 'padi', timestampMs: 1000 });
    c.dispatch({ type: 'ADVANCE_TIME', nowMs: 1000 + 4 * DAY }); // dry season now
    expect(c.getState().cropPlots.find((p) => p.buildingInstanceId === 'bldg_6')!.units).toBe(3);
  });

  it('starts counting when the player reaches level 6', () => {
    expect(new GameController({ ...townState(1000), level: 5 }).getState().seasonAnchor).toBeNull();
    expect(new GameController({ ...townState(1000), level: 6 }).getState().seasonAnchor).toBe(1000);
  });
});
