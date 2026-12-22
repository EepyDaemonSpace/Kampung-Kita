/** New residents move in while the town is happy, up to its room, and never leave (GDD v4 §4.2, task 129). */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { townState } from '../fixtures/town';

const NOW = new Date(2026, 11, 21, 9).getTime();
const HOUR = 3_600_000;
const RATE = ECONOMY.needs.moveInPerHour;
// level 5 asks only for food, so a fed town is a happy one
const start = (patch = {}) =>
  new GameController({ ...townState(NOW), level: 5, population: 20, food: { value: 100, at: NOW }, taxAt: NOW, moveInAt: NOW, ...patch });
const later = (c: GameController, hours: number) => c.dispatch({ type: 'ADVANCE_TIME', nowMs: c.getState().lastSimAt + hours * HOUR });

describe('moving in', () => {
  it('a happy town gains residents as the hours pass', () => {
    const c = start();
    later(c, 6);
    expect(c.getState().population).toBe(20 + Math.floor(6 * RATE));
  });

  it('an unhappy town gains none, and nobody leaves', () => {
    const c = start({ food: { value: 0, at: NOW } });
    later(c, 6);
    expect(c.getState().population).toBe(20);
  });

  it('stops at the room the town has', () => {
    const c = start({ population: 29 });
    later(c, 6); // short enough that the larder is still full enough to be happy
    expect(c.getState().population).toBe(30);
  });

  it('counts a long absence as one night, no more', () => {
    const c = start();
    later(c, 24 * 7);
    expect(c.getState().population).toBe(20 + Math.floor(ECONOMY.needs.awayCapHours * RATE));
  });

  it('asks nothing of the town before it has needs', () => {
    const c = start({ level: 4 });
    later(c, 6);
    expect(c.getState().population).toBe(20);
  });
});
