/** Lomba Desa: a weekly ranking against computer villages (GDD v4 §4.6, §6.7). Pure and deterministic. */
import { wallClock } from '@/shared/calendar';
import { ECONOMY } from '@/data/balance/economy';
import { weekOf } from '@/domain/pacu/pacu';
import { random } from '@/domain/orders/orders';
import { happiness, mood } from '@/domain/town/happiness';
import type { GameState } from '@/domain/world/starterWorld';

const L = ECONOMY.league;
export const TIERS = L.tiers;

export interface League {
  week: number;
  tier: number;
  points: number;
  last?: { place: number; tier: number; kepeng: number };
}

export const leagueOpen = (state: GameState): boolean => state.level >= L.level;

/** The 29 computer villages' points this week, fixed by the save, the week and the tier. */
export function rivalScores(seed: number, week: number, tier: number, level: number): number[] {
  const next = random(seed + week * 31 + tier);
  const base = (L.basePoints + L.pointsPerLevel * level) * (1 + tier * L.tierStep);
  return Array.from({ length: L.villages - 1 }, () => Math.round(base * (0.5 + next())));
}

/** Where the rivals stand so far this week: they gather their points as the days go by. */
export function rivalScoresNow(state: GameState): number[] {
  const day = ((wallClock(state.lastSimAt).getUTCDay() + 6) % 7) + 1; // Monday is 1
  return rivalScores(state.orderSeed, state.league.week, state.league.tier, state.level).map((p) => Math.round((p * day) / 7));
}

const placeAmong = (scores: number[], points: number): number => 1 + scores.filter((p) => p > points).length;

export const placeOf = (state: GameState): number => placeAmong(rivalScoresNow(state), state.league.points);

export function addPoints(state: GameState, points: number): GameState {
  if (!leagueOpen(state) || points <= 0) return state;
  return { ...state, league: { ...state.league, points: state.league.points + Math.round(points) } };
}

/** What collecting the tax earns the league: more the happier the town is. */
export const taxPoints = (state: GameState): number => L.happyPoints[mood(happiness(state))];

/** The decoration a tier hands over when the village first climbs to it. */
export const trophyOf = (tier: number): string => `shop_piala_${TIERS[tier]}`;

/** Starts the week, and settles a finished one once: up, down or stay. A clock set back changes nothing. */
export function refreshLeague(state: GameState): GameState {
  if (!leagueOpen(state)) return state;
  const week = weekOf(state.lastSimAt);
  const { league } = state;
  if (week <= league.week) return state;
  if (!league.week || league.points === 0) return { ...state, league: { ...league, week, points: 0 } };

  // the finished week is judged against the rivals' whole week
  const place = placeAmong(rivalScores(state.orderSeed, league.week, league.tier, state.level), league.points);
  const up = place <= L.promote && league.tier < TIERS.length - 1;
  const down = place > L.villages - L.relegate && league.tier > 0;
  const tier = league.tier + (up ? 1 : down ? -1 : 0);
  const kepeng = place <= L.promote ? L.prizeKepeng * (league.tier + 1) : 0;
  // the climb is rewarded with a decoration found only here, kept for good
  const owned = up && !state.owned.includes(trophyOf(tier)) ? [...state.owned, trophyOf(tier)] : state.owned;
  return { ...state, owned, kepeng: state.kepeng + kepeng, league: { week, tier, points: 0, last: { place, tier: league.tier, kepeng } } };
}
