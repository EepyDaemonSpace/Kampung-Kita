import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { advanceSimulation } from '@/domain/simulation/coordinator';
import { townState as createInitialGameState } from '../fixtures/town';

const T0 = 1_000_000;
const DAY = 24 * 60 * 60 * 1000;

/** bldg_6 is one of the two empty starting fields. */
function planted() {
  const controller = new GameController(createInitialGameState(T0));
  const res = controller.dispatch({
    type: 'PLANT_CROP',
    buildingInstanceId: 'bldg_6',
    cropId: 'padi',
    timestampMs: T0,
  });
  expect(res.ok).toBe(true);
  return controller.getState();
}

describe('timer-only simulation (GDD v3 §11, ADR-0004)', () => {
  it('never changes money while the player is away, however long', () => {
    const state = planted();
    const { state: later, summary } = advanceSimulation(state, T0 + 3 * DAY);
    expect(later.currency).toBe(state.currency);
    expect(summary.elapsedMs).toBe(3 * DAY);
    expect(summary.cropsReady).toBe(1);
    expect(later.cropPlots.filter((p) => p.status === 'READY')).toHaveLength(5);
  });

  it('gives the same result in one jump or in one-second steps', () => {
    const state = planted();
    const single = advanceSimulation(state, T0 + 130_000).state;
    let stepped = state;
    for (let i = 1; i <= 130; i++) stepped = advanceSimulation(stepped, T0 + i * 1000).state;
    expect(stepped).toEqual(single);
  });

  it('does nothing when the clock is set backwards', () => {
    const state = planted();
    const back = advanceSimulation(state, T0 - 50_000);
    expect(back.summary.elapsedMs).toBe(0);
    expect(back.state).toEqual(state);
  });
});
