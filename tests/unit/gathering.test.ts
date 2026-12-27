import { describe, expect, it } from 'vitest';
import { ECONOMY } from '@/data/balance/economy';
import { forestGone, haulGathering, hutSpeed, startGathering } from '@/domain/forest/logging';
import { createInitialGameState, type GameState } from '@/domain/world/starterWorld';

const NOW = 1_000_000;
const HILLS = ECONOMY.forest.hills;

function town(cleared: boolean, hut: boolean): GameState {
  const state = createInitialGameState(NOW);
  const unlockedCells = state.world.unlockedCells.map((row) => row.map((open) => cleared || open));
  const buildings = hut
    ? [{ instanceId: 'b1', definitionId: 'rumah_penebang', originX: 0, originY: 0, footprint: { width: 2, height: 2 }, rotation: 0 as const, level: 1, placedAt: 0, readyAt: 0 }]
    : [];
  return { ...state, lastSimAt: NOW, world: { ...state.world, unlockedCells, buildings } };
}

describe('gathering in the hills', () => {
  it('waits until no forest is left', () => {
    expect(forestGone(town(false, true).world)).toBe(false);
    expect(startGathering(town(false, true), NOW)).toEqual({ ok: false, error: 'FOREST_LEFT' });
  });

  it('needs a finished hut', () => {
    expect(startGathering(town(true, false), NOW)).toEqual({ ok: false, error: 'NEEDS_HUT' });
  });

  it('sends as many parties as there are crews', () => {
    let state = town(true, true);
    // the camp's own cutter and the hut's
    for (let i = 0; i < 2; i++) {
      const res = startGathering(state, NOW);
      if (!res.ok) throw new Error(res.error);
      state = res.state;
    }
    expect(startGathering(state, NOW)).toEqual({ ok: false, error: 'NO_WOODCUTTER' });
  });

  it('brings wood, bamboo and stone home once the time is up', () => {
    const sent = startGathering(town(true, true), NOW);
    if (!sent.ok) throw new Error(sent.error);
    const due = NOW + HILLS.minutes * 60_000 * hutSpeed(sent.state.world, NOW);
    expect(haulGathering(sent.state, due - 1)).toEqual({ ok: false, error: 'NOT_READY' });
    const home = haulGathering(sent.state, due);
    if (!home.ok) throw new Error(home.error);
    expect(home.state.materials.kayu).toBe((sent.state.materials.kayu ?? 0) + HILLS.yields.kayu);
    expect(home.state.materials.bambu).toBe(HILLS.yields.bambu);
    expect(home.state.materials.batu).toBe(HILLS.yields.batu);
    expect(home.state.logging).toEqual([]);
    expect(haulGathering(home.state, due)).toEqual({ ok: false, error: 'NOT_LOGGING' });
  });
});
