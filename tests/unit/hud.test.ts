/** The new HUD's rules (GDD v4 §8). */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { roadAhead } from '@/domain/progression/road';
import { readyThings } from '@/domain/town/ready';
import { townState } from '../fixtures/town';

const NOW = 1_000_000;

describe('collect all', () => {
  it('counts ripe fields and finished work, and takes them in one go', () => {
    const c = new GameController(townState(NOW));
    expect(readyThings(c.getState())).toHaveLength(4); // the four ripe sawah
    expect(c.dispatch({ type: 'COLLECT_ALL' })).toMatchObject({ ok: true });
    expect(readyThings(c.getState())).toHaveLength(0);
    expect(c.getState().inventory.items.padi).toBe(8);
    expect(c.dispatch({ type: 'COLLECT_ALL' })).toMatchObject({ ok: false, error: 'NOTHING_READY' });
  });
});

describe('the level road', () => {
  it('always has the next unlocks to show, up to the last level', () => {
    const ahead = roadAhead(7);
    expect(ahead.slice(0, 3).map((s) => s.level)).toEqual([8, 9, 10]);
    for (const stop of ahead) expect(stop.unlocks.length).toBeGreaterThan(0);
    expect(ahead.at(-1)!.level).toBe(50);
    expect(roadAhead(50)).toEqual([]);
  });
});
