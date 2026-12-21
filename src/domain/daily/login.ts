/** A seven-day ladder of gifts; missing a day never restarts it (GDD v4 §4.5, §6.6). Pure. */
import { ECONOMY } from '@/data/balance/economy';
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
    state: {
      ...state,
      currency: state.currency + gift.koin,
      jamu: Math.min(ECONOMY.tugas.maxJamu, state.jamu + gift.jamu),
      kepeng: state.kepeng + gift.kepeng,
      login: { day: dayKey(state.lastSimAt), step },
    },
  };
}
