import { LEVEL_XP } from '@/data/balance/economy';

/** Cumulative XP required to reach each level (GDD v3 §6, design/balance/tables.md). */
export const XP_THRESHOLDS: readonly number[] = LEVEL_XP;

export function computeLevelFromXp(xp: number): number {
  let level = 1;
  for (let i = 1; i < XP_THRESHOLDS.length; i++) {
    if (xp >= XP_THRESHOLDS[i]) {
      level = i + 1;
    } else {
      break;
    }
  }
  return level;
}
