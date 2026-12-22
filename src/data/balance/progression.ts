import { ECONOMY, LEVEL_XP } from '@/data/balance/economy';

/** Cumulative XP required to reach each level in the table, levels 1 to 50 (tools/balance/curve_v4.py). */
export const XP_THRESHOLDS: readonly number[] = LEVEL_XP;

/**
 * Cumulative XP to reach `level`. Past the table there is no last level: each step costs
 * `endless.growth` times the one before it, as the last table steps do (GDD v4 §6.1).
 */
export function xpToReach(level: number): number {
  const last = XP_THRESHOLDS.length;
  if (level <= last) return XP_THRESHOLDS[Math.max(1, level) - 1];
  const g = ECONOMY.endless.growth;
  const step = XP_THRESHOLDS[last - 1] - XP_THRESHOLDS[last - 2];
  // the sum of step * g, step * g^2 ... for the levels beyond the table
  return Math.round(XP_THRESHOLDS[last - 1] + (step * g * (g ** (level - last) - 1)) / (g - 1));
}

export function computeLevelFromXp(xp: number): number {
  let level = 1;
  while (xp >= xpToReach(level + 1)) level++;
  return level;
}
