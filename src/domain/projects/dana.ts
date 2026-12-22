/**
 * Dana Desa: a village fund with no last tier, the koin sink for a game that does not end (GDD v4 §6.8).
 * Each tier costs more koin than the one before. A finished tier is a star: Kepeng once and a share
 * added to every order's pay, up to a cap. Progress lives in `state.projects` under `dana_<tier>`.
 * Pure.
 */
import { ECONOMY } from '@/data/balance/economy';
import type { GameState } from '@/domain/world/starterWorld';

const D = ECONOMY.dana;

export const danaId = (tier: number): string => `dana_${tier}`;
const TIER = /^dana_(\d+)$/;

/** The tier an id names, or null for any other project. */
export const danaTier = (id: string): number | null => {
  const found = TIER.exec(id);
  return found ? Number(found[1]) : null;
};

/** Koin a tier takes: the first costs `koin`, each next one `growth` times the one before, rounded to `round`. */
export const danaCost = (tier: number): number => Math.round((D.koin * D.growth ** (tier - 1)) / D.round) * D.round;

/** Tiers finished: one star each. */
export const danaStars = (state: Pick<GameState, 'projects'>): number =>
  Object.entries(state.projects).filter(([id, p]) => danaTier(id) !== null && p.done).length;

/** The tier being paid now; tiers are taken in order. */
export const nextTier = (state: Pick<GameState, 'projects'>): number => danaStars(state) + 1;

/** The share every order pays on top, for the stars so far. */
export const danaBonus = (state: Pick<GameState, 'projects'>): number => Math.min(D.bonusCap, danaStars(state) * D.bonusPerStar);
