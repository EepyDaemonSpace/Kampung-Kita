/** The login ladder shows what every day pays, so tomorrow's gift is known today (GDD v4 §4.5, §6.6). */
import { describe, expect, it } from 'vitest';
import { ECONOMY } from '@/data/balance/economy';
import { loginLadder, loginReward, msUntilTomorrow } from '@/domain/daily/login';
import { dayKey } from '@/domain/pasar/pasar';
import type { GameState } from '@/domain/world/starterWorld';
import { townState } from '../fixtures/town';

const NOW = new Date(2026, 11, 21, 9, 30).getTime();
const at = (step: number, claimedToday: boolean, level = 12): GameState => ({
  ...townState(NOW),
  level,
  login: { step, day: claimedToday ? dayKey(NOW) : dayKey(NOW) - 1 },
});

describe('the seven days', () => {
  it('lists each day with what it pays at the player\'s level', () => {
    const ladder = loginLadder(at(0, false));
    expect(ladder.map((d) => d.day)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(ladder[0].gift).toEqual(loginReward(1, 12));
    expect(ladder[2].gift.jamu).toBe(1); // the jamu on day 3
    expect(ladder[6].gift).toMatchObject({ koin: ECONOMY.login.bigKoinPerLevel * 12, kepeng: ECONOMY.login.bigKepeng });
  });

  it('marks today when its gift can be taken, and every later day as to come', () => {
    expect(loginLadder(at(0, false)).map((d) => d.state)).toEqual(['today', 'later', 'later', 'later', 'later', 'later', 'later']);
  });

  it('marks what was taken, and tomorrow\'s day once today\'s is in the bag', () => {
    expect(loginLadder(at(1, true)).map((d) => d.state)).toEqual(['done', 'tomorrow', 'later', 'later', 'later', 'later', 'later']);
  });

  it('offers today\'s day again after a missed day without restarting the ladder', () => {
    // two gifts taken, none today: day 3 is next, days 1 and 2 stay done
    expect(loginLadder(at(2, false)).map((d) => d.state)).toEqual(['done', 'done', 'today', 'later', 'later', 'later', 'later']);
  });

  it('starts a new week after day 7, with tomorrow as day 1', () => {
    const ladder = loginLadder(at(7, true));
    expect(ladder[0].state).toBe('tomorrow');
    expect(ladder.slice(1).every((d) => d.state === 'later')).toBe(true);
  });
});

describe('the wait for tomorrow', () => {
  it('counts down to the next midnight of the player\'s own clock', () => {
    const left = msUntilTomorrow(NOW);
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThanOrEqual(24 * 3_600_000);
    expect(new Date(NOW + left).getHours()).toBe(0);
    expect(new Date(NOW + left).getMinutes()).toBe(0);
  });
});
