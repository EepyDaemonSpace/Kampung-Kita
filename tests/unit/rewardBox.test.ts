/** A gift that does not fit waits in the reward box and is never dropped (GDD v4 §12, task 135). */
import { describe, expect, it } from 'vitest';
import { GameController } from '@/application/controllers/gameController';
import { ECONOMY } from '@/data/balance/economy';
import { dayKey } from '@/domain/pasar/pasar';
import { createSavePayload, parseAndMigrateSave } from '@/persistence/migrations/saveSchema';
import { townState } from '../fixtures/town';

const NOW = new Date(2026, 11, 21, 9).getTime();
const FULL = ECONOMY.tugas.maxJamu;
// the login gift of day 3 holds a jamu
const day3 = { day: dayKey(NOW) - 1, step: 2 };
const start = (patch = {}) => new GameController({ ...townState(NOW), level: 12, ...patch });

describe('the reward box', () => {
  it('keeps the jamu that does not fit', () => {
    const c = start({ jamu: FULL, login: day3 });
    expect(c.dispatch({ type: 'CLAIM_LOGIN' })).toMatchObject({ ok: true });
    expect(c.getState().jamu).toBe(FULL);
    expect(c.getState().rewardBox.jamu).toBe(1);
  });

  it('puts only what does not fit in the box', () => {
    const c = start({ jamu: FULL - 1, login: day3 });
    c.dispatch({ type: 'CLAIM_LOGIN' });
    expect(c.getState()).toMatchObject({ jamu: FULL, rewardBox: { jamu: 0 } });
  });

  it('gives the jamu back once there is room', () => {
    const c = start({ jamu: FULL, login: day3 });
    c.dispatch({ type: 'CLAIM_LOGIN' });
    c.dispatch({ type: 'HYDRATE_STATE', state: { ...c.getState(), jamu: FULL - 1 } });
    expect(c.getState()).toMatchObject({ jamu: FULL, rewardBox: { jamu: 0 } });
  });

  it('is saved with the town, and an older save opens with an empty box', () => {
    const state = { ...townState(NOW), rewardBox: { jamu: 3 } };
    const saved = parseAndMigrateSave(JSON.parse(JSON.stringify(createSavePayload(state, 1))));
    expect(saved.ok && saved.payload.state.rewardBox).toEqual({ jamu: 3 });

    const old = JSON.parse(JSON.stringify(createSavePayload(townState(NOW), 1)));
    delete old.state.rewardBox;
    const opened = parseAndMigrateSave(old);
    expect(opened.ok && opened.payload.state.rewardBox).toEqual({ jamu: 0 });
  });
});
