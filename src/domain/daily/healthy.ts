/** Healthy play: quiet reminders and a note after a long sitting (GDD v4 §11). Pure. */
import { ECONOMY } from '@/data/balance/economy';

const H = ECONOMY.healthy;

export interface ReminderCheck {
  enabled: boolean;
  hidden: boolean;
  /** The player's own clock, 0–23. */
  hour: number;
  /** Things waiting now, and how many the player has already seen. */
  ready: number;
  seen: number;
}

// quiet hours hold for everyone: the game only asks an age at first purchase, which is not built
export const mayRemind = ({ enabled, hidden, hour, ready, seen }: ReminderCheck): boolean =>
  enabled && hidden && hour >= H.quietUntil && hour < H.quietFrom && ready > seen;

export const breakDue = (playedMs: number, told: boolean): boolean => !told && playedMs >= H.breakAfterMinutes * 60_000;
