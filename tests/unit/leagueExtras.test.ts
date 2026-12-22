/** Lomba Desa: happiness points and the decorations found only there (GDD v4 §4.6, plan row 130). */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { STARTER_BUILDINGS } from '@/data/buildings/starterBuildings';
import { refreshLeague, TIERS } from '@/domain/league/league';
import { weekOf } from '@/domain/pacu/pacu';
import type { GameState } from '@/domain/world/starterWorld';
import type { PlacedBuilding } from '@/domain/world/types';
import { townState } from '../fixtures/town';

const L = ECONOMY.league;
const NOW = new Date(2026, 2, 4, 9).getTime(); // a Wednesday in March: no celebration on
const HOUR = 3_600_000;

const well = (): PlacedBuilding => ({ instanceId: 'w1', definitionId: 'sumur', originX: 0, originY: 12, footprint: { width: 1, height: 1 }, placedAt: 0, readyAt: 0, level: 1 });
/** A level 8 town whose water need is met (or not) and whose food meter is full (or empty), with tax waiting. */
const town = (happy: boolean, patch: Partial<GameState> = {}): GameState => {
  const base = townState(NOW);
  const rest = base.world.buildings.filter((b) => b.definitionId !== 'sumur');
  return {
    ...base,
    level: 8,
    lastSimAt: NOW,
    population: 40,
    taxAt: NOW - 8 * HOUR,
    food: { value: happy ? 100 : 0, at: NOW },
    world: { ...base.world, buildings: happy ? [...rest, well()] : rest },
    league: { week: weekOf(NOW), tier: 0, points: 0 },
    ...patch,
  };
};
const collect = (state: GameState) => {
  const c = new GameController(state);
  expect(c.dispatch({ type: 'COLLECT_TAX' }).ok).toBe(true);
  return c.getState();
};

describe('happiness points', () => {
  it('collecting tax in a happy town earns the most league points', () => {
    expect(collect(town(true)).league.points).toBe(L.happyPoints.happy);
  });

  it('a town that is only content earns fewer, and an unhappy one none', () => {
    const fine = town(true, { food: { value: 30, at: NOW } });
    expect(collect(fine).league.points).toBe(L.happyPoints.fine);
    expect(collect(town(false)).league.points).toBe(L.happyPoints.unhappy);
  });

  it('earns nothing before the league opens', () => {
    expect(collect(town(true, { level: L.level - 1 })).league.points).toBe(0);
  });
});

describe('league decorations', () => {
  const nextWeek = (state: GameState): GameState => ({ ...state, lastSimAt: state.lastSimAt + 7 * 24 * HOUR });

  it('a promotion hands over that tier\'s decoration, once', () => {
    const won = refreshLeague(nextWeek(town(true, { league: { week: weekOf(NOW), tier: 0, points: 999_999 } })));
    expect(won.league.tier).toBe(1);
    expect(won.owned).toContain(`shop_piala_${TIERS[1]}`);
    const again = refreshLeague({ ...nextWeek(won), league: { ...won.league, week: weekOf(NOW), points: 999_999, tier: 1 } });
    expect(again.owned.filter((id) => id === `shop_piala_${TIERS[2]}`)).toHaveLength(1);
  });

  it('staying or going down hands over nothing', () => {
    const stayed = refreshLeague(nextWeek(town(true, { league: { week: weekOf(NOW), tier: 0, points: 1 } })));
    expect(stayed.owned.filter((id) => id.startsWith('shop_piala_'))).toHaveLength(0);
  });

  it('every tier above the first has a decoration that can be placed once it is owned', () => {
    for (const tier of TIERS.slice(1)) {
      const def = STARTER_BUILDINGS[`shop_piala_${tier}`];
      expect(def, tier).toBeDefined();
      expect(def.category).toBe('decoration');
    }
  });
});
