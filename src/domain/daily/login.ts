/** A seven-day ladder of gifts; missing a day never restarts it (GDD v4 §4.5, §6.6). Pure. */
import { ECONOMY } from '@/data/balance/economy';
import { addJamu } from '@/domain/daily/rewardBox';
import { dayKey } from '@/domain/pasar/pasar';
import type { GameState } from '@/domain/world/starterWorld';

const L = ECONOMY.login;

export interface Login {
  /** Day of the last gift, as yyyymmdd. */
  day: number;
  /** Gifts taken so far. */
  step: number;
}

export interface Gift {
  koin: number;
  jamu: number;
  kepeng: number;
}

/** What the `step`-th gift holds, counted from 1; the ladder repeats every seven. */
export function loginReward(step: number, level: number): Gift {
  const day = ((step - 1) % 7) + 1;
  return day === 7
    ? { koin: L.bigKoinPerLevel * level, jamu: 0, kepeng: L.bigKepeng }
    : { koin: L.koinPerLevelDay * level * day, jamu: day === L.jamuDay ? 1 : 0, kepeng: 0 };
}

/** Today's gift can be taken: high enough, and a later day than the last. */
export const loginDue = (state: GameState): boolean => state.level >= L.level && dayKey(state.lastSimAt) > state.login.day;

export function claimLogin(state: GameState): { ok: boolean; state: GameState; error?: 'LOCKED' | 'ALREADY_CLAIMED' } {
  if (state.level < L.level) return { ok: false, state, error: 'LOCKED' };
  if (!loginDue(state)) return { ok: false, state, error: 'ALREADY_CLAIMED' };
  const step = state.login.step + 1;
  const gift = loginReward(step, state.level);
  return {
    ok: true,
    // a jamu that does not fit waits in the reward box
    state: addJamu(
      {
        ...state,
        currency: state.currency + gift.koin,
        kepeng: state.kepeng + gift.kepeng,
        login: { day: dayKey(state.lastSimAt), step },
      },
      gift.jamu,
    ),
  };
}

export type LadderState = 'done' | 'today' | 'tomorrow' | 'later';

/**
 * The seven days of the ladder with what each pays at the player's level, so the next gift is known before it
 * can be taken. `today` is a gift waiting now; `tomorrow` is the next one once today's is in the bag.
 */
export function loginLadder(state: GameState): Array<{ day: number; gift: Gift; state: LadderState }> {
  const next = (state.login.step % 7) + 1;
  const due = loginDue(state);
  return [1, 2, 3, 4, 5, 6, 7].map((day) => ({
    day,
    gift: loginReward(day, state.level),
    state: day < next ? 'done' : day > next ? 'later' : due ? 'today' : 'tomorrow',
  }));
}

/** Milliseconds to the player's next midnight, when the next gift can be taken. */
export const msUntilTomorrow = (nowMs: number): number => new Date(nowMs).setHours(24, 0, 0, 0) - nowMs;
