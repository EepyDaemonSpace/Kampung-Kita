/** Day and night on game time: eight minutes to farm, four to trade (GDD v4 §4.8). */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { cropCycleFactor, gameMinuteOfDay, isNight, msUntilChange, nightExtra, nightPriceFactor } from '@/domain/daylight/cycle';
import { sellPay } from '@/domain/season/fieldRules';
import { createInitialGameState, type GameState } from '@/domain/world/starterWorld';

const MIN = 60_000;
/** A moment that starts a game day, and one in the middle of the following night. */
const DAWN = 12 * MIN * 1000;
const NIGHT = DAWN + 9 * MIN;
const town = (patch: Partial<GameState> = {}): GameState => ({ ...createInitialGameState(DAWN), level: 5, ...patch });
const at = (state: GameState, ms: number): GameState => ({ ...state, lastSimAt: ms });
const building = (definitionId: string, instanceId: string) => ({
  instanceId,
  definitionId,
  originX: 0,
  originY: 0,
  footprint: { width: 1, height: 1 },
  level: 1,
  placedAt: DAWN,
  readyAt: DAWN,
});

describe('the game clock', () => {
  it('gives eight minutes of day and four of night, whatever the real hour', () => {
    expect(isNight(DAWN)).toBe(false);
    expect(isNight(DAWN + 8 * MIN - 1)).toBe(false);
    expect(isNight(DAWN + 8 * MIN)).toBe(true);
    expect(isNight(DAWN + 12 * MIN)).toBe(false);
  });

  it('counts down to the next change', () => {
    expect(msUntilChange(DAWN + 3 * MIN)).toBe(5 * MIN);
    expect(msUntilChange(NIGHT)).toBe(3 * MIN);
  });

  it('turns the game day into a sky: sunrise at dawn, noon mid-day, dusk when night falls', () => {
    expect(gameMinuteOfDay(DAWN)).toBe(6 * 60);
    expect(gameMinuteOfDay(DAWN + 4 * MIN)).toBe(12 * 60);
    expect(gameMinuteOfDay(DAWN + 8 * MIN)).toBe(18 * 60);
    expect(gameMinuteOfDay(DAWN + 10 * MIN)).toBe(0);
  });
});

describe('day is for farming', () => {
  it('grows faster when planted by day, slower by night', () => {
    expect(cropCycleFactor(town(), DAWN)).toBeCloseTo(0.8);
    expect(cropCycleFactor(town(), NIGHT)).toBeCloseTo(1.3);
  });

  it('halves the night slow-down in a town with a watch post and a lamp', () => {
    const lit = town();
    lit.world = { ...lit.world, buildings: [building('pos_ronda', 'p'), building('deco_lamp', 'l')] };
    expect(cropCycleFactor(lit, NIGHT)).toBeCloseTo(1.15);
  });

  it('leaves a town below level 3 alone', () => {
    expect(cropCycleFactor(town({ level: 2 }), NIGHT)).toBe(1);
    expect(nightPriceFactor(at(town({ level: 2 }), NIGHT), 'nasi_goreng')).toBe(1);
  });

  it('a field sown at night is ready later than one sown by day', () => {
    const grow = (ms: number) => {
      const c = new GameController({ ...town(), lastSimAt: ms, currency: 1000 });
      expect(c.dispatch({ type: 'PLACE_BUILDING', definitionId: 'sawah', originX: 0, originY: 0, timestampMs: ms })).toMatchObject({ ok: true });
      const field = c.getState().world.buildings.at(-1)!;
      c.dispatch({ type: 'PLANT_CROP', buildingInstanceId: field.instanceId, cropId: 'padi', timestampMs: ms });
      return c.getState().cropPlots.at(-1)!.readyAt! - ms;
    };
    expect(grow(NIGHT) / grow(DAWN)).toBeCloseTo(1.3 / 0.8);
  });
});

describe('night is for trading', () => {
  it('pays 30% more for cooked food after dark, and no more for raw crops', () => {
    expect(sellPay(at(town(), NIGHT), 'nasi_goreng', 10) / sellPay(at(town(), DAWN), 'nasi_goreng', 10)).toBeCloseTo(1.3, 1);
    expect(sellPay(at(town(), NIGHT), 'padi', 10)).toBe(sellPay(at(town(), DAWN), 'padi', 10));
  });

  it('gives one more fish from the pond at night', () => {
    expect(nightExtra(at(town(), NIGHT), 'lele')).toBe(1);
    expect(nightExtra(at(town(), DAWN), 'lele')).toBe(0);
    expect(nightExtra(at(town(), NIGHT), 'telur')).toBe(0);
  });
});
