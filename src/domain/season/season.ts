/** Wet and dry seasons of a few real days each (GDD §13.3). Pure. */
import { ECONOMY } from '@/data/balance/economy';

const S = ECONOMY.seasons;
export type Season = 'hujan' | 'kemarau';
const LENGTH = S.lengthDays * 86_400_000;

/** A clock set back before the first season stays in it. */
export const seasonAt = (anchor: number, now: number): Season =>
  S.order[Math.floor(Math.max(0, now - anchor) / LENGTH) % S.order.length] as Season;

export const msUntilTurn = (anchor: number, now: number): number => LENGTH - (Math.max(0, now - anchor) % LENGTH);

export const otherSeason = (season: Season): Season => (season === 'hujan' ? 'kemarau' : 'hujan');

export const seasonDelta = (season: Season, crop: string): number => (S.yield[season] as Record<string, number>)[crop] ?? 0;

export const seasonPrice = (season: Season, good: string): number => (S.priceBonus[season].includes(good) ? S.priceMultiplier : 1);
